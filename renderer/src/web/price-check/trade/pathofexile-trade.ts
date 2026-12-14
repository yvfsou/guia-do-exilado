import type { Listing, NumFilter, PricePlan, RarityOption, StatFilter } from '../filters/interfaces';

const STATUS: Record<Listing, string> = { securable: 'securable', available: 'available', online: 'online', any: 'any' };

export function statIds(s: StatFilter): string[] {
  const ids = [s.tradeId, s.localId, ...(s.twins ?? [])];
  if (s.anyOrigin && s.alt) ids.push(s.alt, s.altLocal, ...(s.altTwins ?? []));
  return [...new Set(ids.filter((id): id is string => !!id))];
}

// Like EE2: with the rarity choice off, uniques still stay out of a normal, magic or rare item's search.
export function impliedRarity(plan: PricePlan): RarityOption {
  return !plan.gem && /^(Normal|Magic|Rare)$/.test(plan.rarity) ? 'nonunique' : 'any';
}

// `simple`: without "special OR normal" groups (each counts as 2 filters); used after "Query is too complex".

export function buildSearchQuery(plan: PricePlan, listing: Listing, currencyOption?: string, simple = false): unknown {
  // Unchecked filters stay in the search as disabled so the player can re-enable them on the site.
  const withDisabled = !simple;
  const filters: Record<string, { filters: Record<string, unknown> }> = {};
  const set = (group: string, key: string, value: unknown) => {
    (filters[group] ??= { filters: {} }).filters[key] = value;
  };
  const query: Record<string, unknown> = { status: { option: STATUS[listing] }, stats: [{ type: 'and', filters: [] as unknown[] }], filters };
  const f = plan.filters;
  if (plan.unique) {
    query['name'] = plan.unique.name;
    query['type'] = plan.unique.type;
  } else if (plan.gem) {
    query['type'] = plan.gem;
  } else if (f.byBase && plan.baseType) {
    query['type'] = plan.baseType;
  } else if (plan.category) {
    set('type_filters', 'category', { option: plan.category });
  }
  const range = (v: NumFilter, withMax = true): Record<string, number> => {
    const r: Record<string, number> = {};
    if (v.min) r['min'] = v.min;
    if (withMax && v.max) r['max'] = v.max;
    return r;
  };
  if (plan.unique) set('type_filters', 'rarity', { option: f.foil === 'yes' ? 'uniquefoil' : 'unique' });
  else if (f.rarity.enabled) {
    if (f.rarity.value !== 'any') set('type_filters', 'rarity', { option: f.rarity.value });
  }
  else if (impliedRarity(plan) === 'nonunique') set('type_filters', 'rarity', { option: 'nonunique' });
  const setRange = (group: string, key: string, v: NumFilter): void => {
    const r = range(v);
    if (v.enabled && Object.keys(r).length) set(group, key, r);
  };
  setRange('type_filters', 'ilvl', f.ilvl);
  setRange('type_filters', 'quality', f.quality);
  setRange('equipment_filters', 'rune_sockets', f.sockets);
  if (f.reqLevel.enabled && f.reqLevel.max) set('req_filters', 'lvl', { max: f.reqLevel.max });
  setRange('misc_filters', 'gem_level', f.gemLevel);
  setRange('misc_filters', 'gem_sockets', f.gemSockets);
  if (f.unidTier) setRange('misc_filters', 'unidentified_tier', f.unidTier);
  setRange('map_filters', 'map_tier', f.tier);
  // Like EE2: searching sanctified ones drops "not corrupted" (they would cancel out).
  if (f.corrupted === 'yes' || (f.corrupted === 'no' && f.sanctified !== 'yes')) set('misc_filters', 'corrupted', { option: f.corrupted === 'yes' ? 'true' : 'false' });
  // Like EE2: corrupted once or twice compares with its own kind (not when searching sanctified ones).
  if (f.corrupted === 'yes' && f.sanctified !== 'yes' && (f.twiceCorrupted === 'yes' || !plan.isWaystone)) set('misc_filters', 'twice_corrupted', { option: f.twiceCorrupted === 'yes' ? 'true' : 'false' });
  if (f.mirrored !== 'any') set('misc_filters', 'mirrored', { option: f.mirrored === 'yes' ? 'true' : 'false' });
  if (f.noFractured) set('misc_filters', 'fractured_item', { option: 'false' });
  if (f.sanctified === 'yes') set('misc_filters', 'sanctified', { option: 'true' });
  else if (f.sanctified === 'no' && f.corrupted !== 'yes') set('misc_filters', 'sanctified', { option: 'false' });
  const cur = f.currency || currencyOption;
  if (cur) set('trade_filters', 'price', { option: cur });
  if (f.listed) set('trade_filters', 'indexed', { option: f.listed });
  set('trade_filters', 'collapse', { option: 'true' });

  const list = (query['stats'] as { filters: unknown[] }[])[0].filters;
  for (const s of plan.stats) {
    if (!s.enabled) {
      if (withDisabled && s.kind === 'stat' && s.tradeId && !s.hidden) {
        const v: Record<string, number | string> = {};
        if (s.option !== undefined) v['option'] = s.option;
        if (s.min !== null) v['min'] = s.min;
        if (s.max !== null) v['max'] = s.max;
        list.push({ id: s.tradeId, value: v, disabled: true });
      }
      continue;
    }
    const value: Record<string, number | string> = {};
    if (s.option !== undefined) value['option'] = s.option;
    if (s.min !== null) value['min'] = s.min;
    if (s.max !== null) value['max'] = s.max;
    if (s.kind === 'stat' && !simple && statIds(s).length > 1) {
      // Fractured/crafted/desecrated OR normal, and local OR global: "count" group with at least one.
      (query['stats'] as unknown[]).push({ type: 'count', value: { min: 1 }, filters: statIds(s).map((id) => ({ id, value, disabled: false })) });
    } else if (s.kind === 'stat') {
      // Simplified search: one id only, the normal version (most listings have it), local on weapons and armour.
      const base = s.anyOrigin && s.alt ? s.alt : s.tradeId;
      const local = s.anyOrigin && s.alt ? s.altLocal : s.localId;
      const twins = (s.anyOrigin && s.alt ? s.altTwins : s.twins) ?? [];
      // Twins stay together even here: only one of them is this item's kind (focus, staff or wand).
      if (twins.length) (query['stats'] as unknown[]).push({ type: 'count', value: { min: 1 }, filters: [base, ...twins].map((id) => ({ id, value, disabled: false })) });
      else list.push({ id: s.preferLocal && local ? local : base, value, disabled: false });
    }
    else if (s.kind === 'prop') set('equipment_filters', s.propKey!, value);
    else set('map_filters', s.propKey!, value);
  }
  return { query, sort: { price: 'asc' } };
}
