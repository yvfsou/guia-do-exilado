import { Injectable, computed, inject, signal } from '@angular/core';
import { tradeSiteUrl, travelSpent } from '../../background/trade-site';
import { bridge } from '../../background/bridge';
import { ConfigService } from '../../background/config.service';
import { I18n } from '../../i18n/i18n';
import { PriceDataService } from './price-data.service';
import { buildExchangeQuery } from './pathofexile-bulk';
import { buildSearchQuery, statIds } from './pathofexile-trade';
import { type Listing, type PricePlan } from '../filters/interfaces';
import type { BulkRow, ExchangeResult, FetchedItem, ListingRow, NinjaRef } from './price.models';
import { DIV_FROM, fullDate, groupListings, normalizedPrice, sellerStatus, timeAgo, toListingRows } from './listing-rows';
import { ninjaLeagueSlug } from '../../background/ninja-slug';

export type { BulkRow, ListingRow, NinjaRef } from './price.models';

const NINJA_BASE = 'https://poe.ninja/poe2/economy';

// One query per player action.
@Injectable({ providedIn: 'root' })
export class PriceService {
  private cfg = inject(ConfigService);
  private data = inject(PriceDataService);
  private i18n = inject(I18n);

  readonly league = signal('');
  readonly leagues = signal<{ id: string; text: string }[]>([]);
  readonly autoLeague = signal(false);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly retry = signal(0);
  readonly listings = signal<ListingRow[]>([]);
  readonly total = signal(0);
  readonly bulk = signal<BulkRow[]>([]);
  readonly reference = signal<NinjaRef | null>(null);
  readonly queryId = signal('');
  readonly searched = signal(false);
  // Search too complex for the site: ran again simpler ("any origin" mods as normal, unchecked ones left out).
  readonly simplified = signal(false);
  private values = new Map<string, number>();
  readonly oilValues = signal<Record<string, number>>({});
  private rates: Record<string, number> = {};
  private token = 0;
  private leagueFromSetting = false;
  private leagueChecked = false;
  readonly core = computed(() => this.cfg.config().price.coreCurrency);

  async prepare(): Promise<string | null> {
    // The price reference loads in the background and the search never waits for it (only the Divine value would be missing).
    const [err, lerr] = await Promise.all([this.data.load(), this.resolveLeague()]);
    if (err || lerr) return err || lerr;
    void this.loadCurrency();
    return null;
  }

  private async resolveLeague(): Promise<string | null> {
    const wanted = this.cfg.config().price.league;
    if (this.league() && (!wanted || this.leagueChecked)) return null;
    const r = await bridge.price.leagues();
    if (r.ok) this.leagues.set(r.data.list);
    // The league was changed while the list was loading: starts over with the current choice.
    if (this.cfg.config().price.league !== wanted) return this.resolveLeague();
    if (wanted) {
      this.leagueChecked = true;
      // An ended league goes back to automatic; offline, or a private league "(PL12345)" the public list never shows, keeps the saved one.
      if (!r.ok || !r.data.list.length || /\(PL\d+\)$/.test(wanted) || r.data.list.some((l) => l.id === wanted)) {
        this.league.set(wanted);
        this.autoLeague.set(false);
        return null;
      }
      this.leagueFromSetting = false;
      this.values.clear();
      this.cfg.patch('price', { league: '' });
    }
    if (!r.ok) return r.error;
    this.league.set(r.data.suggested);
    this.autoLeague.set(true);
    return null;
  }

  async loadLeagues(): Promise<void> {
    const r = await bridge.price.leagues();
    if (r.ok) this.leagues.set(r.data.list);
  }

  pickLeague(id: string): void {
    if (!id || id === this.league()) return;
    this.reset();
    this.league.set(id);
    this.autoLeague.set(false);
    this.leagueFromSetting = true;
    this.values.clear();
    this.rates = {};
    this.oilValues.set({});
    void this.loadCurrency();
    this.cfg.patch('price', { league: id });
  }

  syncLeague(): void {
    const wanted = this.cfg.config().price.league;
    if (wanted && wanted !== this.league()) {
      this.league.set(wanted);
      this.autoLeague.set(false);
      this.values.clear();
    } else if (!wanted && this.leagueFromSetting) {
      this.league.set('');
      this.values.clear();
    }
    this.leagueFromSetting = !!wanted;
  }

  reset(): void {
    this.token++;
    this.busy.set(false);
    this.travelMsg.set(null);
    this.error.set(null);
    this.retry.set(0);
    this.listings.set([]);
    this.bulk.set([]);
    this.total.set(0);
    this.reference.set(null);
    this.queryId.set('');
    this.searched.set(false);
  }

  // The main process answers from memory unless the prices are old.
  private async loadCurrency(): Promise<void> {
    const league = this.league();
    try {
      const r = await bridge.price.ninja(league, 'Currency');
      if (!r.ok || !r.data || league !== this.league()) return;
      this.rates = r.data.rates;
      for (const [id, l] of Object.entries(r.data.lines)) this.values.set(id, l.value);
      this.values.set(r.data.primary || 'divine', 1);
      this.refreshDiv();
    } catch {
      // Without poe.ninja the listings still show, only without the value in Divine.
    }
  }

  // For listings already on screen when the prices arrive late.
  private refreshDiv(): void {
    const rows = this.listings();
    if (rows.some((x) => x.div === null)) this.listings.set(rows.map((x) => (x.div === null && x.currency ? { ...x, div: this.toDiv(x.currency, x.amount) } : x)));
    const bulk = this.bulk();
    if (bulk.some((x) => x.div === null)) {
      const done = bulk.map((x) => (x.div === null ? { ...x, div: this.toDiv(x.have, x.rate) } : x));
      this.bulk.set(done.sort((a, b) => (a.div ?? Infinity) - (b.div ?? Infinity)));
    }
  }

  async loadAugmentPrices(): Promise<Map<string, number>> {
    const lg = this.league();
    const out = new Map<string, number>();
    for (const type of ['Runes', 'SoulCores']) {
      const r = await bridge.price.ninja(lg, type);
      if (!r.ok || !r.data) continue;
      for (const l of Object.values(r.data.lines)) out.set(l.name.toLowerCase(), l.value);
    }
    return out;
  }

  async loadCatalystPrices(): Promise<Map<string, number>> {
    const out = new Map<string, number>();
    const r = await bridge.price.ninja(this.league(), 'Breach');
    if (r.ok && r.data) for (const [id, l] of Object.entries(r.data.lines)) out.set(id, l.value);
    return out;
  }

  async loadOils(): Promise<void> {
    const lg = this.league();
    if (!lg) return;
    const r = await bridge.price.ninja(lg, 'Delirium');
    if (!r.ok || !r.data || lg !== this.league()) return;
    const out: Record<string, number> = {};
    for (const [id, l] of Object.entries(r.data.lines)) out[id] = l.value;
    this.oilValues.set(out);
  }

  toDiv(id: string, amount: number): number | null {
    const v = this.values.get(id);
    return v === undefined ? null : v * amount;
  }

  parts(div: number | null | undefined): { n: string; id: string; text: string } {
    const core = this.core();
    const perDiv = this.rates[core];
    const useDiv = div == null || div >= DIV_FROM || !perDiv;
    const id = useDiv ? 'divine' : core;
    const v = div == null ? 0 : useDiv ? div : div * perDiv;
    return { n: div == null ? '—' : this.num(v), id, text: this.data.currency(id)?.text ?? id };
  }

  image(id: string): string {
    return this.data.currency(id)?.image ?? '';
  }

  format(div: number | null | undefined): string {
    if (div == null) return '—';
    const core = this.core();
    const perDiv = this.rates[core];
    if (div >= DIV_FROM || !perDiv) return `${this.num(div)} div`;
    return `${this.num(div * perDiv)} ${core === 'exalted' ? 'ex' : 'c'}`;
  }

  // Listing price converted like EE2 shows it next to the original: "(12 ex)".
  normalized(row: ListingRow): string {
    const v = normalizedPrice(row, this.core(), this.rates[this.core()]);
    if (!v) return '';
    return `${this.num(v.n)} ${v.id === 'divine' ? 'div' : v.id === 'exalted' ? 'ex' : 'c'}`;
  }

  num(n: number): string {
    const r = n >= 100 ? Math.round(n) : n >= 10 ? Math.round(n * 10) / 10 : Math.round(n * 100) / 100;
    return r.toLocaleString(this.i18n.lang() === 'en' ? 'en-US' : 'pt-BR');
  }

  private fail(message: string, retry = 0): void {
    this.error.set(message);
    this.retry.set(retry);
  }

  // Many listings and few in common currencies: prices are probably fixed in cheap currencies.
  readonly likelyFixed = computed(() => {
    const rows = this.listings();
    if (rows.length <= 15) return false;
    const common = rows.filter((r) => /chaos|exalted|divine/i.test(r.currency) || (/^(aug|regal|transmute)$/i.test(r.currency) && r.amount < 30));
    return common.length < 5;
  });

  // One message per click.
  whisper(row: ListingRow): void {
    if (row.whisper) bridge.price.whisper(row.whisper);
  }

  readonly travelMsg = signal<{ ok: boolean; text: string } | null>(null);
  readonly travelling = signal(false);

  // One request per click, same as the site's "Travel to Hideout"; an expired token asks for a new search.
  async travel(row: ListingRow): Promise<void> {
    if (!row.hideoutToken || this.travelling()) return;
    this.travelling.set(true);
    const my = this.token;
    const token = row.hideoutToken;
    try {
      const r = await bridge.price.travel(token);
      if (my !== this.token) return;
      // A token works once: after the site read it, it never goes back (a wait, login or 429 keeps it).
      if (travelSpent(r)) this.listings.update((rows) => rows.map((x) => (x.hideoutToken === token ? { ...x, hideoutToken: '' } : x)));
      this.travelMsg.set(r.ok && r.data.success ? { ok: true, text: this.i18n.t('price.travelOk') } : { ok: false, text: this.i18n.t('price.travelFail', { why: r.ok ? '' : r.error }) });
    } finally {
      this.travelling.set(false);
    }
  }

  tradeUrl(): string {
    const id = this.queryId();
    const url = `https://www.pathofexile.com/trade2/search/poe2/${encodeURIComponent(this.league())}/${id}`;
    return id ? tradeSiteUrl(url, this.cfg.config().ui?.gameNames === 'pt' ? 'pt' : 'en') : '';
  }

  async run(plan: PricePlan, listing: Listing): Promise<void> {
    const my = ++this.token;
    this.busy.set(true);
    this.travelMsg.set(null);
    this.error.set(null);
    this.retry.set(0);
    this.listings.set([]);
    this.bulk.set([]);
    this.total.set(0);
    this.reference.set(null);
    this.queryId.set('');
    this.simplified.set(false);
    try {
      if (plan.mode === 'bulk' && plan.bulk) await this.runBulk(plan, listing, my);
      else if (plan.mode === 'search') await this.runSearch(plan, listing, my);
      if (my === this.token) this.searched.set(true);
    } catch {
      // A malformed answer must end in a message, not in a search that never finishes.
      if (my === this.token) this.fail(this.i18n.t('price.unexpected'));
    } finally {
      if (my === this.token) this.busy.set(false);
    }
  }

  private async runSearch(plan: PricePlan, listing: Listing, my: number): Promise<void> {
    const league = this.league();
    let s = await bridge.price.search(league, buildSearchQuery(plan, listing));
    // The site refuses searches with many filters (each "special OR normal" group counts as 2): tries again without those groups.
    if (!s.ok && /too complex/i.test(s.error) && plan.stats.some((x) => (x.enabled && x.kind === 'stat' && statIds(x).length > 1) || (!x.enabled && x.kind === 'stat'))) {
      s = await bridge.price.search(league, buildSearchQuery(plan, listing, undefined, true));
      if (s.ok && my === this.token) this.simplified.set(true);
    }
    if (my !== this.token) return;
    if (!s.ok) return this.fail(s.error, s.retry);
    this.total.set(s.data.total);
    this.queryId.set(s.data.id);
    // The first two pages (10 + 10 listings) go together; the list shows as soon as the first arrives.
    const pages = [s.data.result.slice(0, 10), s.data.result.slice(10, 20)].filter((p) => p.length);
    const done: ListingRow[][] = [];
    await Promise.all(
      pages.map(async (ids, i) => {
        const f = await bridge.price.fetch(ids, s.data.id);
        if (my !== this.token) return;
        if (!f.ok) {
          if (i === 0) this.fail(f.error, f.retry);
          return;
        }
        done[i] = toListingRows(f.data as FetchedItem[], {
          accountName: this.cfg.config().price.accountName,
          league: this.league(),
          lang: this.i18n.lang(),
          currency: (id) => this.data.currency(id),
          toDiv: (id, amount) => this.toDiv(id, amount),
        });
        // Only the pages that arrived in order from the first one: page 2 alone would pass for the cheapest listings.
        const ready: ListingRow[] = [];
        for (let k = 0; k < pages.length && done[k]; k++) ready.push(...done[k]);
        if (ready.length) this.listings.set(groupListings(ready));
      }),
    );
  }

  private async runBulk(plan: PricePlan, listing: Listing, my: number): Promise<void> {
    const league = this.league();
    const item = plan.bulk!;
    const core = this.cfg.config().price.coreCurrency;
    const have = [core, 'divine', 'chaos'].filter((h, i, a) => a.indexOf(h) === i && h !== item.id);
    void this.loadNinja(plan, my);
    const r = await bridge.price.exchange(league, buildExchangeQuery(item.id, have, listing));
    if (my !== this.token) return;
    if (!r.ok) return this.fail(r.error, r.retry);
    this.total.set(r.data.total);
    this.queryId.set(r.data.id);
    const rows: BulkRow[] = [];
    for (const raw of r.data.result as ExchangeResult[]) {
      // Like EE2: a listing with several offers may price another pair.
      if (raw.listing.offers?.length !== 1) continue;
      const offer = raw.listing.offers[0];
      if (!offer.item.amount) continue;
      const cur = this.data.currency(offer.exchange.currency);
      const rate = offer.exchange.amount / offer.item.amount;
      rows.push({
        have: offer.exchange.currency,
        haveText: cur?.text ?? offer.exchange.currency,
        image: cur?.image ?? '',
        rate,
        lot: offer.item.amount,
        lotPay: offer.exchange.amount,
        stock: offer.item.stock,
        ago: timeAgo(raw.listing.indexed, this.i18n.lang()),
        agoFull: fullDate(raw.listing.indexed, this.i18n.lang()),
        status: sellerStatus(raw.listing.account),
        account: raw.listing.account.name,
        ign: raw.listing.account.lastCharacterName ?? '',
        div: this.toDiv(offer.exchange.currency, rate),
      });
    }
    rows.sort((a, b) => (a.div ?? Infinity) - (b.div ?? Infinity));
    this.bulk.set(rows.slice(0, 60));
  }

  private async loadNinja(plan: PricePlan, my: number): Promise<void> {
    const item = plan.bulk!;
    const r = await bridge.price.ninja(this.league(), item.group);
    if (my !== this.token || !r.ok || !r.data) return;
    const line = r.data.lines[item.id];
    if (!line) return;
    // Only the Currency page has a known address; for the other types the button has no link.
    const url = item.group === 'Currency' ? `${NINJA_BASE}/${ninjaLeagueSlug(this.league())}/currency/${line.detailsId}` : '';
    const sorted = Object.entries(r.data.lines)
      .filter(([, l]) => l.value > 0)
      .sort((a, b) => a[1].value - b[1].value);
    const at = sorted.findIndex(([id]) => id === item.id);
    const near = at < 0 ? [] : [...sorted.slice(Math.max(0, at - 2), at), ...sorted.slice(at + 1, at + 3)];
    const related = near.map(([, l]) => ({ name: l.name, div: l.value, change: l.change, image: l.image ? (l.image.startsWith('http') ? l.image : 'https://web.poecdn.com' + l.image) : '' }));
    this.reference.set({ name: line.name, div: line.value, change: line.change, volume: line.volume, url, spark: line.spark ?? [], related });
  }
}
