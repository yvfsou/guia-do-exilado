// Shared loader for the real item texts copied from the game (Ctrl+Alt+C). Used by test-item-parser, test-price-filters and test-trade-query.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';

// The app imports TypeScript files without extension (also from parent folders).
// map-parser.ts imports the type MapModType without `import type`, which Node's type stripping cannot erase.
registerHooks({
  resolve: (spec, ctx, next) => (/^\.\.?\//.test(spec) && !path.extname(spec) && ctx.parentURL?.endsWith('.ts') ? next(spec + '.ts', ctx) : next(spec, ctx)),
  load: (url, ctx, next) => {
    const out = next(url, ctx);
    if (!url.endsWith('/parser/map-parser.ts')) return out;
    return { ...out, source: String(out.source).replace(/import \{ MAP_MOD_LABELS, MapModType \}/, 'import { MAP_MOD_LABELS, type MapModType }') };
  },
});

export const root = path.resolve(import.meta.dirname, '..');
const read = (...p) => fs.readFileSync(path.join(root, ...p), 'utf8').replace(/\r/g, '');
const blocks = (text) => text.split(/^=====\s*$/m).map((b) => b.trim()).filter(Boolean);

// { name, lang, text } for every real item; `lang` is the game client language.
export function loadFixtures() {
  const out = [];
  const add = (name, text) => out.push({ name, lang: /^Classe do Item: /m.test(text) ? 'pt' : 'en', text });
  for (const file of fs.readdirSync(path.join(root, 'scripts', 'fixtures', 'items'))) add('items/' + file, read('scripts', 'fixtures', 'items', file).trim());
  blocks(read('scripts', 'fixtures', 'itens-gemas-emocoes-reliquias.txt')).forEach((t, i) => add(`gemas-emocoes-reliquias#${i + 1}`, t));
  blocks(read('scripts', 'fixtures', 'itens-pt.txt')).forEach((t, i) => add(`itens-pt#${i + 1}`, t));
  [...read('docs', 'EXEMPLOS_ITENS.md').matchAll(/```\n([\s\S]*?)```/g)].forEach((m, i) => add(`EXEMPLOS_ITENS#${i + 1}`, m[1].trim()));
  return out;
}

// Trade lists saved by the app (open one price check before running); null when missing.
export function loadTradeData() {
  const dir = path.join(process.env.APPDATA ?? '', 'guia-do-exilado', 'price-data');
  try {
    return {
      en: JSON.parse(fs.readFileSync(path.join(dir, 'trade-data-en.json'), 'utf8')),
      pt: fs.existsSync(path.join(dir, 'trade-data-pt.json')) ? JSON.parse(fs.readFileSync(path.join(dir, 'trade-data-pt.json'), 'utf8')) : null,
    };
  } catch {
    return null;
  }
}

// Portuguese -> English translator built like the app does (needs both trade lists).
export async function ptTranslator(trade) {
  if (!trade?.pt) return null;
  const lang = await import('../renderer/src/parser/item-lang.ts');
  const names = JSON.parse(read('renderer', 'public', 'data', 'names-pt.json'));
  const dicts = {
    ...lang.buildDicts(names, lang.buildStatMap(trade.pt.stats, trade.en.stats), lang.buildNameMap(trade.en.items, trade.pt.items, trade.en.static, trade.pt.static)),
    byId: lang.buildStatTexts(trade.pt.stats, trade.en.stats),
  };
  return (text) => lang.translateItemText(text, dicts);
}

// Minimal test runner in the style of the other scripts.
export function runner(title) {
  let errors = 0;
  let checked = 0;
  const bugs = [];
  return {
    test(name, fn) {
      checked++;
      try {
        fn();
      } catch (err) {
        errors++;
        console.log(`ERRO: ${name}\n  ${String(err?.message ?? err).split('\n').slice(0, 12).join('\n  ')}`);
      }
    },
    note: (msg) => console.log(msg),
    done() {
      if (errors) {
        console.log(`\n${title}: ${errors} de ${checked} testes falharam.`);
        process.exit(1);
      }
      console.log(`${title}: ${checked} testes OK`);
    },
  };
}

// Same lookups as PriceDataService.doLoad (that class needs Angular and the Electron bridge, so it cannot load here).
export async function makePriceData(en) {
  const { addStatEntry, lookupStat, matchLine, tradeKey } = await import('../renderer/src/web/price-check/trade/stat-match.ts');
  const statByKey = new Map();
  const textById = new Map();
  const localById = new Map();
  const optionStats = [];
  const locals = [];
  const baseTypes = new Set();
  const uniqueByBase = new Map();
  const staticByText = new Map();
  const staticById = new Map();
  for (const g of en.stats) {
    for (const e of g.entries) {
      const key = tradeKey(e.text);
      textById.set(e.id, e.text);
      if (!statByKey.has(key)) statByKey.set(key, new Map());
      addStatEntry(statByKey.get(key), g.id, { id: e.id, text: e.text }, localById);
      const local = / \(local\)$/i.exec(e.text);
      if (local) locals.push({ type: g.id, base: tradeKey(e.text.slice(0, local.index)), id: e.id });
      if (e.option?.options?.length && e.text.includes('#')) {
        const [pre, post] = e.text.split('#');
        optionStats.push({ id: e.id, type: g.id, pre: pre.toLowerCase(), post: (post ?? '').toLowerCase(), options: new Map(e.option.options.map((o) => [o.text.toLowerCase().trim(), o.id])) });
      }
    }
  }
  for (const l of locals) {
    const global = statByKey.get(l.base)?.get(l.type);
    if (global) localById.set(global.id, l.id);
  }
  for (const g of en.items) {
    for (const e of g.entries ?? []) {
      if (e.type) baseTypes.add(e.type.toLowerCase());
      if (!e.flags?.unique || !e.name || !e.type) continue;
      const list = uniqueByBase.get(e.type.toLowerCase()) ?? [];
      if (!list.includes(e.name)) list.push(e.name);
      uniqueByBase.set(e.type.toLowerCase(), list);
    }
  }
  for (const g of en.static) {
    for (const e of g.entries) {
      const entry = { id: e.id, text: e.text, image: e.image ? 'https://web.poecdn.com' + e.image : '', group: g.id };
      staticByText.set(e.text.toLowerCase(), entry);
      staticById.set(e.id, entry);
    }
  }
  const siteText = (id) => textById.get(id);
  return {
    statId: (key, types, ctx) => lookupStat(statByKey, siteText, key, types, ctx),
    matchStat: (text, types, ctx) => matchLine(statByKey, siteText, text, types, ctx),
    localOf: (id) => localById.get(id),
    optionStat(line, types) {
      const t = line.toLowerCase().replace(/\s*\((?:passive|notable)[^)]*\)\s*$/, '').trim();
      for (const o of optionStats) {
        if (!types.includes(o.type) || !t.startsWith(o.pre) || !t.endsWith(o.post)) continue;
        const mid = t.slice(o.pre.length, t.length - o.post.length).trim();
        const hit = o.options.get(mid) ?? o.options.get(t);
        if (hit !== undefined) return { id: o.id, type: o.type, option: hit };
      }
      return null;
    },
    hasType: (base) => baseTypes.has(base.toLowerCase()),
    uniquesOf: (base) => uniqueByBase.get(base.toLowerCase()) ?? [],
    currency: (textOrId) => staticByText.get(textOrId.toLowerCase()) ?? staticById.get(textOrId),
  };
}

// Data service with nothing loaded: every lookup misses.
export const EMPTY_DATA = { statId: () => null, matchStat: () => null, localOf: () => undefined, optionStat: () => null, hasType: () => false, uniquesOf: () => [], currency: () => undefined };

export const LISTINGS = ['securable', 'available', 'online', 'any'];
const GROUPS = new Set(['type_filters', 'equipment_filters', 'req_filters', 'misc_filters', 'map_filters', 'trade_filters']);

// Shape every query must have to be accepted by the site.
// `plan`: in the simple search only the twins of one stat (same mod on foci, staves and wands) may stay in a count group.
export function checkQuery(label, q, simple, plan) {
  const twinSets = new Set((plan?.stats ?? []).flatMap((s) => [s.twins?.length ? [s.tradeId, ...s.twins] : null, s.altTwins?.length ? [s.alt, ...s.altTwins] : null]).filter(Boolean).map((l) => [...l].sort().join()));
  const json = JSON.stringify(q);
  assert.deepEqual(JSON.parse(json), q, `${label}: valor que não vira JSON (undefined/NaN/função)`);
  assert.ok(!/null|NaN|Infinity/.test(json), `${label}: null ou NaN na busca`);
  assert.deepEqual(q.sort, { price: 'asc' });
  const { query } = q;
  assert.ok(LISTINGS.includes(query.status.option), label);
  for (const g of Object.keys(query.filters)) assert.ok(GROUPS.has(g), `${label}: grupo desconhecido ${g}`);
  assert.deepEqual(query.filters.trade_filters.filters.collapse, { option: 'true' });
  assert.equal(query.stats[0].type, 'and');
  const seen = [];
  for (const [i, group] of query.stats.entries()) {
    assert.ok(['and', 'count'].includes(group.type), `${label}: grupo ${group.type}`);
    if (group.type === 'count') {
      assert.ok(i > 0 && (!simple || twinSets.has(group.filters.map((f) => f.id).sort().join())), `${label}: grupo count na busca simples`);
      assert.deepEqual(group.value, { min: 1 });
      assert.ok(group.filters.length >= 2 && group.filters.length <= 4, `${label}: count com ${group.filters.length} ids`);
    }
    for (const f of group.filters) {
      assert.match(f.id, /^[a-z]+\.[\w|]+$/, `${label}: id ${f.id}`);
      assert.equal(typeof f.disabled, 'boolean');
      if (simple) assert.equal(f.disabled, false, `${label}: filtro desligado na busca simples`);
      for (const [k, v] of Object.entries(f.value)) {
        assert.ok(['min', 'max', 'option'].includes(k), `${label}: chave ${k}`);
        if (k !== 'option') assert.ok(Number.isFinite(v) && Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, `${label}: ${f.id}.${k} = ${v}`);
      }
      if (f.value.min !== undefined && f.value.max !== undefined) assert.ok(f.value.min <= f.value.max);
      if (group.type === 'and') seen.push(f.id);
    }
  }
  assert.deepEqual(seen.filter((id, i) => seen.indexOf(id) !== i), [], `${label}: id repetido no grupo and`);
  for (const [g, { filters }] of Object.entries(query.filters)) {
    for (const [k, v] of Object.entries(filters)) {
      assert.equal(typeof v, 'object', `${label}: ${g}.${k}`);
      for (const n of ['min', 'max']) if (v[n] !== undefined) assert.ok(Number.isFinite(v[n]), `${label}: ${g}.${k}.${n}`);
    }
  }
  assert.ok(json.length < 8000, `${label}: busca enorme (${json.length})`);
}
