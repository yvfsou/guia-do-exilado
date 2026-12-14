import type { PricePlan, PricePreset, StatFilter } from './interfaces';
import { AUG_CLASSES, baseRuneSockets, ilvlCap } from './item-classes';
import { pseudoFilters } from './pseudo/pseudo-mods';
import { emptyModifierFilter } from './pseudo/empty-modifiers';
import { applyQuality, propertyFilters } from './pseudo/item-property';
import { mapFilters } from './pseudo/map-property';
import type { ParsedItem } from '../../../parser/item-parser';

export function applyPreset(item: ParsedItem, plan: PricePlan, stats: StatFilter[], unmatched: string[], range: number, preset: PricePreset): PricePlan {
  const rarity = item.rarity;
  const isUnique = rarity === 'Unique';
  const isWaystone = plan.isWaystone;
  const socketCount = plan.sockets.total;
  // Base with craft value: high ilvl, fractured or exceptional quality, not finished or corrupted.
  const fractured = item.mods.some((m) => m.origin === 'fractured');
  const crafted = item.mods.some((m) => m.origin === 'crafted');
  const craftingValue = (item.itemLevel ?? 0) >= ilvlCap(item.itemClass) - 15 || fractured || (item.quality ?? 0) > 20 || (item.itemClass === 'Jewels' && rarity === 'Magic') || socketCount > baseRuneSockets(item.itemClass);
  const finished = crafted || (item.quality ?? 0) === 20;
  plan.canBase = !!plan.category && !isUnique && !isWaystone && !item.unidentified && !item.corrupted && (rarity === 'Rare' || rarity === 'Magic') && craftingValue && !finished && !/Charm|Relic|Tablet|Flask|Coin/.test(item.itemClass);
  const baseMode = preset === 'base' && plan.canBase;
  plan.preset = baseMode ? 'base' : 'pseudo';
  // Uniques do not use pseudo mods (the price depends on each mod); waystones only use the properties; the base sums nothing.
  const pseudo = isWaystone || isUnique || baseMode || item.itemClass === 'Tablets' ? [] : pseudoFilters(stats, range);
  const props = isWaystone ? mapFilters(item, range) : baseMode ? [] : propertyFilters(item, range);
  plan.stats = [...pseudo, ...props, ...stats];
  const empty = emptyModifierFilter(item, stats, isWaystone, baseMode);
  if (empty) plan.stats.push(empty);
  if (baseMode) {
    const f = plan.filters;
    const explicitCount = stats.filter((x) => x.tag === 'explicit').length;
    f.byBase = true;
    f.reqLevel = { enabled: false, min: null, max: null };
    f.ilvl = { enabled: !!item.itemLevel, min: item.itemLevel ? Math.min(item.itemLevel, ilvlCap(item.itemClass)) : null, max: null };
    // Like EE2's exact preset: a magic item also compares with rares (the magic-only choice stays, off), except magic jewels.
    f.rarity = { enabled: rarity !== 'Magic' || item.itemClass === 'Jewels', value: rarity === 'Magic' ? 'magic' : 'nonunique' };
    f.noFractured = !fractured;
    for (const x of stats) {
      if (x.tag === 'explicit') {
        // Rare with 5+ mods: the base price does not depend on them; otherwise only tier 1 and 2.
        const skip = rarity === 'Rare' && explicitCount >= 5;
        if (skip) x.hidden = true;
        x.enabled = !skip && !fractured && (x.tier ?? 9) <= 2;
      } else x.enabled = x.tag !== 'rune' && (x.tag !== 'implicit' || !fractured);
    }
  }
  // Charms, relics, tablets and coins: all mods count (EE2 exact preset).
  if (!isUnique && /^(Charms|Relics|Tablets|Coins?)$/.test(item.itemClass)) for (const x of stats) if (!x.hidden) x.enabled = true;
  // Quality: charm from 10 up, flask above 20, exceptional equipment above 20 (not rares).
  const q = item.quality ?? 0;
  if (item.itemClass === 'Charms') plan.filters.quality.enabled = q >= 10;
  else if (/Flasks$/.test(item.itemClass)) plan.filters.quality.enabled = q > 20;
  else if (AUG_CLASSES.has(item.itemClass) && q > 20 && rarity !== 'Rare') plan.filters.quality.enabled = true;
  // Uniques: check variable-value mods and variants; fixed ones, runes and the granted skill do not change the price.
  if (isUnique) {
    const visible = plan.stats.filter((s) => !s.hidden && s.kind === 'stat' && s.tag !== 'rune' && s.tag !== 'skill');
    for (const s of visible) s.enabled = !!s.ranged || !!s.variant;
    if (!visible.some((s) => s.enabled) && visible.length && visible.length <= 3) for (const s of visible) s.enabled = true;
  }
  // Corruption enhancement is part of the price.
  for (const s of plan.stats) if (s.origin === 'corrupted' && !isWaystone && !s.hidden) s.enabled = true;
  // Twice corrupted: the price comes from the item type; no modifier enters by default (can be checked by hand).
  if (item.twiceCorrupted) {
    plan.statsIgnored = true;
    for (const s of plan.stats) if (s.kind === 'stat') s.enabled = false;
  }
  plan.unmatched = unmatched;
  plan.fixedRange = item.itemClass === 'Tablets';
  // Defense and physical damage compared at quality 20: a 0% item is searched as if 20%.
  if (!baseMode && AUG_CLASSES.has(item.itemClass) && q < 20 && plan.stats.some((x) => x.kind === 'prop' && x.propKey && ['ar', 'ev', 'es', 'pdps'].includes(x.propKey))) {
    return applyQuality(plan, item, 20, range);
  }
  return plan;
}
