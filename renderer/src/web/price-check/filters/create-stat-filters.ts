import type { StatFilter } from './interfaces';
import { bounds, lineText, typesFor, value, withRange } from './util';
import { CLASS_TO_CATEGORY, canonicalClass } from './item-classes';
import type { ItemMod, ParsedItem } from '../../../parser/item-parser';
import type { PriceDataService } from '../trade/price-data.service';
import type { StatContext } from '../trade/stat-match';

// Like EE2 (sumStatsByModType): explicit, fractured, crafted, desecrated and sanctum mods of the same stat are summed.
const EXPLICIT_GROUP = new Set(['explicit', 'fractured', 'crafted', 'desecrated', 'sanctum']);
const statGroup = (type: string): string => (EXPLICIT_GROUP.has(type) ? 'explicit' : type);
const round2 = (n: number): number => Math.round(n * 100) / 100;

interface Summed {
  template: string;
  values: number[];
  lo: number;
  hi: number;
  tiers: number[];
  rolls: number[];
}

export function createStatFilters(item: ParsedItem, data: PriceDataService, range: number, isWaystone: boolean): { stats: StatFilter[]; unmatched: string[] } {
  const isUnique = item.rarity === 'Unique';
  // No mod comes checked: only pseudo mods (resistances, life) and important properties.
  const stats: StatFilter[] = [];
  const unmatched: string[] = [];
  const summed = new Map<StatFilter, Summed>();
  // Weapons and armour pieces carry the "(Local)" version of attack speed, accuracy and defences (quivers do not).
  const category = CLASS_TO_CATEGORY[canonicalClass(item.itemClass)] ?? '';
  const preferLocal = (category.startsWith('weapon.') || category.startsWith('armour.')) && category !== 'armour.quiver';
  const ctx = { itemClass: item.itemClass, rarity: item.rarity, name: item.name };
  for (const mod of item.unidentified ? [] : item.mods) {
    for (const parts of mod.lines) {
      const text = lineText(parts);
      // Tablet: "8 uses remaining" becomes the pseudo "# uses remaining (Tablets)"; the "Empowers the Map Boss" line does not set the price.
      if (item.itemClass === 'Tablets') {
        const uses = /^(\d+) uses? remaining$/i.exec(text);
        if (uses) {
          const n = Number(uses[1]);
          const id = 'pseudo.pseudo_number_of_uses_remaining';
          if (data.statId('# uses remaining (tablets)', ['pseudo'])) stats.push({ key: id, kind: 'stat', tradeId: id, tag: 'pseudo', text: `${n} uses remaining (Tablets)`, value: n, enabled: true, min: n, max: null });
          continue;
        }
        // The implicit ("Adds a Mirror of Delirium to a Map") comes with the base, already searched by type.
        if (mod.kind === 'implicit' || /^Empowers the Map Boss/i.test(text)) continue;
      }
      // Like EE2: a "Grants Skill" line is a skill mod on the trade site.
      const types = /^Grants Skill: /.test(text) ? ['skill'] : typesFor(mod, item.itemClass);
      const opt = data.optionStat(text, types);
      if (opt) {
        stats.push({ key: 'opt:' + text, kind: 'stat', tradeId: opt.id, tag: opt.type as StatFilter['tag'], text, value: null, option: opt.option, enabled: opt.type === 'enchant', min: null, max: null });
        continue;
      }
      const match = data.matchStat(text, types, ctx);
      if (!match) {
        unmatched.push(text);
        continue;
      }
      const { hit, key, values } = match;
      // Repeated line without a number (e.g. two "Legacy of Silver" on Mageblood): a single filter.
      if (values.length === 0 && stats.some((x) => x.tradeId === hit.id)) continue;
      const v = value(values);
      // Like EE2: tablets and charm slots are searched at the exact value (2 slots must not bring 1-slot belts).
      const pct = item.itemClass === 'Tablets' || /charm slot/i.test(key) ? 0 : range;
      const raw = bounds(parts);
      // "reduced"/"less" lines are searched as negative "increased"/"more": the tier range turns around too.
      const b = raw && hit.negate ? { lo: -raw.hi, hi: -raw.lo } : raw;
      const same = values.length ? stats.find((x) => x.kind === 'stat' && x.key === key && statGroup(x.tag) === statGroup(hit.type) && summed.get(x)?.values.length === values.length) : undefined;
      if (same) {
        mergeStat(same, summed.get(same)!, hit.id, values, b ?? { lo: v!, hi: v! }, mod, data, pct, ctx);
        continue;
      }
      const r = v === null ? { min: null as number | null, max: null as number | null } : withRange(v, pct, b);
      // Special origin or corruption enhancement: tag plus, if there is one, the normal id of the same mod.
      const origin: StatFilter['origin'] =
        hit.type === 'fractured' ? 'fractured' : hit.type === 'crafted' ? 'crafted' : hit.type === 'desecrated' ? 'desecrated' : hit.type === 'enchant' && mod.origin === 'corrupted' ? 'corrupted' : undefined;
      const altHit = origin === 'fractured' || origin === 'crafted' || origin === 'desecrated' ? data.statId(key, ['explicit'], ctx) : null;
      const alt = altHit?.id;
      // On a waystone the mods (monster extra damage etc.) do not set the price: they stay hidden and unchecked.
      const filter: StatFilter = {
        key,
        kind: 'stat',
        tradeId: hit.id,
        tag: hit.type as StatFilter['tag'],
        text,
        value: v,
        tier: mod.tier,
        roll: mod.roll,
        enabled: false,
        min: r.min,
        max: r.max,
        hidden: isWaystone || undefined,
        origin,
        alt: alt && alt !== hit.id ? alt : undefined,
        localId: data.localOf(hit.id),
        twins: hit.twins,
        altTwins: alt && alt !== hit.id ? altHit?.twins : undefined,
        altLocal: alt && alt !== hit.id ? data.localOf(alt) : undefined,
        preferLocal: preferLocal || undefined,
        // Default: any (the special modifier OR the normal one); "this type only" is the player's choice.
        anyOrigin: !!(alt && alt !== hit.id),
        ranged: !!b && b.hi > b.lo,
        lo: b?.lo,
        hi: b?.hi,
        variant: isUnique && values.length === 0 && /^legacy of /i.test(text) ? true : undefined,
      };
      stats.push(filter);
      if (values.length) summed.set(filter, { template: hit.text, values: [...values], lo: b?.lo ?? v!, hi: b?.hi ?? v!, tiers: mod.tier != null ? [mod.tier] : [], rolls: mod.roll != null ? [mod.roll] : [] });
    }
  }
  return { stats, unmatched };
}

function mergeStat(s: StatFilter, sum: Summed, id: string, values: number[], b: { lo: number; hi: number }, mod: ItemMod, data: PriceDataService, range: number, ctx: StatContext): void {
  sum.values = sum.values.map((x, i) => round2(x + values[i]));
  sum.lo = round2(sum.lo + b.lo);
  sum.hi = round2(sum.hi + b.hi);
  if (mod.tier != null) sum.tiers.push(mod.tier);
  if (mod.roll != null) sum.rolls.push(mod.roll);
  const v = value(sum.values)!;
  let i = 0;
  s.text = sum.template.replace(/(\+?)#/g, (_, plus: string) => {
    const n = sum.values[i++];
    return n === undefined ? '#' : (n >= 0 ? plus : '') + n;
  });
  s.value = v;
  Object.assign(s, withRange(v, range));
  s.lo = sum.lo;
  s.hi = sum.hi;
  s.ranged = sum.hi > sum.lo;
  s.tier = sum.tiers.length ? Math.min(...sum.tiers) : undefined;
  s.roll = sum.rolls.length ? sum.rolls.reduce((a, r) => a + r, 0) / sum.rolls.length : undefined;
  if (s.tradeId === id) return;
  // Mixed origins: EE2 searches the total as the normal explicit mod.
  const hit = data.statId(s.key, ['explicit'], ctx);
  if (!hit) return;
  Object.assign(s, { tradeId: hit.id, tag: 'explicit', origin: undefined, alt: undefined, altLocal: undefined, altTwins: undefined, twins: hit.twins, anyOrigin: false, localId: data.localOf(hit.id) });
}
