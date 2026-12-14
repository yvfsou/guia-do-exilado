// Runs every item saved by the debug log (one block per "===== <date>") through the price check: parseItem -> buildPlan -> trade query.
// Reports per item what the price check would do and flags anything suspicious. Needs the trade lists the app saved.
// Usage: node --no-warnings scripts/test-debug-items.mjs [path]   (default: %APPDATA%\guia-do-exilado\debug-itens.log)
import fs from 'node:fs';
import path from 'node:path';
import { LISTINGS, checkQuery, loadTradeData, makePriceData, ptTranslator } from './item-fixtures.mjs';

const file = process.argv[2] ?? path.join(process.env.APPDATA ?? '', 'guia-do-exilado', 'debug-itens.log');
if (!fs.existsSync(file)) {
  console.log(`Sem o log de itens (${file}): nada a testar.`);
  process.exit(0);
}
const trade = loadTradeData();
if (!trade) {
  console.log('Sem as listas do trade salvas pelo app (price-data): abra uma checagem de preço e rode de novo.');
  process.exit(0);
}

const { parseItem } = await import('../renderer/src/parser/item-parser.ts');
const { isPtItemText } = await import('../renderer/src/parser/item-lang.ts');
const { buildPlan } = await import('../renderer/src/web/price-check/filters/create-plan.ts');
const { CLASS_TO_CATEGORY, canonicalClass } = await import('../renderer/src/web/price-check/filters/item-classes.ts');
const { buildSearchQuery } = await import('../renderer/src/web/price-check/trade/pathofexile-trade.ts');
const { buildExchangeQuery } = await import('../renderer/src/web/price-check/trade/pathofexile-bulk.ts');

const data = await makePriceData(trade.en);
const translate = await ptTranslator(trade);
const texts = fs
  .readFileSync(file, 'utf8')
  .replace(/\r/g, '')
  .split(/^=====.*$/m)
  .map((b) => b.trim())
  .filter(Boolean);

// Classes the game sells on the exchange or that have no trade category of their own (searched by type).
const BY_TYPE_OK = /^(Coin|Uncut .*Gems|Stackable Currency|Omen|Socketable|.*Fragments?)$/;

function check(text) {
  const problems = [];
  const pt = isPtItemText(text);
  if (pt && !translate) return { problems: ['item em português sem a lista do trade em português'] };
  const item = parseItem(pt ? translate(text) : text);
  if (!item) return { problems: ['parseItem devolveu null'] };
  const row = { cls: item.itemClass, rarity: item.rarity, name: [item.name, item.base].filter(Boolean).join(' / ') };
  if (/cannot use|não pode usar/i.test(item.name + item.base)) problems.push(`nome lido errado: "${item.name}"`);
  if (!item.base && /^(Rare|Magic|Unique|Normal)$/.test(item.rarity)) problems.push('sem base');
  let plan;
  try {
    plan = buildPlan(item, data, 10);
  } catch (err) {
    return { ...row, problems: [...problems, 'buildPlan: ' + (err?.message ?? err)] };
  }
  row.mode = plan.mode;
  row.unmatched = plan.unmatched;
  if (plan.mode === 'unsupported') problems.push(`sem busca (${plan.reason} ${plan.reasonArg ?? ''})`);
  if (plan.unmatched.length) problems.push(`mods sem id no trade: ${plan.unmatched.join(' | ')}`);
  if (plan.mode === 'bulk') {
    const q = buildExchangeQuery(plan.bulk.id, ['divine', 'exalted'], 'online');
    row.query = `câmbio "${plan.bulk.id}"`;
    if (!plan.bulk.id || !q.query.want?.[0]) problems.push('câmbio sem id');
    return { ...row, problems };
  }
  if (plan.mode !== 'search') return { ...row, problems };
  const expected = CLASS_TO_CATEGORY[canonicalClass(item.itemClass)];
  const isGem = !!plan.gem;
  if (!expected && !isGem && !plan.unique && !BY_TYPE_OK.test(item.itemClass)) problems.push(`classe sem categoria no trade: ${item.itemClass}`);
  if (expected && plan.category && plan.category !== expected) problems.push(`categoria ${plan.category}, esperada ${expected}`);
  if (!plan.unique && !isGem && expected && !plan.canToggleBase && item.rarity !== 'Normal' && !plan.isWaystone && !item.unidentified)
    problems.push('sem a troca base/categoria');
  try {
    for (const preset of ['pseudo', 'base']) {
      const p = preset === 'pseudo' ? plan : buildPlan(item, data, 10, preset);
      if (p.mode !== 'search') continue;
      for (const l of LISTINGS) checkQuery(`${preset}/${l}`, buildSearchQuery(p, l), false);
      const all = { ...p, stats: p.stats.map((s) => ({ ...s, enabled: !s.hidden })) };
      checkQuery(`${preset} tudo ligado`, buildSearchQuery(all, 'securable'), false);
      checkQuery(`${preset} simples`, buildSearchQuery(all, 'securable', 'divine', true), true, all);
      if (p.canToggleBase) {
        const other = { ...p, filters: { ...p.filters, byBase: !p.filters.byBase } };
        checkQuery(`${preset} base/categoria`, buildSearchQuery(other, 'online'), false);
      }
    }
  } catch (err) {
    problems.push('busca inválida: ' + String(err?.message ?? err).split('\n')[0]);
  }
  const q = buildSearchQuery(plan, 'online').query;
  const what = q.name ? `${q.name} / ${q.type}` : q.type ? `type "${q.type}"` : q.filters.type_filters?.filters?.category?.option ?? '';
  if (!what) problems.push('busca sem tipo nem categoria');
  const stats = plan.stats.filter((s) => !s.hidden);
  row.query = `${what}; ${stats.filter((s) => s.enabled).length}/${stats.length} filtros ligados${plan.canToggleBase ? '; base<->categoria' : ''}`;
  return { ...row, problems };
}

let bad = 0;
const seen = new Map();
texts.forEach((text, i) => {
  const n = i + 1;
  const dup = seen.get(text);
  if (dup) {
    console.log(`#${n} = #${dup} (repetido)`);
    return;
  }
  seen.set(text, n);
  let r;
  try {
    r = check(text);
  } catch (err) {
    r = { problems: ['exceção: ' + (err?.stack ?? err).split('\n').slice(0, 3).join(' ')] };
  }
  if (r.problems.length) bad++;
  console.log(`#${n} ${r.problems.length ? 'FALHA' : 'ok   '} ${r.cls ?? '?'} | ${r.rarity ?? '?'} | ${r.name ?? '?'} | ${r.mode ?? '?'} | ${r.query ?? ''}`);
  for (const p of r.problems) console.log(`      - ${p}`);
});
console.log(`\n${texts.length} itens no log, ${seen.size} diferentes, ${bad} com problema.`);
process.exit(bad ? 1 : 0);
