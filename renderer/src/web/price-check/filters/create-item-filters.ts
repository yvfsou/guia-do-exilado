import type { PricePlan } from './interfaces';
import { CLASS_TO_CATEGORY, augCategoryOf, baseRuneSockets } from './item-classes';
import { nf } from './util';
import type { ParsedItem } from '../../../parser/item-parser';
import type { PriceDataService } from '../trade/price-data.service';

export function createBasePlan(item: ParsedItem): PricePlan {
  const rarity = item.rarity;
  const cls = item.itemClass.replace(/s$/, '');
  const socketCount = (item.sockets?.match(/S/g) ?? []).length;
  const base: PricePlan = {
    mode: 'search',
    title: item.name || item.base,
    // A normal item's name is already its base: no second line repeating it.
    subtitle: item.name && item.base && item.base !== item.name ? item.base : '',
    rarity,
    category: CLASS_TO_CATEGORY[item.itemClass] ?? null,
    categoryLabel: cls,
    isWaystone: false,
    canToggleBase: false,
    fixedLabel: '',
    unique: null,
    gem: null,
    baseType: item.base || null,
    bulk: null,
    filters: {
      byBase: false,
      rarity: { enabled: false, value: rarity === 'Normal' ? 'normal' : rarity === 'Magic' ? 'magic' : 'nonunique' },
      ilvl: nf(item.itemLevel),
      quality: nf(item.quality),
      gemLevel: nf(null),
      tier: nf(null),
      // On if the item has more sockets than normal for the class, or is corrupted (can no longer change).
      sockets: nf(socketCount || null, socketCount > baseRuneSockets(item.itemClass) || (item.corrupted && socketCount > 0)),
      gemSockets: nf(null),
      unidTier: nf(null),
      // Like EE2: only rare leveling items (level and item level up to 75) offer it, off by default.
      reqLevel: { enabled: false, min: null, max: rarity === 'Rare' && (item.levelReq ?? 99) <= 75 && (item.itemLevel ?? 99) <= 75 ? (item.levelReq ?? null) : null },
      corrupted: 'any',
      twiceCorrupted: 'any',
      mirrored: 'any',
      sanctified: 'any',
      foil: 'any',
      noFractured: false,
      listed: '',
      currency: '',
    },
    stats: [],
    sockets: { total: socketCount, empty: Math.max(0, socketCount - item.mods.filter((m) => m.kind === 'rune').length) },
    augCategory: augCategoryOf(item.itemClass),
    candidates: [],
    simQuality: null,
    itemQuality: item.quality ?? 0,
    unmatched: [],
    preset: 'pseudo',
    canBase: false,
  };
  return base;
}

// Mode "unsupported" when the site cannot search the item.
export function createItemPlan(item: ParsedItem, data: PriceDataService, base: PricePlan): PricePlan {
  const rarity = item.rarity;
  const prop = (label: string) => item.properties.find((p) => p.label === label)?.value;

  const isUnique = rarity === 'Unique';
  const isWaystone = base.category === 'map.waystone';
  // Current game text only has the tier in the base ("Waystone (Tier 16)"), like EE2 reads it from the base.
  const tier = Number(/(\d+)/.exec(prop('Waystone Tier') ?? '')?.[1]) || Number(/\(Tier (\d+)\)/.exec(item.base || item.name)?.[1]) || null;
  const plan: PricePlan = { ...base };
  if (item.unidentified) {
    plan.filters.byBase = true;
    // Like EE2: the unidentified tier counts from tier 5 up.
    if (item.unidTier) plan.filters.unidTier = { enabled: item.unidTier >= 5, min: item.unidTier, max: null };
    plan.reason = 'price.r.unidentified';
    if (rarity === 'Unique') plan.candidates = data.uniquesOf(item.base || item.name);
  } else if (isUnique) {
    plan.unique = { name: item.name, type: item.base };
    plan.category = null;
  } else if (rarity === 'Normal') {
    plan.filters.byBase = true;
  } else if (/^(Charms|Relics)$/.test(item.itemClass)) {
    // Like EE2: each charm base has its own implicit and relic bases differ in shape, so the base is the default.
    plan.filters.byBase = true;
  }
  if (isWaystone) {
    plan.isWaystone = true;
    plan.title = tier ? `Waystone (Tier ${tier})` : 'Waystone';
    plan.subtitle = '';
    plan.fixedLabel = `${plan.categoryLabel}`;
  }
  if (isWaystone && tier) {
    // Like EE2: this tier or higher.
    plan.filters.tier = { enabled: true, min: tier, max: null };
    plan.filters.byBase = false;
    plan.filters.mirrored = 'any';
    plan.filters.sanctified = 'any';
  }
  if (isUnique) {
    plan.foilItem = item.foil || undefined;
    plan.filters.mirrored = 'any';
    plan.filters.sanctified = 'any';
  }
  // Magic jewel: only magic ones enter the comparison.
  if (item.itemClass === 'Jewels' && rarity === 'Magic') plan.filters.rarity = { enabled: true, value: 'magic' };
  // Normal: exact rarity on (only normal accepts a Chance Orb).
  if (rarity === 'Normal' && !isWaystone) plan.filters.rarity.enabled = true;
  plan.canToggleBase = !!plan.baseType && !!plan.category && !isUnique && !isWaystone && !item.unidentified;
  if (isUnique) plan.fixedLabel = plan.baseType ?? '';
  if (!plan.canToggleBase && !plan.fixedLabel) plan.fixedLabel = plan.baseType ?? plan.categoryLabel;
  // One "Corrupted" choice; set to yes it searches the item's own kind (twice or once, like EE2).
  // Like EE2 (waystones aside): a clean item only compares with clean ones; mirrored and sanctified copies stay out of rare, magic and normal.
  plan.filters.corrupted = !isWaystone && !item.corrupted && !item.sanctified ? 'no' : 'any';
  plan.filters.twiceCorrupted = item.twiceCorrupted ? 'yes' : 'any';
  if (/^(Normal|Magic|Rare)$/.test(rarity) && !isWaystone) {
    plan.filters.mirrored = item.mirrored ? 'any' : 'no';
    plan.filters.sanctified = item.sanctified ? 'any' : 'no';
  }

  // No category of its own in the app, but the site sells this base: searches by type (covers any item in the game).
  const typeName = knownType(item, data);
  if (!plan.category && !plan.unique && !plan.filters.byBase && !plan.gem && typeName && data.hasType(typeName)) {
    plan.filters.byBase = true;
    plan.baseType = typeName;
    plan.fixedLabel = typeName;
  }
  if (!plan.category && !plan.unique && !plan.filters.byBase && !plan.gem) {
    return { ...plan, mode: 'unsupported', reason: 'price.r.unsupported', reasonArg: item.itemClass || '?' };
  }
  return plan;
}

// Magic name whose affix is not a mod name ("Prospero's Coin - Price of Power"): the longest run of words the site knows as a base.
function knownType(item: ParsedItem, data: PriceDataService): string {
  const typeName = item.base || item.name;
  if (item.rarity !== 'Magic' || !typeName || data.hasType(typeName)) return typeName;
  const words = item.name.split(' ');
  // Two words at least: a single word ("Coin", "Ring") could be any base.
  for (let len = words.length - 1; len >= 2; len--) {
    for (let i = 0; i + len <= words.length; i++) {
      const t = words.slice(i, i + len).join(' ');
      if (data.hasType(t)) return t;
    }
  }
  return typeName;
}
