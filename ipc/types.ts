import type {
  AppConfig,
  EnvInfo,
  FollowBuild,
  HudSnapshot,
  LayoutArea,
  LogEvent,
  PersistedState,
  PobBuildMeta,
  PobContext,
  PobSourceKind,
  WidgetCommand,
  WidgetKind,
  WidgetSnapshot,
} from './models';

type Unsub = () => void;

export interface UpdateStatus {
  state: 'idle' | 'checking' | 'available' | 'none' | 'downloading' | 'installing' | 'error';
  current: string;
  kind: 'installed' | 'portable' | 'dev';
  latest?: string;
  url?: string;
  notes?: string;
  progress?: number;
  error?: string;
  checkedAt?: number;
}

export interface ObsStatus {
  running: boolean;
  port: number;
  error: string;
}

export interface QuickRegexItem {
  id: string;
  name: string;
  variants: string[];
}

export interface QuickRegexPayload {
  items: QuickRegexItem[];
  last: string | null;
}

export interface HudCommand {
  type: 'prev' | 'next' | 'openRoute' | 'pause' | 'close';
}

// The main process never throws: it returns ok/error.
// `status` = HTTP status when the site answered (0 = nothing reached it: login, wait, network).
// code 'league' = the player is not in the seller's league; 'login' = not signed in to the trade site.
export type PriceReply<T> = { ok: true; data: T } | { ok: false; error: string; retry?: number; status?: number; code?: string };

export interface TradeAuthState {
  loggedIn: boolean;
  account: string;
}

export type PobReply<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; code?: string; details?: Record<string, unknown> | null };

export interface PobWorkerStatus {
  state: 'idle' | 'starting' | 'ready' | 'error';
  running: boolean;
  pid: number | null;
  pobPath: string;
  buildPath: string;
  lastError: string;
}

export interface PobCandidate {
  path: string;
  version: string;
  layout: string;
  source: string;
  identity_status: string;
  display: string;
}

export interface PobDiscoveryData {
  selected: PobCandidate | null;
  candidates: PobCandidate[];
  ambiguous: PobCandidate[];
}

export interface PobValidationData {
  valid: boolean;
  path?: string;
  version?: string;
  layout?: string;
  status?: string;
  code?: string;
  message?: string;
  details?: Record<string, unknown> | null;
}

export interface PobImportData {
  xml_path: string;
  bytes: number;
  source_kind: PobSourceKind;
  meta: PobBuildMeta;
  xml?: string;
}

export interface PobPresetOption {
  id: string;
  title?: string;
  name?: string;
}

export interface PobPresetsData {
  item_sets: { active_id?: string; active_name?: string; item_sets?: PobPresetOption[] };
  tree_sets: { active_id?: string | number; tree_sets?: PobPresetOption[] };
  loadouts: { active?: string; loadouts?: unknown[] };
  context?: PobContext;
}

export interface PobLoadBuildData {
  build: {
    build_name?: string;
    name?: string;
    class?: string;
    ascendancy?: string;
    level?: number;
    main_skill?: string;
    active_loadout?: string;
    active_item_set_id?: string;
    active_item_set_name?: string;
    normalized?: Record<string, unknown>;
    metrics?: Record<string, unknown>;
    [key: string]: unknown;
  };
  presets: PobPresetsData;
  context: PobContext;
  reloaded: boolean;
}

export interface CompareMetricRow {
  key: string;
  label: string;
  absolute_delta: number;
  percent_delta: number | null;
  cur?: number;
  cand?: number;
  direction?: string;
  // Resistance rows only: CAP_LOST, CAP_REACHED, BELOW_CAP_WORSENED, ...
  cap_state?: string | null;
}
export interface ComparePresentation {
  item_name: string;
  base_type: string;
  rarity: string;
  baseline_line: string;
  compared_against?: {
    name?: string;
    base_type?: string;
    slot?: string;
  };
  rows: CompareMetricRow[];
  // 0-100 score: 50 = same as the equipped item.
  score?: number;
  resists?: { key: string; cur: number; cand: number; cap: number | null }[];
  pob_lines?: { text: string; tone: 'positive' | 'negative' | 'neutral' }[];
  warnings?: {
    text?: string;
    detail?: string;
    severity?: string;
    code?: string;
    metric?: string;
    values?: { cur?: number; cand?: number; cap?: number };
  }[];
  verdict: string;
  verdict_label: string;
}

export interface CompareSlotEntry {
  pob_slot: string;
  product_slot: string;
  label: string;
  is_recommended: boolean;
  presentation: ComparePresentation;
}

export interface PobEvaluateData {
  presentation: ComparePresentation;
  recommended_slot: string;
  slots: CompareSlotEntry[];
  timings: Record<string, unknown>;
  build: {
    path: string;
    context: PobContext;
    item_set: string;
    tree_set: string;
    reloaded: boolean;
  };
}

export interface CompareOverlayState {
  status: 'loading' | 'ready' | 'no-build' | 'no-pob' | 'error';
  raw: string;
  data?: PobEvaluateData;
  error?: string;
  code?: string;
  details?: Record<string, unknown> | null;
  profileName?: string;
  context?: PobContext;
  pinned?: boolean;
  seq?: number;
  translate?: boolean;
}

export interface ExiladoPobApi {
  status(): Promise<PobWorkerStatus>;
  onStatus(cb: (s: PobWorkerStatus) => void): Unsub;
  discover(savedPath?: string): Promise<PobReply<PobDiscoveryData>>;
  validate(pobPath: string): Promise<PobReply<PobValidationData>>;
  pickFolder(): Promise<string | null>;
  pickXml(): Promise<string | null>;
  importCode(input: string, profileId: string): Promise<PobReply<PobImportData>>;
  loadBuild(opts: { pobPath?: string; buildPath: string; context?: PobContext; itemSet?: string; treeSet?: string; loadout?: string }): Promise<PobReply<PobLoadBuildData>>;
  listPresets(): Promise<PobReply<PobPresetsData>>;
  setPreset(opts: { context?: PobContext; itemSet?: string; treeSet?: string; loadout?: string }): Promise<PobReply<PobLoadBuildData>>;
  evaluate(opts: { itemRaw: string; buildPath?: string; pobPath?: string; context?: PobContext; itemSet?: string; treeSet?: string; loadout?: string; valueProfile?: string }): Promise<PobReply<PobEvaluateData>>;
  deleteXml(filePath: string): Promise<boolean>;
  // Missing id = active build. Codes: NO_BUILD, INVALID_XML, READ_FAILED.
  buildData(profileId?: string): Promise<PobReply<PobBuildData>>;
}

export interface PobGemData {
  name: string;
  support: boolean;
  enabled: boolean;
  level: number | null;
  quality: number;
  gemId: string;
}

export interface PobSkillGroup {
  label: string;
  enabled: boolean;
  slot: string;
  source: string;
  gems: PobGemData[];
}

export interface PobSkillSet {
  id: number;
  title: string;
  active: boolean;
  groups: PobSkillGroup[];
}

// ascendClassId = 1-based index in that class's ascendancies.
export interface PobTreeSpec {
  id: number;
  title: string;
  active: boolean;
  treeVersion: string;
  classId: number;
  ascendClassId: number;
  nodes: number[];
  // Points that only count with weapon set 1 or 2 (also listed in nodes).
  set1?: number[];
  set2?: number[];
}

export interface PobBuildData {
  profileId: string;
  name: string;
  meta: { className: string; ascendClassName: string; level: number; targetVersion: string };
  skillSets: PobSkillSet[];
  treeSpecs: PobTreeSpec[];
}

// `group` = key of Pob2Tree.groups (1-based, as in tree.json).
export interface Pob2TreeNode {
  id: number;
  group: number | null;
  orbit: number;
  orbitIndex: number;
  connections: { id: number; orbit: number }[];
  name: string;
  notable?: boolean;
  keystone?: boolean;
  jewel?: boolean;
  attribute?: boolean;
  onlyImage?: boolean;
  ascendancy?: string;
  ascendancyStart?: boolean;
  classesStart?: string[];
}

export interface Pob2Tree {
  version: string;
  // Newest first.
  versions: string[];
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
  constants: { orbitRadii: number[]; skillsPerOrbit: number[] };
  classes: { id: number; name: string; startNode: number | null; ascendancies: { id: string; name: string }[] }[];
  groups: Record<string, { x: number; y: number }>;
  nodes: Record<string, Pob2TreeNode>;
}

export interface AnointRecipe {
  id: number;
  name: string;
  stats: string[];
  recipe: string[];
}

export interface Pob2GemInfo {
  support: boolean;
  attribute: 'str' | 'dex' | 'int' | 'none';
  color: 'red' | 'green' | 'blue' | 'white';
  gemType: string;
  tags: string[];
  tier: number;
  maxLevel: number;
  family: string;
  gameId: string;
}

// Without PoB2 installed every call answers { ok: false, code: 'POB2_MISSING' }.
export interface ExiladoPob2Api {
  // Missing or unknown version = newest.
  tree(version?: string): Promise<PobReply<Pob2Tree>>;
  anoints(): Promise<PobReply<{ version: string; recipes: AnointRecipe[] }>>;
  gems(): Promise<PobReply<Record<string, Pob2GemInfo>>>;
}

export interface PobTraderItemSummary {
  name: string;
  title: string;
  base_name: string;
  rarity: string;
  type: string;
  raw: string;
}

export interface PobTraderSlotInfo {
  slot_name: string;
  label: string;
  node_id?: number | null;
  is_jewel: boolean;
  is_weapon: boolean;
  is_augmentable: boolean;
  is_amulet: boolean;
  category_query?: string | null;
  category_label?: string | null;
  supported: boolean;
  equipped?: PobTraderItemSummary | null;
}

export interface PobTraderPowerStat {
  stat: string;
  label: string;
  has_transform: boolean;
}

export interface PobTraderStatWeight {
  stat: string;
  label: string;
  weightMult: number;
}

export interface PobTraderMetaData {
  slots: PobTraderSlotInfo[];
  power_stats: PobTraderPowerStat[];
  default_weights: PobTraderStatWeight[];
  build_meta: {
    name: string;
    class_name: string;
    ascendancy: string;
    level: number;
    main_skill: string;
    str: number;
    dex: number;
    int: number;
  };
}

export interface PobTraderSlotMod {
  id: string;
  text: string;
  mod_type: string;
}

export interface PobTraderModWeight {
  id: string;
  text: string;
  mod_type: string;
  weight: number;
  mean_stat_diff: number;
  included_in_full: boolean;
  included_in_anon: boolean;
}

export interface PobTraderCompareLine {
  text: string;
  tone: 'positive' | 'negative' | 'neutral';
}

export interface PobTraderCardMod {
  text: string;
  crafted?: boolean;
  fractured?: boolean;
  desecrated?: boolean;
  // Trade listing tier: "P2" (prefix), "S1" (suffix); hybrid mods "P1 + S2".
  tier?: string;
}

export interface PobTraderItemCard {
  name: string;
  base_name: string;
  type: string;
  rarity: string;
  icon: string;
  ilvl?: number | null;
  sockets: number;
  properties: { label: string; value: string; highlight?: boolean }[];
  requirements: string;
  enchant_mods: PobTraderCardMod[];
  rune_mods: PobTraderCardMod[];
  implicit_mods: PobTraderCardMod[];
  explicit_mods: PobTraderCardMod[];
  corrupted: boolean;
  mirrored: boolean;
  sanctified: boolean;
}

export interface PobTraderResultItem {
  id: string;
  name: string;
  base_name: string;
  rarity: string;
  price_amount: number | null;
  price_currency: string | null;
  price_label: string;
  price_div: number | null;
  price_type: string;
  whisper: string;
  // Instant buyout listings only; short-lived, works once.
  hideout_token?: string;
  trader: string;
  indexed: string;
  trade_weight: number;
  stat_value: number;
  score_percent: number;
  dps_delta: number;
  dps_pct: number;
  ehp_delta: number;
  ehp_pct: number;
  stat_details: { label: string; stat: string; percent_change: number; weight_mult: number }[];
  compare_lines: PobTraderCompareLine[];
  card: PobTraderItemCard;
  item_raw: string;
  exact_search_url: string;
}

export interface PobTraderSearchResult {
  queryId: string;
  total: number;
  fetchedCount: number;
  league: string;
  fullTradeUrl: string;
  usedAnonymousFallback: boolean;
  sessionExpired: boolean;
  authenticated: boolean;
  isWeapon: boolean;
  minWeight: number;
  currentStatDiff: number;
  fullFilterCount: number;
  anonFilterCount: number;
  modWeights: PobTraderModWeight[];
  equippedLabel: string;
  evaluatedCount: number;
  filteredOutCount: number;
  items: PobTraderResultItem[];
  currencyRates: Record<string, number>;
}

export interface PobTraderProgress {
  stage: 'weights' | 'searching' | 'fetching' | 'evaluating';
  page?: number;
  pages?: number;
  fetched?: number;
  total?: number;
  count?: number;
}

export interface PobTraderModConstraint {
  id: string;
  text?: string;
  min?: number | null;
}

export interface PobTraderSearchOpts {
  buildPath?: string;
  pobPath?: string;
  context?: PobContext;
  itemSet?: string;
  treeSet?: string;
  loadout?: string;
  slotName: string;
  nodeId?: number | null;
  jewelType?: 'Base' | 'Radius';
  league: string;
  tradeType: 'securable' | 'available' | 'onlineleague' | 'online' | 'any';
  fetchPages?: number;
  adjustWeight?: boolean;
  statWeights?: PobTraderStatWeight[];
  includeCorrupted?: boolean;
  includeMirrored?: boolean;
  includeRunes?: boolean;
  augmentBehaviour?: 'Copy Current' | 'Keep' | 'Remove';
  anointBehaviour?: 'Copy Current' | 'Keep' | 'Remove';
  maxPrice?: number | null;
  maxPriceType?: string | null;
  maxLevel?: number | null;
  sockets?: number | null;
  minWeight?: number | null;
  requiredMods?: PobTraderModConstraint[];
  blockedMods?: PobTraderModConstraint[];
  baselineItemRaw?: string;
}

export interface PobTraderDetectSlotData {
  matched: boolean;
  reason?: string;
  slot_name?: string;
  slot_label?: string;
  node_id?: number | null;
  jewel_type?: 'Base' | 'Radius';
  item?: PobTraderItemSummary | null;
  equipped?: PobTraderItemSummary | null;
  needs_temp_baseline?: boolean;
  item_class?: string;
  item_name?: string;
}

export type LootfilterError =
  | 'no-game-folder'
  | 'no-filter'
  | 'filter-missing'
  | 'invalid'
  | 'too-many'
  | 'write-failed'
  | 'no-game-sounds'
  | 'sound-missing'
  | 'sound-too-big'
  | 'sound-failed'
  | 'unexpected';

export interface LootfilterTarget {
  type: string;
  tier: string;
}

export type LootfilterIntent =
  | { type: 'set-visibility'; target: LootfilterTarget; visibility: 'Show' | 'Hide' }
  | { type: 'set-enabled'; target: LootfilterTarget; enabled: boolean }
  | { type: 'add-base' | 'remove-base'; target: LootfilterTarget; base: string }
  | { type: 'move-base'; target: LootfilterTarget; from: string; base: string }
  | { type: 'set-threshold'; target: LootfilterTarget; condition: string; operator: string; value: number }
  | { type: 'set-action'; target: LootfilterTarget; action: string; values: string[] }
  | { type: 'set-sound'; target: LootfilterTarget; sound: LootfilterSound | null };

/** `game`: the game's own alert sounds (1 to 16); `custom`: a sound file next to the filter. Volume 0 to 300. */
export type LootfilterSound = { kind: 'game'; id: number; volume: number } | { kind: 'custom'; file: string; volume: number; optional?: boolean };

export type LootfilterSoundPick = { kind: 'game'; id: number } | { kind: 'custom'; file: string };

export interface LootfilterStatus {
  gameDir: string | null;
  online: { file: string; name: string; version: string; updatedAt: number }[];
  active: { file: string; name: string } | null;
  activeMissing: boolean;
  changes: number;
  appliedAt: number | null;
  updateAvailable: boolean;
  pending: boolean;
  localName: string;
}

export interface LootfilterStyle {
  text?: number[];
  border?: number[];
  background?: number[];
  fontSize?: number;
  sound?: { id: number; volume: number | null };
  customSound?: { file: string; volume: number | null; optional?: boolean };
  effect?: { color: string; temp: boolean };
  minimap?: { size: number; color: string; shape: string };
}

/** An earlier rule that takes some items of a tier in a situation (campaign area, stack). */
export interface LootfilterOverride {
  type: string;
  tier: string;
  visibility: 'Show' | 'Hide' | 'Minimal';
  bases: string[];
  when: { key: string; op: string; value: number }[];
}

export interface LootfilterTier {
  overrides?: LootfilterOverride[];
  type: string;
  tier: string;
  visibility: 'Show' | 'Hide' | 'Minimal';
  enabled: boolean;
  editable: boolean;
  bases: string[];
  exactBases: boolean;
  classes: string[];
  thresholds: { key: string; op: string; value: number }[];
  style: LootfilterStyle;
  hasContinue: boolean;
  order: number;
}

export interface LootfilterView {
  name: string;
  version: string;
  // As NeverSink writes them in the file header (`2-SEMI-STRICT`, `DEFAULT`); empty when absent.
  strictness: string;
  style: string;
  categories: { id: string; tiers: LootfilterTier[] }[];
  untagged: number;
  intents: LootfilterIntent[];
  unresolved: { index: number; reason: string }[];
}

export type LootfilterReply<T> = T | { error: LootfilterError };

export interface ExiladoLootfilterApi {
  status(): Promise<LootfilterReply<LootfilterStatus>>;
  pickFolder(): Promise<LootfilterReply<LootfilterStatus>>;
  select(file: string): Promise<LootfilterReply<LootfilterStatus>>;
  view(): Promise<LootfilterReply<LootfilterView>>;
  edit(intent: LootfilterIntent | LootfilterIntent[]): Promise<LootfilterReply<LootfilterView>>;
  resetLook(target: LootfilterTarget): Promise<LootfilterReply<LootfilterView>>;
  undo(index: number): Promise<LootfilterReply<LootfilterView>>;
  reset(types?: string[]): Promise<LootfilterReply<LootfilterView>>;
  apply(): Promise<LootfilterReply<{ written: boolean; sent: boolean; unresolved: number; command: string }>>;
  fetchUpdate(): Promise<LootfilterReply<{ sent: boolean; command: string }>>;
  sounds(): Promise<LootfilterReply<{ game: boolean; custom: string[] }>>;
  sound(pick: LootfilterSoundPick): Promise<LootfilterReply<{ mime: string; data: Uint8Array }>>;
  onUpdate(cb: (s: { updateAvailable: boolean }) => void): Unsub;
}

export interface ExiladoPobTraderApi {
  getMeta(opts?: { buildPath?: string; pobPath?: string; context?: PobContext; itemSet?: string; treeSet?: string; loadout?: string }): Promise<PobReply<PobTraderMetaData>>;
  detectSlot(opts: { buildPath?: string; pobPath?: string; context?: PobContext; itemSet?: string; treeSet?: string; loadout?: string; itemRaw: string }): Promise<PobReply<PobTraderDetectSlotData>>;
  listSlotMods(opts: { buildPath?: string; pobPath?: string; slotName: string; nodeId?: number | null; jewelType?: 'Base' | 'Radius'; baselineItemRaw?: string }): Promise<PobReply<{ mods: PobTraderSlotMod[]; item_category?: string }>>;
  searchUpgrades(opts: PobTraderSearchOpts): Promise<PobReply<PobTraderSearchResult> & { retry?: number }>;
  evaluateUrl(opts: { url: string; league?: string; fetchPages?: number; buildPath?: string; pobPath?: string; context?: PobContext; itemSet?: string; treeSet?: string; loadout?: string; slotName: string; nodeId?: number | null; statWeights?: PobTraderStatWeight[]; augmentBehaviour?: 'Copy Current' | 'Keep' | 'Remove'; anointBehaviour?: 'Copy Current' | 'Keep' | 'Remove'; baselineItemRaw?: string }): Promise<PobReply<PobTraderSearchResult> & { retry?: number }>;
  onProgress(cb: (p: PobTraderProgress) => void): Unsub;
  openFromItem(text: string): void;
  onOpenFromItem(cb: (payload: { raw: string; at: number }) => void): Unsub;
}

export interface ExiladoCompareApi {
  onState(cb: (s: CompareOverlayState) => void): Unsub;
  size(height: number): void;
  close(): void;
  pin(pinned: boolean): void;
  dragStart(): void;
  dragEnd(): void;
  openFromItem(text: string): void;
  translated(seq: number, text: string | null): void;
}

export interface ExiladoPriceApi {
  onShow(cb: (p: { text: string; locked: boolean }) => void): Unsub;
  size(height: number): void;
  close(): void;
  pin(on: boolean): void;
  dragStart(): void;
  dragEnd(): void;
  // null = left the row; `rowTop` = top of the row in the price window, in px.
  tip(item: unknown | null, rowTop: number): void;
  onTip(cb: (item: unknown) => void): Unsub;
  tipSize(height: number): void;
  // The window normally does not steal focus from the game.
  focus(): void;
  blur(): void;
  leagues(
    force?: boolean,
  ): Promise<PriceReply<{ list: { id: string; text: string }[]; suggested: string }>>;
  data(): Promise<PriceReply<{ stats: unknown[]; items: unknown[]; static: unknown[] }>>;
  statsPt(): Promise<PriceReply<{ stats: unknown[]; items: unknown[]; static: unknown[] }>>;
  search(
    league: string,
    query: unknown,
  ): Promise<PriceReply<{ id: string; result: string[]; total: number; inexact: boolean }>>;
  fetch(ids: string[], queryId: string): Promise<PriceReply<unknown[]>>;
  exchange(
    league: string,
    query: unknown,
  ): Promise<PriceReply<{ id: string; total: number; result: unknown[] }>>;
  // `force` asks the site now (otherwise at most once every 5 min).
  authStatus(force?: boolean): Promise<PriceReply<TradeAuthState>>;
  login(): Promise<PriceReply<TradeAuthState>>;
  logout(): Promise<PriceReply<TradeAuthState>>;
  // One message per click.
  whisper(text: string): void;
  // The site's "Travel to Hideout" for instant buyout listings; needs the trade login.
  travel(token: string): Promise<PriceReply<{ success: boolean }>>;
  logUnmatched(list: { id: string; text: string }[]): void;
  // Memory only; `force` downloads now; `at` = download time.
  ninja(
    league: string,
    type: string,
    force?: boolean,
  ): Promise<
    PriceReply<{
      at: number;
      rates: Record<string, number>;
      primary: string;
      lines: Record<
        string,
        {
          name: string;
          value: number;
          change: number | null;
          volume: number | null;
          detailsId: string;
          image: string;
          spark: number[];
        }
      >;
      unpriced?: Record<string, { name: string; image: string }>;
    } | null>
  >;
}

export interface ExiladoBridge {
  isElectron: boolean;
  config: {
    get(): Promise<Partial<AppConfig> | null>;
    set(cfg: AppConfig): Promise<boolean>;
    onChanged(cb: (cfg: Partial<AppConfig>) => void): Unsub;
  };
  state: { get(): Promise<PersistedState | null>; set(data: PersistedState): Promise<boolean> };
  log: {
    onEvent(cb: (ev: LogEvent) => void): Unsub;
    status(): Promise<{ file: string | null }>;
    restart(): Promise<{ file: string | null }>;
    candidates(): Promise<{ file: string; mtime: number; size: number }[]>;
    pick(): Promise<string | null>;
  };
  // keyCapture: a hotkey field waits for a key, so ESC goes to it instead of closing the Guide.
  env: { onUpdate(cb: (env: EnvInfo) => void): Unsub; keyCapture(on: boolean): void };
  clipboard: { write(text: string): Promise<boolean> };
  files: {
    saveExport(fileName: string, content: string): Promise<string>;
    openExports(): Promise<string>;
    openItemLog(): Promise<boolean>;
    openExternal(url: string): Promise<boolean>;
  };
  channel: {
    get(): Promise<ChannelStatus | null>;
    refresh(): Promise<ChannelStatus | null>;
    onStatus(cb: (s: ChannelStatus) => void): Unsub;
  };
  obs: {
    status(): Promise<ObsStatus>;
    // The main window records its own DOM only while this holds.
    onAppView(cb: (on: boolean) => void): Unsub;
    onAppSnapshot(cb: () => void): Unsub;
    appEvent(payload: { base: string; event: unknown }): void;
  };
  update: {
    get(): Promise<UpdateStatus | null>;
    check(): Promise<UpdateStatus>;
    install(): Promise<void>;
    onStatus(cb: (s: UpdateStatus) => void): Unsub;
  };
  macros: {
    onShow(cb: (items: { label: string; command: string; icon?: string }[]) => void): Unsub;
    run(index: number): void;
    close(): void;
    size(height: number): void;
  };
  layouts: {
    onShow(cb: (a: LayoutArea | null) => void): Unsub;
    onArea(cb: (a: LayoutArea | null) => void): Unsub;
    size(width: number, height: number): void;
    close(): void;
    dragStart(): void;
    dragEnd(): void;
    pin(pinned: boolean): void;
    resetPosition(): void;
  };
  regex: {
    onShow(cb: (p: QuickRegexPayload) => void): Unsub;
    onKey(cb: (key: string) => void): Unsub;
    pick(id: string, variant: number): void;
    close(): void;
    size(height: number): void;
  };
  item: {
    onShow(cb: (text: string) => void): Unsub;
    size(height: number): void;
    hide(): void;
    interactive(on: boolean): void;
    craftOfExile(text: string): void;
  };
  compare: ExiladoCompareApi;
  pob: ExiladoPobApi;
  pob2: ExiladoPob2Api;

  // --- slot: anoints ---
  anoints: ExiladoAnointsApi;

  // --- slot: gems ---
  gems: ExiladoGemsApi;

  // --- slot: tree ---
  tree: ExiladoTreeApi;

  // --- slot: stash ---
  stash: ExiladoStashApi;

  // --- slot: runes ---
  runes: ExiladoRunesApi;

  // --- slot: follow ---
  follow: ExiladoFollowApi;

  // --- slot: live ---
  live: ExiladoLiveApi;

  lootfilter: ExiladoLootfilterApi;
  pobTrader: ExiladoPobTraderApi;
  price: ExiladoPriceApi;
  widgets: {
    sendState(s: WidgetSnapshot): void;
    onState(cb: (s: WidgetSnapshot) => void): Unsub;
    ready(): void;
    onRequestState(cb: () => void): Unsub;
    command(cmd: WidgetCommand): void;
    onCommand(cb: (cmd: WidgetCommand) => void): Unsub;
    size(kind: WidgetKind, height: number): void;
    dragStart(kind: WidgetKind): void;
    dragEnd(kind: WidgetKind): void;
    resetPosition(kind: WidgetKind): void;
  };
  hud: {
    sendState(s: HudSnapshot): void;
    onState(cb: (s: HudSnapshot) => void): Unsub;
    ready(): void;
    onRequestState(cb: () => void): Unsub;
    command(cmd: HudCommand): void;
    onCommand(cb: (cmd: HudCommand) => void): Unsub;
    setRects(rects: { x: number; y: number; w: number; h: number }[]): void;
    dragStart(): void;
    dragEnd(): void;
    resetPosition(): void;
  };
}

export interface ChannelStatus {
  live: boolean;
  title: string;
  game: string;
  viewers: number;
}

// --- slot: anoints --- (Tools › Anoints)
export interface AnointSearchReply {
  ok: boolean;
  reason?: 'invalid' | 'busy' | 'copy-failed' | 'no-game' | 'app-only';
}

export interface ExiladoAnointsApi {
  // One click = one search (Ctrl+F, Ctrl+V).
  searchInGame(text: string): Promise<AnointSearchReply>;
}

// --- slot: gems --- (gemcutting + gem setup overlay, #/gems)
// `token` pairs the size reply.
export interface GemsShowPayload {
  mode: 'gem' | 'uncut';
  gem?: { name: string; support: boolean; level: number | null; lang: 'en' | 'pt' };
  uncut?: { type: 'skill' | 'support' | 'spirit'; level: number | null; lang: 'en' | 'pt' };
  token: number;
}

export interface ExiladoGemsApi {
  onShow(cb: (p: GemsShowPayload) => void): Unsub;
  onKey(cb: (key: string) => void): Unsub;
  // Page pixels; the overlay shows after the reply with the same token.
  size(width: number, height: number, token: number): void;
  // One click = one Ctrl+F + Ctrl+V.
  pick(search: string): void;
  close(): void;
  dragStart(): void;
  dragEnd(): void;
  pin(pinned: boolean): void;
  resetPosition(): void;
}

// --- slot: tree --- (passive tree overlay, #/tree)
export interface TreeShow {
  zoom: number;
  gameHeight: number;
}

export type TreeKey = 'prev' | 'next' | 'zoomIn' | 'zoomOut' | 'up' | 'down' | 'left' | 'right' | 'upFast' | 'downFast' | 'leftFast' | 'rightFast';

// Class start offset from the game centre in DIP.
export interface TreeViewPatch {
  pos?: { x: number; y: number } | null;
  scale?: number;
  opacity?: number;
  follow?: boolean;
  pinned?: boolean;
}

// dx/dy in DIP; end = the drag is over (save the place).
export interface TreePan {
  dx: number;
  dy: number;
  end: boolean;
}

export interface ExiladoTreeApi {
  onShow(cb: (s: TreeShow) => void): Unsub;
  onKey(cb: (k: TreeKey) => void): Unsub;
  // Only the cursor and the left button state are read (main/src/windowing/tree-pan.cjs).
  onPan(cb: (p: TreePan) => void): Unsub;
  // Page px: the mouse is released only over them; every other click goes to the game.
  setRects(rects: { x: number; y: number; w: number; h: number }[]): void;
  saveView(v: TreeViewPatch): void;
  close(): void;
  resetPosition(): void;
}

// --- slot: stash --- (stash prices overlay, #/stash-prices)
// Physical pixels of the game window's inside; game = false: no game window, the screen.
export interface StashShow {
  clientW: number;
  clientH: number;
  game: boolean;
}
// In the page's CSS px.
export interface StashRect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface ExiladoStashApi {
  onShow(cb: (s: StashShow) => void): Unsub;
  // strip: the mouse is released over them; follow: a click on the game's rune sub-tab buttons switches the tab too.
  rects(rects: { strip: StashRect[]; follow: (StashRect & { tab: string })[] }): void;
  setTab(tab: string): void;
}

// --- slot: follow --- (followed build: the Minha build tab, the Alt+B card #/follow and the stage notice #/notice)
export type FollowErrorCode = 'empty' | 'unsupported' | 'network' | 'blocked' | 'not-found' | 'invalid' | 'cancelled' | 'wait' | 'no-pob';
export type FollowReply<T> = { ok: true; data: T } | { ok: false; code: FollowErrorCode; error: string };

// What the main window sends to the Alt+B card: the whole build so Q/E can browse, plus the stage for the current level.
export interface FollowCardState {
  build: FollowBuild | null;
  // Stage on screen (the one picked in Minha build, else the level's); Alt+B and Alt+T open on it.
  current: number;
  level: number | null;
  // Start level of each stage (null = unknown), same order as build.stages.
  starts: (number | null)[];
  // Stage the character is at (level and act entered); missing in older states: worked out from the levels.
  here?: number;
}

// Shown for a few seconds when a level-up enters a new stage.
export interface FollowNotice {
  buildName: string;
  stageTitle: string;
  level: number;
  addedGems: string[];
  removedGems: string[];
  addedNodes: number;
  // Gem whose art leads the notice (first new skill gem, else the first gem of the stage).
  iconGem: string;
  // Level range of the stage (to = null on the last stage).
  fromLevel: number;
  toLevel: number | null;
  groups: FollowNoticeGroup[];
}

export interface FollowNoticeGroup {
  skill: string;
  isNew: boolean;
  supports: string[];
}

export interface ExiladoFollowApi {
  // Main window. input = PoB code or a link (pobb.in, poe.ninja, Maxroll, Mobalytics, poe2db, pastebin, rentry); saves it and makes it the followed build.
  import(input: string): Promise<FollowReply<FollowBuild>>;
  active(): Promise<FollowReply<FollowBuild | null>>;
  // Main window, Update button: a poe.ninja character read again (30 s between clicks). changed = the site had a newer build.
  refresh(): Promise<FollowReply<{ build: FollowBuild; changed: boolean }>>;
  setStageLevel(stageId: string, level: number | null): Promise<FollowReply<FollowBuild>>;
  // Main window: skip a stage (a branch the player does not take) or bring it back.
  setStageSkip(stageId: string, skipped: boolean): Promise<FollowReply<FollowBuild>>;
  // Upgrader › Minhas builds: follows that build (it is the same build in both places).
  fromProfile(profileId: string): Promise<FollowReply<FollowBuild>>;
  stop(): Promise<void>;
  onChanged(cb: (build: FollowBuild | null) => void): Unsub;
  publish(state: FollowCardState): void;
  notify(notice: FollowNotice): void;
  // Q/E on the Alt+B card moved to this stage (index among the stages not skipped).
  onViewed(cb: (index: number) => void): Unsub;
  // #/follow card
  onState(cb: (state: FollowCardState) => void): Unsub;
  // Page pixels (the window is this times the overlay zoom).
  size(width: number, height: number): void;
  close(): void;
  dragStart(): void;
  dragEnd(): void;
  pin(pinned: boolean): void;
  resetPosition(): void;
  // #/notice
  onNotice(cb: (notice: FollowNotice) => void): Unsub;
  noticeSize(width: number, height: number): void;
}

// --- slot: runes --- (runeshape rewards price panel, #/runes)
export interface ExiladoRunesApi {
  onShow(cb: (payload: null) => void): Unsub;
  // Page pixels (the window is this times the overlay zoom).
  size(width: number, height: number): void;
  close(): void;
  dragStart(): void;
  dragEnd(): void;
  pin(pinned: boolean): void;
  resetPosition(): void;
  // False when Windows refused.
  focus(): Promise<boolean>;
  blur(): void;
}

// --- slot: live --- (live search: Ferramentas › Busca ao vivo, the price check button and the card #/live-card)
export type LiveStatus = 'connecting' | 'live' | 'retrying' | 'paused';
// time = the 30 min ended, game = the game closed, login = trade login missing or refused, failed = the site kept closing the connection.
export type LivePauseReason = '' | 'time' | 'game' | 'login' | 'failed';
export type LiveCurrency = 'exalted' | 'divine' | 'chaos';

export interface LiveSearchInfo {
  id: string;
  name: string;
  league: string;
  searchId: string;
  url: string;
  status: LiveStatus;
  reason: LivePauseReason;
  // 0 while paused.
  expiresAt: number;
  found: number;
  maxPrice: { amount: number; currency: LiveCurrency; text?: string; image?: string } | null;
}

export interface LiveListing {
  key: string;
  searchId: string;
  searchName: string;
  at: number;
  name: string;
  typeLine: string;
  rarity: string;
  icon: string;
  ilvl: number;
  // text and image: the currency's name and picture (empty when the site data is not loaded).
  price: { amount: number; currency: string; text: string; image: string } | null;
  online: boolean;
  // When the hideout travel stops working (0 = no travel).
  tokenExp: number;
  canTravel: boolean;
  canWhisper: boolean;
}

export interface LiveState {
  searches: LiveSearchInfo[];
  found: LiveListing[];
  max: number;
  runMs: number;
  warnMs: number;
}

export interface LiveWarning {
  id: string;
  name: string;
  expiresAt: number;
}

export interface LiveCardState {
  searches: LiveSearchInfo[];
  rows: LiveListing[];
  // Listings that did not fit on the card.
  more: number;
  warnings: LiveWarning[];
  sound: boolean;
  volume: number;
  // Opened by its key: the list of searches shows too.
  panel: boolean;
  // A new listing just arrived: play the sound.
  ding: boolean;
}

export interface ExiladoLiveApi {
  state(): Promise<PriceReply<LiveState>>;
  addLink(url: string, name: string): Promise<PriceReply<LiveState>>;
  // query = the price check search with the maximum price already in it.
  addQuery(league: string, query: unknown, name: string, maxPrice: { amount: number; currency: LiveCurrency }): Promise<PriceReply<LiveState>>;
  renew(id: string): Promise<PriceReply<LiveState>>;
  remove(id: string): Promise<PriceReply<LiveState>>;
  clearFound(): Promise<PriceReply<LiveState>>;
  travel(key: string): Promise<PriceReply<{ success: boolean }>>;
  whisper(key: string): Promise<PriceReply<boolean>>;
  dismiss(key: string): void;
  openTab(): void;
  onState(cb: (state: LiveState) => void): Unsub;
  // #/live-card
  onCard(cb: (state: LiveCardState) => void): Unsub;
  // Page pixels (the window is this times the overlay zoom).
  size(width: number, height: number): void;
  close(): void;
  dragStart(): void;
  dragEnd(): void;
  pin(pinned: boolean): void;
}
