import { FIXED_STATS, LOCAL_TWINS } from './fixed-stats';
import { STAT_WORDINGS, type StatWording, type StatWordingOption } from './stat-wordings';
import { isEe2Category } from '../filters/item-classes';

// Ways an item line can be written on the trade site: numbers as "#", fixed numbers kept, and the game's alternate wordings.
export interface StatCandidate {
  key: string;
  values: number[];
}

const NUMBER = /[+-]?\d+(?:\.\d+)?/g;
// Like EE2: up to 4 numbers try every mix of "#" and fixed ("per 10 Strength", "for 60 seconds").
const MAX_FIXED_NUMBERS = 4;

// The site only lists "increased"/"more"; the game writes "reduced"/"less" with the value turned positive.
const NEGATED: [RegExp, string][] = [
  [/\breduced\b/i, 'increased'],
  [/\bless\b/i, 'more'],
];

// Key of a trade site stat text ("+#% to Fire Resistance" -> "#% to fire resistance").
export const tradeKey = (t: string): string => t.replace(/\+#/g, '#').replace(/\s+/g, ' ').trim().toLowerCase();

export type StatIndex = Map<string, Map<string, { id: string; text: string }>>;

// The site has "Has # Charm Slot" in singular; the item has "Has 2 Charm Slots": if not found, tries with each word in singular.
export function findStat(index: StatIndex, key: string, types: string[]): { id: string; text: string; type: string } | null {
  const words = key.split(' ');
  const tries = [key];
  words.forEach((w, i) => {
    if (w.length > 3 && w.endsWith('s') && !w.includes('#')) tries.push([...words.slice(0, i), w.slice(0, -1), ...words.slice(i + 1)].join(' '));
  });
  for (const k of tries) {
    const m = index.get(k);
    if (!m) continue;
    for (const t of types) {
      const hit = m.get(t);
      if (hit) return { ...hit, type: t };
    }
  }
  return null;
}

function wordings(text: string): { text: string; negate: boolean }[] {
  const out = [{ text, negate: false }];
  for (const [from, to] of NEGATED) if (from.test(text)) out.push({ text: text.replace(from, to), negate: true });
  // "Bow Attacks fire an additional Arrow" is "Bow Attacks fire # additional Arrows" with 1.
  const one = /\ban additional (\w+)/i;
  if (one.test(text)) {
    out.push({ text: text.replace(one, '1 additional $1s'), negate: false });
    out.push({ text: text.replace(one, '1 additional $1'), negate: false });
  }
  return out;
}

function bits(n: number): number {
  let c = 0;
  for (let x = n; x; x >>= 1) c += x & 1;
  return c;
}

function placeholders(text: string, negate: boolean): StatCandidate[] {
  const nums = [...text.matchAll(NUMBER)].map((m) => m[0]);
  const sign = negate ? -1 : 1;
  const masks = nums.length && nums.length <= MAX_FIXED_NUMBERS ? 2 ** nums.length : 1;
  const order = [...Array(masks).keys()].sort((a, b) => bits(a) - bits(b));
  return order.map((fixed) => {
    const values: number[] = [];
    let i = -1;
    const key = text.replace(NUMBER, (n) => {
      i++;
      if (fixed & (1 << i)) return n.replace(/^\+/, '');
      values.push(sign * parseFloat(n));
      return '#';
    });
    return { key: tradeKey(key), values };
  });
}

// First every wording with all numbers as "#", then with fewer "#" (fixed numbers kept).
export function statCandidates(text: string): StatCandidate[] {
  const all = wordings(text).map((w) => placeholders(w.text, w.negate));
  const seen = new Set<string>();
  const out: StatCandidate[] = [];
  const longest = Math.max(...all.map((l) => l.length));
  for (let step = 0; step < longest; step++) {
    for (const list of all) {
      const c = list[step];
      if (c && !seen.has(c.key)) {
        seen.add(c.key);
        out.push(c);
      }
    }
  }
  // Like EE2: wordings without a number ("inflict Bleeding") that the site lists with one ("+100% chance to inflict Bleeding").
  const fixed = FIXED_STATS.get(text.replace(/\s+/g, ' ').trim().toLowerCase());
  if (fixed && !seen.has(fixed[0])) out.push({ key: fixed[0], values: [fixed[1]] });
  return out;
}

export interface TradeStatRef {
  id: string;
  text: string;
}

// The site lists some local stats with the same text as the global one ("#% increased Critical Hit Chance"), in either order:
// keeps the global one under the text and records its local twin.
export function addStatEntry(byType: Map<string, TradeStatRef>, type: string, entry: TradeStatRef, localById: Map<string, string>): void {
  const prev = byType.get(type);
  if (!prev) return void byType.set(type, entry);
  if (prev.id === entry.id) return;
  const hash = (id: string) => id.slice(id.indexOf('.') + 1);
  if (LOCAL_TWINS.get(hash(prev.id)) === hash(entry.id)) localById.set(prev.id, entry.id);
  else if (LOCAL_TWINS.get(hash(entry.id)) === hash(prev.id)) {
    byType.set(type, entry);
    localById.set(entry.id, prev.id);
  }
}

// The item the line comes from: EE2 picks between ids that share a text by its category, rarity or unique name.
export interface StatContext {
  itemClass: string;
  rarity: string;
  name: string;
}

export interface StatHit {
  id: string;
  text: string;
  type: string;
  // Other ids searched together (EE2 "trivial-merge": the same mod on different item kinds).
  twins?: string[];
  negate?: boolean;
  // Number the site wants for a game wording without one.
  value?: number;
}

type Pick = (o: StatWordingOption) => boolean;

function pickOption(w: StatWording, opts: StatWordingOption[], type: string, ctx: StatContext | undefined): StatWordingOption[] {
  if (opts.length === 1) return opts;
  if (!w.strat || w.strat === 'trivial-merge') return opts;
  const first = (...tests: Pick[]): StatWordingOption[] => {
    for (const t of tests) {
      const hit = opts.find(t);
      if (hit) return [hit];
    }
    return [];
  };
  const any: Pick = (o) => o.test === undefined;
  const cls = ctx?.itemClass ?? '';
  if (w.strat === 'with-ref') return first((o) => typeof o.test === 'string' && o.test === ctx?.name, any);
  if (w.strat === 'only-type') return first((o) => typeof o.test === 'object' && type in o.test && isEe2Category(cls, o.test[type]), any);
  if (w.strat === 'select') return first((o) => typeof o.test === 'string' && isEe2Category(cls, o.test), (o) => typeof o.test === 'string' && o.test === ctx?.rarity, any);
  return first((o) => typeof o.test === 'string' && isEe2Category(cls, o.test), any);
}

// Like EE2 (stats.ndjson matchers): the game's own wording and, when the site has the text on several ids, the one for this item.
export function findWording(key: string, types: string[], ctx: StatContext | undefined, siteText: (id: string) => string | undefined): StatHit | null {
  const w = STAT_WORDINGS.get(key);
  if (!w) return null;
  for (const type of types) {
    const opts = w.opts.filter((o) => o.ids[type]?.some((id) => siteText(id) !== undefined));
    const picked = opts.length ? pickOption(w, opts, type, ctx) : [];
    if (!picked.length) continue;
    const ids = [...new Set(picked.flatMap((o) => o.ids[type].filter((id) => siteText(id) !== undefined)))];
    const text = siteText(ids[0])!;
    const value = picked[0].value !== undefined && text.includes('#') ? picked[0].value : undefined;
    return { id: ids[0], text, type, twins: ids.length > 1 ? ids.slice(1) : undefined, negate: picked[0].negate === 1 || undefined, value };
  }
  return null;
}

export function lookupStat(index: StatIndex, siteText: (id: string) => string | undefined, key: string, types: string[], ctx?: StatContext): StatHit | null {
  return findWording(key, types, ctx, siteText) ?? findStat(index, key, types);
}

// The item line as the site knows it: plain form first, then fixed numbers and the game's other wordings.
export function matchLine(index: StatIndex, siteText: (id: string) => string | undefined, text: string, types: string[], ctx?: StatContext): { hit: StatHit; key: string; values: number[] } | null {
  for (const c of statCandidates(text)) {
    const hit = lookupStat(index, siteText, c.key, types, ctx);
    if (!hit) continue;
    const values = c.values.length || hit.value === undefined ? c.values : [hit.value];
    // A game wording is keyed by the site's text, as the pseudo mods and the summing of equal mods expect.
    const key = STAT_WORDINGS.has(c.key) ? tradeKey(hit.text) : c.key;
    return { hit, key, values: hit.negate ? values.map((v) => -v) : values };
  }
  return null;
}
