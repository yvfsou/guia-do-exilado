export type Listing = 'securable' | 'available' | 'online' | 'any';

type StatKind = 'stat' | 'prop' | 'map';

export interface StatFilter {
  key: string;
  kind: StatKind;
  tradeId: string;
  propKey?: string;
  tag:
    | 'pseudo'
    | 'explicit'
    | 'implicit'
    | 'fractured'
    | 'crafted'
    | 'enchant'
    | 'rune'
    | 'desecrated'
    | 'sanctum'
    | 'skill'
    | 'property';
  text: string;
  value: number | null;
  tier?: number;
  /** 0..1: how high the roll is within the tier range. */
  roll?: number;
  enabled: boolean;
  min: number | null;
  max: number | null;
  orig?: number;
  option?: number | string;
  editor?: string;
  // Summed into a pseudo or useless for the price; shows under "Hidden".
  hidden?: boolean;
  origin?: 'fractured' | 'crafted' | 'desecrated' | 'corrupted';
  // With `anyOrigin` the search accepts both ("count" group, minimum 1).
  alt?: string;
  anyOrigin?: boolean;
  // The item text is the same for local and global mods, so the search accepts either ("count" group, minimum 1).
  localId?: string;
  altLocal?: string;
  // Same text on other ids the site keeps apart ("more Spell Damage" of foci, staves and wands): searched together.
  twins?: string[];
  altTwins?: string[];
  // Weapon or armour: the simplified search keeps the local version.
  preferLocal?: boolean;
  ranged?: boolean;
  // Tier range, to redo the minimum when switching exact/broad.
  lo?: number;
  hi?: number;
  // No number: it only exists or not.
  variant?: boolean;
}

export interface NumFilter {
  enabled: boolean;
  min: number | null;
  max: number | null;
}

// 'any': no rarity filter at all (the player's choice).
export type RarityOption = 'any' | 'normal' | 'magic' | 'rare' | 'nonunique' | 'unique';
export const RARITY_OPTIONS: RarityOption[] = ['nonunique', 'normal', 'magic', 'rare', 'unique', 'any'];

// Site "indexed" filter.
export type ListedOption = '' | '1day' | '3days' | '1week' | '2weeks' | '1month' | '2months';

export const LISTED_OPTIONS: ListedOption[] = [
  '',
  '1day',
  '3days',
  '1week',
  '2weeks',
  '1month',
  '2months',
];
export const CURRENCY_OPTIONS = ['', 'exalted', 'chaos', 'divine', 'exalted_divine'];

export interface ItemFilterState {
  byBase: boolean;
  rarity: { enabled: boolean; value: RarityOption };
  ilvl: NumFilter;
  quality: NumFilter;
  gemLevel: NumFilter;
  tier: NumFilter;
  sockets: NumFilter;
  gemSockets: NumFilter;
  // Unidentified rare/magic (1.0): the tier shown on the item.
  unidTier: NumFilter;
  // Only the maximum counts.
  reqLevel: NumFilter;
  corrupted: 'any' | 'yes' | 'no';
  twiceCorrupted: 'any' | 'yes';
  mirrored: 'any' | 'yes' | 'no';
  sanctified: 'any' | 'yes' | 'no';
  foil: 'any' | 'yes';
  noFractured: boolean;
  listed: ListedOption;
  currency: string;
}

// "base" = base price: ilvl, implicits and high tier mods.
export type PricePreset = 'pseudo' | 'base';

type PriceMode = 'bulk' | 'search' | 'unsupported';

export interface PricePlan {
  mode: PriceMode;
  title: string;
  subtitle: string;
  subtitleLevel?: number;
  rarity: string;
  category: string | null;
  categoryLabel: string;
  isWaystone: boolean;
  canToggleBase: boolean;
  fixedLabel: string;
  unique: { name: string; type: string } | null;
  foilItem?: boolean;
  gem: string | null;
  baseType: string | null;
  bulk: { id: string; text: string; image: string; group: string; stack: number } | null;
  filters: ItemFilterState;
  stats: StatFilter[];
  // `augCategory` is the equipment type for the rune editor.
  sockets: { total: number; empty: number };
  augCategory: string | null;
  candidates: string[];
  // null = the item's own.
  simQuality: number | null;
  itemQuality: number;
  unmatched: string[];
  // Exact/broad search does not touch the minimums.
  fixedRange?: boolean;
  // Twice corrupted: the price comes from the item type, mods stay out by default.
  statsIgnored?: boolean;
  preset: PricePreset;
  canBase: boolean;
  // i18n key; `reasonArg` replaces {cls}.
  reason?: string;
  reasonArg?: string;
}
