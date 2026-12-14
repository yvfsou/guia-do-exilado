// Data taken from EE2's stats.ndjson (en):
// - fixed-stats.ts: game wordings without a number that the trade site lists with one ("inflict Bleeding" = "+100% chance to inflict Bleeding");
// - stat-wordings.ts: game wordings that differ from the site text ("slower", "an additional Abyss") and texts the site has on several ids,
//   with EE2's rule to pick one (item category, rarity, unique name) or search them all.
// Usage: node dataParser/import-ee2-fixed-stats.mjs "<EE2 stats.ndjson (en)>" ["<trade-data-en.json saved by the app>"]
import fs from 'node:fs';
import path from 'node:path';

const src = process.argv[2];
if (!src) throw new Error('Informe o stats.ndjson (en) do Exiled-Exchange-2');
const siteFile = process.argv[3] ?? path.join(process.env.APPDATA ?? '', 'guia-do-exilado', 'price-data', 'trade-data-en.json');
if (!fs.existsSync(siteFile)) throw new Error('Abra uma checagem de preço no app antes (precisa das listas do trade salvas) ou informe o arquivo');
const dir = path.resolve(import.meta.dirname, '..', 'renderer', 'src', 'web', 'price-check', 'trade');
const tradeKey = (t) => t.replace(/\+#/g, '#').replace(/\s+/g, ' ').trim().toLowerCase();
const escape = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const siteText = new Map();
for (const g of JSON.parse(fs.readFileSync(siteFile, 'utf8')).stats) for (const e of g.entries) siteText.set(e.id, tradeKey(e.text));

const hashOf = (s) => /stat_\d+/.exec(Object.values(s.trade?.ids ?? {}).flat()[0] ?? '')?.[0];
const map = new Map();
// Same trade text, two ids (e.g. "#% increased Critical Hit Chance"): EE2 marks the weapon/armour one as local_*.
const twins = new Map();
// Game wording (trade key form) -> the EE2 stats it can be.
const wordings = new Map();
const addWording = (key, opt) => {
  const list = wordings.get(key) ?? { opts: [] };
  if (!list.opts.some((o) => JSON.stringify(o) === JSON.stringify(opt))) list.opts.push(opt);
  wordings.set(key, list);
};
// Ids the site has; keystone options are "stat_x|N" there, found by their text.
const optionIds = new Map();
for (const [id, text] of siteText) if (id.includes('|')) optionIds.set(id.slice(0, id.indexOf('|')) + '=' + text, id);
const onSite = (ids, key) =>
  Object.fromEntries(
    Object.entries(ids ?? {})
      .map(([t, l]) => [t, l.map((id) => (siteText.has(id) ? id : optionIds.get(id + '=' + key))).filter(Boolean)])
      .filter(([, l]) => l.length),
  );

for (const line of fs.readFileSync(src, 'utf8').split('\n').filter(Boolean)) {
  const s = JSON.parse(line);
  if (s.resolve) {
    const local = s.resolve.strat === 'trivial-merge' ? s.stats.find((x) => x.id?.startsWith('local_')) : undefined;
    const global = s.stats.find((x) => x !== local && x.ref === local?.ref);
    if (local && global && hashOf(local) && hashOf(global)) {
      twins.set(hashOf(global), hashOf(local));
      continue;
    }
    // "(Local)" pairs on the site are already searched together by the app (localOf/preferLocal): the group stays out.
    const groupIds = s.stats.flatMap((st) => Object.values(st.trade?.ids ?? {}).flat());
    if (groupIds.some((id) => / \(local\)$/.test(siteText.get(id) ?? ''))) continue;
    // Every wording of a group goes in (with or without a number), so the rule picks the id even when the text is the site's.
    s.stats.forEach((st, i) => {
      const test = s.resolve.test?.[i] ?? null;
      for (const m of st.matchers ?? []) {
        if (m.advanced || m.string.includes('\n')) continue;
        const key = tradeKey(m.string);
        const ids = onSite(st.trade?.ids, key);
        if (!Object.keys(ids).length) continue;
        const value = !m.string.includes('#') && m.value !== undefined ? { value: m.value } : {};
        addWording(key, { ids, ...(m.negate ? { negate: 1 } : {}), ...value, ...(test !== null ? { test } : {}) });
        wordings.get(key).strat = s.resolve.strat;
      }
    });
    continue;
  }
  const template = s.matchers?.find((m) => m.value === undefined && m.string.includes('#') && !m.negate)?.string ?? (s.ref?.includes('#') ? s.ref : null);
  if (template && !template.includes('\n')) {
    // "Legacy of Gold" for "Legacy of #" is an option of the same text, already handled by the option lists.
    const sameText = new RegExp('^' + escape(template).replace(/\\\+#|#/g, '.+') + '$', 'i');
    for (const m of s.matchers ?? []) {
      if (m.value === undefined || m.string.includes('#') || m.string.includes('\n') || Math.abs(m.value) > 1000 || sameText.test(m.string)) continue;
      const k = m.string.toLowerCase();
      if (!map.has(k)) map.set(k, [tradeKey(template), m.value]);
    }
  }
  // A game wording the site writes differently: only those whose text is not already the site's own text for the same id.
  const ids = onSite(s.trade?.ids, '');
  if (!Object.keys(ids).length) continue;
  const texts = new Set(Object.values(ids).flat().map((id) => siteText.get(id)));
  for (const m of s.matchers ?? []) {
    if (m.advanced || m.value !== undefined || m.string.includes('\n')) continue;
    const key = tradeKey(m.string);
    if (!texts.has(key)) addWording(key, { ids, ...(m.negate ? { negate: 1 } : {}) });
  }
}
const rows = [...map].sort(([a], [b]) => a.localeCompare(b)).map(([k, [key, v]]) => `  [${JSON.stringify(k)}, [${JSON.stringify(key)}, ${v}]],`);
fs.writeFileSync(
  path.join(dir, 'fixed-stats.ts'),
  `// Generated by dataParser/import-ee2-fixed-stats.mjs: game text (lower case) -> [trade key, value].\nexport const FIXED_STATS = new Map<string, [string, number]>([\n${rows.join('\n')}\n]);\n` +
    `\n// Same trade text on two ids, no "(Local)" on the site: global stat hash -> local one (weapons and armour).\nexport const LOCAL_TWINS = new Map<string, string>([\n${[...twins].sort().map(([g, l]) => `  [${JSON.stringify(g)}, ${JSON.stringify(l)}],`).join('\n')}\n]);\n`,
);
const wrows = [...wordings].sort(([a], [b]) => a.localeCompare(b)).map(([k, w]) => `  [${JSON.stringify(k)}, ${JSON.stringify(w)}],`);
fs.writeFileSync(
  path.join(dir, 'stat-wordings.ts'),
  `// Generated by dataParser/import-ee2-fixed-stats.mjs: game wording (trade key form) -> the trade ids it can be.\n` +
    `// test: EE2 item category (or rarity/unique name for "with-ref") that picks the option; negate: the game value is the site's turned around.\n` +
    `export interface StatWordingOption {\n  ids: Record<string, string[]>;\n  negate?: 1;\n  // Wording without a number that the site lists with one (\"Dazes on Hit\" = 100% chance).\n  value?: number;\n  test?: string | Record<string, string>;\n}\n` +
    `export interface StatWording {\n  strat?: 'select' | 'filter' | 'only-type' | 'with-ref' | 'trivial-merge';\n  opts: StatWordingOption[];\n}\n\n` +
    `export const STAT_WORDINGS = new Map<string, StatWording>([\n${wrows.join('\n')}\n]);\n`,
);
console.log(`${rows.length} textos fixos, ${twins.size} pares local/global e ${wrows.length} formas do jogo em ${path.relative(process.cwd(), dir)}`);
