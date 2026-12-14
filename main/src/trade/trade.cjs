'use strict';
// One request per player action; rate limits read from `X-Rate-Limit-*` (a wait over 1.5 s warns instead of queuing).
// Closed host list; nothing from the game is sent, only the item search query.
const { app, net } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const tradeAuth = require('./trade-auth.cjs');

const GGG = 'https://www.pathofexile.com';
const NINJA = 'https://poe.ninja';
const ALLOWED_HOSTS = new Set(['www.pathofexile.com', 'br.pathofexile.com', 'poe.ninja']);
// Only the modifier list, to translate items copied from a Portuguese client.
const GGG_PT = 'https://br.pathofexile.com';
const MAX_WAIT_MS = 1500;
// Live search: a batch that cannot go out soon is dropped, never queued (the price check shares the same limit).
const LIVE_WAIT_MS = 3000;
const UPGRADE_WAIT_MS = 15_000;
const UPGRADE_MAX_PAGES = 10;
const UPGRADE_WEIGHT_STEPS = 5;
const UPGRADE_TOO_MANY = 10000;
const REQUEST_TIMEOUT_MS = 15000;
const CACHE_TTL_MS = 5 * 60 * 1000;
// Memory only: checked every 4 min, downloaded again after 31 min, only for what was used in the last 20 min.
const PRICE_CHECK_MS = 4 * 60 * 1000;
const PRICE_AGE_MS = 31 * 60 * 1000;
const PRICE_INTEREST_MS = 20 * 60 * 1000;
const DATA_TTL_MS = 12 * 60 * 60 * 1000;
// A failed load is not asked again on every screen opening.
const FAIL_TTL_MS = 3 * 60 * 1000;
const UPGRADE_MAX_ATTEMPTS = 8;
// Same names as the trade "static" group ids.
const NINJA_TYPES = new Set(['Currency', 'Fragments', 'Abyss', 'UncutGems', 'LineageSupportGems', 'Essences', 'SoulCores', 'Idols', 'Runes', 'Ritual', 'Expedition', 'Delirium', 'Breach', 'Verisium']);

const { tr } = require('../app/lang.cjs');

class TradeError extends Error {
  constructor(message, extra = {}) {
    super(message);
    Object.assign(this, extra);
  }
}

// Each rule has its OWN request list: a single list made hits from a 6 h window block the short windows for minutes.
class RateGate {
  constructor(rules) {
    this.rules = rules.map((r) => ({ max: r.max, period: r.period, hits: [] })); // the server corrects it on every response
    this.blockedUntil = 0;
  }

  prune(r, now) {
    r.hits = r.hits.filter((t) => now - t < r.period * 1000);
  }

  waitMs() {
    const now = Date.now();
    let wait = Math.max(0, this.blockedUntil - now);
    for (const r of this.rules) {
      this.prune(r, now);
      if (r.hits.length >= r.max) wait = Math.max(wait, r.hits[r.hits.length - r.max] + r.period * 1000 - now);
    }
    return wait;
  }

  record() {
    const now = Date.now();
    for (const r of this.rules) r.hits.push(now);
  }

  // e.g. rules "5:10:60,15:60:300" and state "1:10:0,1:60:0".
  sync(headers) {
    const names = (headers.get('x-rate-limit-rules') || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
    if (!names.length) return;
    // Keyed by rule name too: Ip and Account may share limits, and one request counts once in each.
    const old = new Map(this.rules.map((r) => [r.key, r]));
    const next = [];
    const now = Date.now();
    for (const n of names) {
      const limits = (headers.get('x-rate-limit-' + n) || '').split(',');
      const states = (headers.get('x-rate-limit-' + n + '-state') || '').split(',');
      limits.forEach((part, i) => {
        const [max, period] = part.split(':').map(Number);
        if (!(max > 0 && period > 0)) return;
        // 1 s of slack for the clock difference with the server.
        const key = `${n}|${max}:${period + 1}`;
        const r = old.get(key) ?? { key, max, period: period + 1, hits: [] };
        next.push(r);
        this.prune(r, now);
        const [hits, , restricted] = (states[i] || '').split(':').map(Number);
        // The server also counts other programs on the same network: add the missing hits to this rule only.
        for (let k = r.hits.length; k < (hits || 0); k++) r.hits.push(now);
        if (restricted > 0) this.blockedUntil = Math.max(this.blockedUntil, now + restricted * 1000);
      });
    }
    if (next.length) this.rules = next;
  }
}

class TradeClient {
  constructor(log = () => {}) {
    this.log = log;
    this.gates = {
      search: new RateGate([{ max: 5, period: 10 }, { max: 15, period: 60 }]),
      fetch: new RateGate([{ max: 12, period: 4 }, { max: 16, period: 12 }]),
      exchange: new RateGate([{ max: 5, period: 15 }, { max: 10, period: 90 }]),
      // Hideout travel: one per click, never queued (a late token is already dead).
      travel: new RateGate([{ max: 1, period: 5 }, { max: 6, period: 60 }]),
    };
    this.cache = new Map();
    // Hideout tokens already used: a cached fetch would bring them back as live buttons.
    this.spentTokens = new Set();
    this.prices = new Map();
    this.priceTimer = null;
    this.leagueList = null;
    this.leagueGuess = null;
    this.failures = new Map();
    this.hostBlockedUntil = new Map();
    this.loading = new Map();
    this.dataDir = path.join(app.getPath('userData'), 'price-data');
  }

  userAgent() {
    const base = (app.userAgentFallback || '').replace(/\s+Electron\/\S+/i, '').replace(/\s+guia-do-exilado\/\S+/i, '');
    return `${base} GuiaDoExilado/${app.getVersion()}`.trim();
  }

  async hasLogin() {
    try {
      return await tradeAuth.canSign();
    } catch {
      return false;
    }
  }

  recentFailure(key) {
    const f = this.failures.get(key);
    return f && Date.now() - f.at < FAIL_TTL_MS ? f.err : null;
  }

  failed(key, err) {
    this.failures.set(key, { at: Date.now(), err });
    return err;
  }

  cached(key, ttl) {
    const hit = this.cache.get(key);
    return hit && Date.now() - hit.at < ttl ? hit.value : undefined;
  }

  remember(key, value) {
    this.cache.set(key, { at: Date.now(), value });
    if (this.cache.size > 300) this.cache.delete(this.cache.keys().next().value);
    return value;
  }

  async http(url, { method = 'GET', body, gate, fresh, maxWaitMs = MAX_WAIT_MS, forceAnonymous = false, requireLogin = false, headers = {} } = {}) {
    const host = new URL(url).host;
    if (!ALLOWED_HOSTS.has(host)) throw new TradeError(tr('Host não permitido', 'Host not allowed'));
    const hostWait = (this.hostBlockedUntil.get(host) || 0) - Date.now();
    if (hostWait > 0) {
      const s = Math.ceil(hostWait / 1000);
      throw new TradeError(tr(`Aguarde ${s} s para pesquisar de novo.`, `Wait ${s} s before searching again.`), { retry: s });
    }
    // Login first: a signed-out request never uses up a rate slot.
    const signed = !forceAnonymous && host === 'www.pathofexile.com' && (await this.hasLogin());
    if (requireLogin && !signed) throw new TradeError(tr('Entre na sua conta do trade em Configurações → Preço.', 'Sign in to the trade site in Settings → Price.'), { code: 'login' });
    const g = gate ? this.gates[gate] : null;
    if (g) {
      // Asks again after sleeping: another waiting request may have taken the free slot.
      let waited = 0;
      for (let wait = g.waitMs(); wait > 0; wait = g.waitMs()) {
        if (waited + wait > maxWaitMs) {
          const s = Math.ceil(wait / 1000);
          throw new TradeError(gate === 'travel' ? tr(`Aguarde ${s} s e tente de novo.`, `Wait ${s} s and try again.`) : tr(`Aguarde ${s} s para pesquisar de novo.`, `Wait ${s} s before searching again.`), { retry: s });
        }
        await new Promise((r) => setTimeout(r, wait));
        waited += wait;
      }
      g.record(); // right after the check, with no await in between
    }
    let res;
    const t0 = Date.now();
    const doFetch = signed ? (u, init) => tradeAuth.authSession().fetch(u, { ...init, credentials: 'include' }) : (u, init) => net.fetch(u, init);
    // Same user agent as the login window (Cloudflare ties its pass to it).
    const userAgent = signed ? tradeAuth.authSession().getUserAgent() : this.userAgent();
    try {
      res = await doFetch(url, {
        method,
        headers: { Accept: 'application/json', 'User-Agent': userAgent, ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
        body: body ? JSON.stringify(body) : undefined,
        ...(fresh ? { cache: 'no-cache' } : {}),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      throw new TradeError(tr('Sem conexão com o site de trade.', 'No connection to the trade site.'), { network: true, detail: String(err && err.message) });
    }
    this.log('preço: pedido', { path: new URL(url).pathname.slice(0, 40), ms: Date.now() - t0, status: res.status, signed });
    if (g) g.sync(res.headers);
    if (res.status === 429) {
      const retry = Number(res.headers.get('retry-after')) || 10;
      if (g) g.blockedUntil = Math.max(g.blockedUntil, Date.now() + retry * 1000);
      else this.hostBlockedUntil.set(host, Date.now() + retry * 1000);
      throw new TradeError(gate === 'travel' ? tr(`Aguarde ${retry} s e tente de novo.`, `Wait ${retry} s and try again.`) : tr(`Limite de pesquisas atingido. Aguarde ${retry} s.`, `Search limit reached. Wait ${retry} s.`), { retry, status: 429 });
    }
    let text = '';
    try {
      text = await res.text();
    } catch (err) {
      throw new TradeError(tr('Sem conexão com o site de trade.', 'No connection to the trade site.'), { network: true, detail: String(err && err.message) });
    }
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      /* response that is not JSON (e.g. a Cloudflare page) */
    }
    // The site answered "not signed in": the saved cookie is dead, so stop sending it.
    const authExpired = signed && (res.status === 401 || (res.status === 403 && json !== null));
    if (authExpired) tradeAuth.markExpired();
    else if (signed && res.status === 403) tradeAuth.markMaybeExpired();
    if (!res.ok || json === null) {
      const msg = json?.error?.message || (res.status === 403 ? tr('O site de trade recusou o acesso (403).', 'The trade site refused access (403).') : tr(`Resposta inesperada do site (${res.status}).`, `Unexpected response from the site (${res.status}).`));
      throw new TradeError(msg, { status: res.status, authExpired, blocked: res.status === 403 && json === null });
    }
    if (json.error) throw new TradeError(json.error.message || tr('Erro do site de trade.', 'Trade site error.'), { code: json.error.code });
    return json;
  }

  async leagues(force = false) {
    if (this.leagueList && !force) return this.leagueList;
    const guess = this.leagueGuess;
    if (guess && !force && Date.now() - guess.at < FAIL_TTL_MS) return guess.value;
    const failure = !force && this.recentFailure('leagues');
    if (failure) throw failure;
    const tradeList = this.http(`${GGG}/api/trade2/data/leagues`, { fresh: force, forceAnonymous: true }).catch((err) => { throw this.failed('leagues', err); });
    const [j, st] = await Promise.all([tradeList, this.http(`${NINJA}/poe2/api/data/index-state`, { fresh: force }).catch((err) => { this.log('liga: index-state falhou, liga adivinhada', { msg: err.message }); return null; })]);
    const list = (j.result || []).map((l) => ({ id: l.id, text: l.text || l.id }));
    let suggested = '';
    try {
      const cur = (st?.economyLeagues || []).find((l) => l.indexed && !l.hardcore && l.name !== 'Standard' && list.some((x) => x.id === l.name));
      suggested = cur?.name || '';
    } catch {
      /* without poe.ninja, use the first item that is neither Standard nor Hardcore */
    }
    if (!suggested) suggested = list.find((l) => !/^(HC |Hardcore|Standard|SSF)/i.test(l.id))?.id || list[0]?.id || 'Standard';
    const result = { list, suggested };
    if (list.length && st) {
      this.leagueList = result;
      this.leagueGuess = null;
    } else if (list.length) {
      this.leagueGuess = { at: Date.now(), value: result };
    }
    return result;
  }

  async warmUp(league, pt = false) {
    // The first request to the br site takes a few seconds.
    if (pt) void this.statsPt().catch(() => null);
    const [, l] = await Promise.allSettled([this.data(), this.leagues()]);
    const id = league || (l.status === 'fulfilled' ? l.value.suggested : '');
    if (id) await this.ninja(id, 'Currency').catch(() => null);
  }

  data() {
    return this.siteData('data', GGG, 'trade-data-en.json', true);
  }

  // Same lists in the same order as the English site (same ids).
  statsPt() {
    return this.siteData('data-pt', GGG_PT, 'trade-data-pt.json', false);
  }

  // The start-up warm-up and the window ask at the same time: one download serves both.
  siteData(key, base, name, stamp) {
    const mem = this.cached(key, DATA_TTL_MS);
    if (mem) return Promise.resolve(mem);
    let pending = this.loading.get(key);
    if (!pending) {
      pending = this.loadSiteData(key, base, name, stamp).finally(() => this.loading.delete(key));
      this.loading.set(key, pending);
    }
    return pending;
  }

  async loadSiteData(key, base, name, stamp) {
    const file = path.join(this.dataDir, name);
    try {
      const st = fs.statSync(file);
      if (Date.now() - st.mtimeMs < DATA_TTL_MS) return this.remember(key, JSON.parse(fs.readFileSync(file, 'utf8')));
    } catch {
      /* no disk cache */
    }
    let failure = this.recentFailure(key);
    if (!failure) {
      try {
        const [stats, items, stat] = await Promise.all(['stats', 'items', 'static'].map((p) => this.http(`${base}/api/trade2/data/${p}`, { forceAnonymous: true })));
        const data = { stats: stats.result, items: items.result, static: stat.result, ...(stamp ? { at: Date.now() } : {}) };
        try {
          fs.mkdirSync(this.dataDir, { recursive: true });
          fs.writeFileSync(file, JSON.stringify(data));
        } catch {
          /* just not saved to disk */
        }
        return this.remember(key, data);
      } catch (err) {
        failure = this.failed(key, err);
        this.log('preço: dados do site falharam', { key, msg: err.message });
      }
    }
    let old;
    try {
      old = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
      throw failure;
    }
    // Kept only until the failure expires, so the site is asked again then.
    this.cache.set(key, { at: Date.now() - DATA_TTL_MS + FAIL_TTL_MS, value: old });
    return old;
  }

  // A dead login is dropped by http(); the same request then goes once without it.
  async httpOrAnonymous(url, init, anonRetry = true) {
    try {
      return await this.http(url, init);
    } catch (err) {
      if (!err.authExpired || init.forceAnonymous || !anonRetry) throw err;
      return this.http(url, { ...init, forceAnonymous: true });
    }
  }

  async search(league, query, opts = {}) {
    const key = 'search:' + (opts.forceAnonymous ? 'anon:' : '') + league + JSON.stringify(query);
    const hit = this.cached(key, CACHE_TTL_MS);
    if (hit) return hit;
    const j = await this.httpOrAnonymous(`${GGG}/api/trade2/search/poe2/${encodeURIComponent(league)}`, {
      method: 'POST',
      body: query,
      gate: 'search',
      maxWaitMs: opts.maxWaitMs ?? MAX_WAIT_MS,
      forceAnonymous: !!opts.forceAnonymous,
    }, opts.anonRetry !== false);
    return this.remember(key, { id: j.id, result: j.result || [], total: j.total || 0, inexact: !!j.inexact });
  }

  async fetchListings(ids, queryId, opts = {}) {
    if (!Array.isArray(ids) || !ids.length || ids.length > 10) throw new TradeError(tr('Lote inválido', 'Invalid batch'));
    if (!/^[A-Za-z0-9_-]+$/.test(queryId) || ids.some((i) => !/^[a-f0-9]+$/i.test(i))) throw new TradeError(tr('Consulta inválida', 'Invalid query'));
    const key = 'fetch:' + (opts.forceAnonymous ? 'anon:' : '') + ids.join(',');
    const hit = this.cached(key, CACHE_TTL_MS);
    if (hit) return hit.map((r) => (r.listing && this.spentTokens.has(r.listing.hideout_token) ? { ...r, listing: { ...r.listing, hideout_token: undefined } } : r));
    const j = await this.httpOrAnonymous(`${GGG}/api/trade2/fetch/${ids.join(',')}?query=${queryId}&realm=poe2`, {
      gate: 'fetch',
      maxWaitMs: opts.maxWaitMs ?? MAX_WAIT_MS,
      forceAnonymous: !!opts.forceAnonymous,
    });
    // Diagnostics (no personal data).
    const rs = (j.result || []).filter(Boolean);
    this.log('preço: anúncios', { n: rs.length, sussurro: rs.filter((r) => r.listing && r.listing.whisper).length, token: rs.filter((r) => r.listing && r.listing.whisper_token).length, esconderijo: rs.filter((r) => r.listing && r.listing.hideout_token).length, online: rs.filter((r) => r.listing && r.listing.account && r.listing.account.online).length, imediata: rs.filter((r) => r.listing && r.listing.fee != null).length });
    return this.remember(key, (j.result || []).filter(Boolean));
  }

  // Live search may send one signed token for a batch of new listings; it dies in seconds, so it is fetched once and never cached.
  async fetchLiveBatch(token, queryId) {
    if (typeof token !== 'string' || !/^[A-Za-z0-9._-]{16,4096}$/.test(token) || !/^[A-Za-z0-9_-]+$/.test(String(queryId))) throw new TradeError(tr('Consulta inválida', 'Invalid query'));
    const j = await this.http(`${GGG}/api/trade2/fetch/${token}?query=${queryId}&realm=poe2`, { gate: 'fetch', maxWaitMs: LIVE_WAIT_MS, requireLogin: true, fresh: true });
    return (j.result || []).filter(Boolean);
  }

  // Same request as the site's "Travel to Hideout" button: one per player click, signed in only, no retry.
  async travelToHideout(token) {
    if (typeof token !== 'string' || !/^[A-Za-z0-9._~+/=-]{16,4096}$/.test(token)) throw new TradeError(tr('Anúncio sem viagem ao esconderijo.', 'This listing has no hideout travel.'));
    // Checked before the rate gate, so a click while signed out does not use up the next slot.
    if (!(await this.hasLogin())) throw new TradeError(tr('Entre na sua conta do trade em Configurações → Preço.', 'Sign in to the trade site in Settings → Price.'), { code: 'login' });
    const j = await this.http(`${GGG}/api/trade2/whisper`, {
      method: 'POST',
      body: { token },
      gate: 'travel',
      maxWaitMs: 0,
      fresh: true,
      requireLogin: true,
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
    }).catch((err) => {
      // Not in the seller's league: the token is still good once the player switches league.
      if (err.status === 400 && /same league/i.test(err.message))
        throw new TradeError(tr('Você precisa estar online na mesma liga do vendedor. Entre nessa liga e clique de novo.', 'You must be online in the same league as the seller. Join that league and click again.'), { status: 400, code: 'league' });
      throw err;
    });
    if (this.spentTokens.size > 500) this.spentTokens.clear();
    this.spentTokens.add(token);
    this.log('esconderijo: viagem pedida', { ok: !!j.success });
    return { success: !!j.success };
  }

  async exchange(league, query) {
    const key = 'exchange:' + league + JSON.stringify(query);
    const hit = this.cached(key, CACHE_TTL_MS);
    if (hit) return hit;
    const j = await this.httpOrAnonymous(`${GGG}/api/trade2/exchange/poe2/${encodeURIComponent(league)}`, { method: 'POST', body: query, gate: 'exchange' });
    const result = Array.isArray(j.result) ? j.result : Object.values(j.result || {});
    return this.remember(key, { id: j.id, total: j.total || 0, result });
  }

  // Prices in Divine; a failed download keeps the old prices, but with `force` the failure is reported.
  async ninja(league, type, force = false) {
    if (!NINJA_TYPES.has(type)) return null;
    const key = `${league}:${type}`;
    let entry = this.prices.get(key);
    if (!entry) this.prices.set(key, (entry = { league, type, value: null, interest: 0, loading: null }));
    entry.interest = Date.now();
    this.watchPrices();
    if (entry.value && !force && Date.now() - entry.value.at < PRICE_AGE_MS) return entry.value;
    try {
      return await this.downloadPrices(entry);
    } catch (err) {
      if (entry.value && !force) return entry.value;
      throw err;
    }
  }

  downloadPrices(entry) {
    entry.loading ??= this.fetchPrices(entry.league, entry.type)
      .then((value) => (entry.value = value))
      .finally(() => (entry.loading = null));
    return entry.loading;
  }

  watchPrices() {
    if (this.priceTimer) return;
    this.priceTimer = setInterval(() => {
      const now = Date.now();
      for (const e of this.prices.values()) {
        if (!e.value || now - e.value.at < PRICE_AGE_MS || now - e.interest > PRICE_INTEREST_MS) continue;
        void this.downloadPrices(e).catch(() => null);
      }
    }, PRICE_CHECK_MS);
    this.priceTimer.unref?.();
  }

  async fetchPrices(league, type) {
    // Always revalidated: our memory is the cache, so `at` is the real time of the prices.
    const j = await this.http(`${NINJA}/poe2/api/economy/exchange/current/overview?league=${encodeURIComponent(league)}&type=${encodeURIComponent(type)}`, { fresh: true });
    const names = new Map((j.items || []).map((i) => [i.id, i]));
    const lines = {};
    for (const l of j.lines || []) {
      const it = names.get(l.id);
      lines[l.id] = {
        name: it?.name || l.id,
        value: l.primaryValue,
        change: l.sparkline?.totalChange ?? null,
        volume: l.volumePrimaryValue ?? null,
        detailsId: it?.detailsId || '',
        image: it?.image || '',
        spark: Array.isArray(l.sparkline?.data) ? l.sparkline.data : [],
      };
    }
    // Divine has no line of its own: it enters with value 1.
    const primary = j.core?.primary || 'divine';
    const pit = names.get(primary);
    if (pit && !lines[primary]) lines[primary] = { name: pit.name, value: 1, change: null, volume: null, detailsId: pit.detailsId || '', image: pit.image || '', spark: [] };
    const unpriced = {};
    for (const [id, it] of names) if (!lines[id]) unpriced[id] = { name: it.name || id, image: it.image || '' };
    return { rates: j.core?.rates || {}, primary, lines, unpriced, at: Date.now() };
  }

  _entryWeight(entry) {
    const pm = entry?.item?.pseudoMods?.[0];
    const line = typeof pm === 'string' ? pm : pm?.description || '';
    const m = /Sum:\s*([+-]?\d+(?:\.\d+)?)/.exec(String(line));
    return m ? Number(m[1]) : 0;
  }

  _isComplexityError(err) {
    return !!err && err.status === 400 && /too complex|complexity|exceeds|too many/i.test(String(err.message || ''));
  }

  _isUnknownSortKeyError(err) {
    return !!err && err.status === 400 && /unknown sort key/i.test(String(err.message || ''));
  }

  _isLoginError(err) {
    return !!err && (err.status === 401 || err.status === 403 || /logging in|log in|logged in/i.test(String(err.message || '')));
  }

  _pickCountSort(filters) {
    const list = Array.isArray(filters) ? filters : [];
    const exp = list.find((f) => typeof f?.id === 'string' && f.id.startsWith('explicit.'));
    const topId = exp?.id || (typeof list[0]?.id === 'string' ? list[0].id : '');
    return topId ? { [`stat.${topId}`]: 'desc' } : { price: 'asc' };
  }

  _reduceStatFilters(body, minFilters = 6) {
    const next = structuredClone(body);
    const stats = next?.query?.stats;
    const g0 = Array.isArray(stats) ? stats[0] : null;
    if (!g0 || (g0.type !== 'weight' && g0.type !== 'count') || !Array.isArray(g0.filters)) return null;
    const prevCount = g0.filters.length;
    if (prevCount <= minFilters) return null;
    const nextCount = Math.max(minFilters, Math.floor(prevCount / 2));
    g0.filters = g0.filters.slice(0, nextCount);
    if (g0.type === 'weight' && Number(g0.value?.min) > 0) g0.value = { ...g0.value, min: Number(g0.value.min) * (nextCount / prevCount) };
    else if (g0.type === 'count' && Number(g0.value?.min) > nextCount) g0.value = { ...g0.value, min: nextCount };
    next.query.stats = [g0, ...stats.slice(1).filter((grp) => grp && Array.isArray(grp.filters) && grp.filters.length > 0)];
    if (next.sort && typeof next.sort === 'object') {
      const kept = new Set(g0.filters.map((f) => String(f?.id || '')));
      if (Object.keys(next.sort).some((k) => k.startsWith('stat.') && !kept.has(k.slice(5)))) next.sort = this._pickCountSort(g0.filters);
    }
    return next;
  }

  // Without login a weighted sum is often too complex: "at least N of the 12 heaviest mods" instead.
  _weightToCount(body, maxFilters = 12) {
    const next = structuredClone(body);
    const stats = next?.query?.stats;
    if (!Array.isArray(stats) || stats[0]?.type !== 'weight' || !Array.isArray(stats[0].filters)) return null;
    const ranked = stats[0].filters
      .filter((f) => f?.id && Math.abs(Number(f?.value?.weight) || 0) > 1e-4)
      .sort((a, b) => Math.abs(Number(b?.value?.weight) || 0) - Math.abs(Number(a?.value?.weight) || 0));
    const top = [];
    const seen = new Set();
    for (const f of ranked) {
      if (top.length >= maxFilters) break;
      if (seen.has(f.id)) continue;
      seen.add(f.id);
      top.push({ id: f.id });
    }
    if (!top.length) return null;
    next.query.stats = [
      { type: 'count', value: { min: Math.max(1, Math.min(3, top.length)) }, filters: top },
      ...stats.slice(1).filter((grp) => grp && Array.isArray(grp.filters) && grp.filters.length > 0),
    ];
    next.sort = this._pickCountSort(top);
    return next;
  }

  async _fetchBatches(ids, queryId, maxFetch, anon, onProgress) {
    const slice = ids.slice(0, maxFetch);
    const pages = Math.max(1, Math.ceil(slice.length / 10));
    const items = [];
    for (let i = 0; i < slice.length; i += 10) {
      onProgress?.({ stage: 'fetching', page: Math.floor(i / 10) + 1, pages, fetched: items.length, total: slice.length });
      items.push(...(await this.fetchListings(slice.slice(i, i + 10), queryId, { maxWaitMs: UPGRADE_WAIT_MS, forceAnonymous: anon })));
    }
    return items;
  }

  async _upgradeSearch(league, body, anon, isWeapon) {
    let cur = structuredClone(body);
    let converted = false;
    for (let attempt = 0; attempt < UPGRADE_MAX_ATTEMPTS; attempt++) {
      try {
        const res = await this.search(league, cur, { maxWaitMs: UPGRADE_WAIT_MS, forceAnonymous: anon, anonRetry: false });
        return { res, body: cur };
      } catch (err) {
        // Only a rejected query (400) is adjusted and sent again; limits, login and network errors stop here.
        if (err?.status !== 400) throw err;
        if (anon && isWeapon && cur?.sort?.['total.dps']) {
          cur = { ...structuredClone(cur), sort: { dps: 'desc' } };
          continue;
        }
        if (this._isUnknownSortKeyError(err) && cur?.sort && Object.keys(cur.sort).some((k) => k.startsWith('stat.'))) {
          cur = { ...structuredClone(cur), sort: { price: 'asc' } };
          continue;
        }
        if (this._isComplexityError(err)) {
          if (anon && !converted && cur?.query?.stats?.[0]?.type === 'weight') {
            const next = this._weightToCount(cur, 12);
            if (next) {
              converted = true;
              this.log('upgrade: soma ponderada virou contagem', { mods: next.query.stats[0].filters.length });
              cur = next;
              continue;
            }
          }
          const reduced = this._reduceStatFilters(cur, 6);
          if (reduced) {
            this.log('upgrade: busca complexa, menos mods', { antes: cur?.query?.stats?.[0]?.filters?.length || 0, depois: reduced.query.stats[0].filters.length });
            cur = reduced;
            continue;
          }
        }
        throw err;
      }
    }
    throw new TradeError(tr('A busca ficou complexa demais para o site de trade.', 'The search is too complex for the trade site.'), { status: 400 });
  }

  _withMin(body, min) {
    const next = structuredClone(body);
    next.query.stats[0].value = { ...next.query.stats[0].value, min };
    return next;
  }

  async _firstUpgradeSearch(league, postBody, anonymousPostBody, isWeapon) {
    const signedIn = (await tradeAuth.status().catch(() => ({ loggedIn: false }))).loggedIn;
    const useAuth = signedIn && !!postBody;
    const startBody = structuredClone(useAuth ? postBody : anonymousPostBody || postBody);
    try {
      const { res, body } = await this._upgradeSearch(league, startBody, !useAuth, isWeapon);
      const usedAnonymousFallback = !useAuth && !!anonymousPostBody && !!postBody && postBody !== anonymousPostBody;
      return { res, body, useAuth, usedAnonymousFallback, sessionExpired: false };
    } catch (err) {
      if (!useAuth || !anonymousPostBody || err?.blocked || !(this._isLoginError(err) || this._isComplexityError(err))) throw err;
      const sessionExpired = this._isLoginError(err);
      if (sessionExpired) tradeAuth.markMaybeExpired();
      const { res, body } = await this._upgradeSearch(league, structuredClone(anonymousPostBody), true, isWeapon);
      return { res, body, useAuth: false, usedAnonymousFallback: true, sessionExpired };
    }
  }

  // Halves the minimum weight while too few listings, or raises it halfway to the best one at 10000+.
  async _adjustUpgradeWeight(league, start, maxFetch, anon, isWeapon) {
    let { res, body } = start;
    let broad = null;
    for (let step = 1; step < UPGRADE_WEIGHT_STEPS; step++) {
      const total = Number(res.total) || 0;
      const curMin = Number(body.query.stats[0].value?.min) || 0;
      if (total > maxFetch && total < UPGRADE_TOO_MANY) break;
      if (total < maxFetch) {
        if (curMin <= 0.5) break;
        ({ res, body } = await this._upgradeSearch(league, this._withMin(body, curMin / 2), anon, isWeapon));
        if ((res.total || 0) >= maxFetch) break;
        continue;
      }
      if (!Array.isArray(res.result) || !res.result.length) break;
      const items = await this.fetchListings(res.result.slice(0, 10), res.id, { maxWaitMs: UPGRADE_WAIT_MS, forceAnonymous: anon });
      broad = { id: res.id, ids: res.result, items };
      const highest = this._entryWeight(items[0]);
      if (!(highest > curMin)) break;
      ({ res, body } = await this._upgradeSearch(league, this._withMin(body, (highest + curMin) / 2), anon, isWeapon));
    }
    return { res, body, broad };
  }

  async _adjustUpgradeCount(league, start, maxFetch, anon, isWeapon) {
    let { res, body } = start;
    const target = Math.min(20, maxFetch);
    for (let step = 0; step < 3; step++) {
      const curMin = Number(body.query.stats[0].value?.min) || 1;
      if ((Number(res.total) || 0) >= target || curMin <= 1) break;
      ({ res, body } = await this._upgradeSearch(league, this._withMin(body, curMin - 1), anon, isWeapon));
    }
    return { res, body, broad: null };
  }

  async _backfillUpgrades(items, broad, maxFetch, anon, onProgress) {
    const out = [...items];
    const seen = new Set(out.map((x) => x.id));
    for (const it of broad.items) {
      if (out.length >= maxFetch) break;
      if (it?.id && !seen.has(it.id)) {
        seen.add(it.id);
        out.push(it);
      }
    }
    const need = maxFetch - out.length;
    const rest = need > 0 ? broad.ids.filter((id) => !seen.has(id)).slice(0, need) : [];
    if (rest.length) out.push(...(await this._fetchBatches(rest, broad.id, need, anon, onProgress)));
    return out;
  }

  async searchUpgradesPaginated({ league, postBody, anonymousPostBody, isWeapon = false, fetchPages = UPGRADE_MAX_PAGES, adjustWeight = true, onProgress } = {}) {
    if (!postBody && !anonymousPostBody) throw new TradeError(tr('A busca veio vazia.', 'The search came out empty.'), { status: 400 });
    const maxFetch = Math.max(1, Math.min(UPGRADE_MAX_PAGES, Number(fetchPages) || UPGRADE_MAX_PAGES)) * 10;
    const first = await this._firstUpgradeSearch(league, postBody, anonymousPostBody, isWeapon);
    const anon = !first.useAuth;
    const type0 = first.body?.query?.stats?.[0]?.type;
    let adjusted = { res: first.res, body: first.body, broad: null };
    if (adjustWeight && type0 === 'weight') adjusted = await this._adjustUpgradeWeight(league, first, maxFetch, anon, isWeapon);
    else if (adjustWeight && type0 === 'count') adjusted = await this._adjustUpgradeCount(league, first, maxFetch, anon, isWeapon);
    const { res, body, broad } = adjusted;

    const ids = Array.isArray(res.result) ? res.result : [];
    let items = ids.length ? await this._fetchBatches(ids, res.id, maxFetch, anon, onProgress) : [];
    if (broad && items.length < maxFetch) items = await this._backfillUpgrades(items, broad, maxFetch, anon, onProgress);

    return {
      queryId: res.id,
      total: Number(res.total) || items.length,
      fetchedCount: items.length,
      items,
      finalQuery: body,
      usedAnonymousFallback: first.usedAnonymousFallback,
      sessionExpired: first.sessionExpired,
      authenticated: first.useAuth,
      league,
    };
  }
}

module.exports = { TradeClient, TradeError, LIVE_WAIT_MS };
