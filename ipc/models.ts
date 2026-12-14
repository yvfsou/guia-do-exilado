export type StepKind = 'boss' | 'quest' | 'travel' | 'optional' | 'town';

export interface SavedString {
  id: string;
  name: string;
  category: string;
  variants: string[];
  kind?: 'tablet' | 'relic' | 'base';
  fav?: boolean;
  // What Create chose to make it; missing = written by hand.
  sel?: SavedVendorSel | SavedModSel;
}

export interface SavedVendorSel {
  classes: string[];
  // "group:option", as in the generator.
  options: string[];
  modMode: 'any' | 'all';
  moveSpeed: number;
  minItemLevel: number;
  maxReqLevel: number;
}

export interface SavedModSel {
  cls: string;
  bases: string[];
  attr: string;
  rarity: string[];
  mods: Record<string, number>;
  mode: 'any' | 'all' | 'affix';
  minUses: number;
  minItemLevel: number;
  // Bases: list the modifiers of every equipment, not only the chosen class's.
  allMods?: boolean;
}

export type UiLang = 'pt-BR' | 'en';
export type GameNamesMode = 'en' | 'pt';

export interface ChatMacro {
  id: string;
  label: string;
  command: string;
  desc?: string;
  // IconComponent name; without it the app guesses from the command.
  icon?: string;
}

export type PobContext = 'MAP' | 'BOSS';
export type PobSourceKind = 'xml' | 'code' | 'pobbin';

export interface PobBuildMeta {
  className?: string;
  ascendClassName?: string;
  level?: string;
  mainSocketGroup?: string;
  targetVersion?: string;
  suggestedName?: string;
}

export interface PobBuildProfile {
  id: string;
  name: string;
  sourceKind: PobSourceKind;
  xmlPath: string;
  sourceRef?: string;
  context: PobContext;
  itemSetId?: string;
  treeSetId?: string;
  loadoutId?: string;
  meta?: PobBuildMeta;
  updatedAt?: number;
}

// Followed build (Minha build tab): the same shape for every source; saved by the main process in userData/follow/<id>.json.
export type FollowSourceKind = 'pob' | 'pobbin' | 'paste' | 'ninja' | 'maxroll' | 'mobalytics' | 'poevault';

export interface FollowGem {
  name: string;
  support: boolean;
  level: number | null;
  // Game id ("Metadata/Items/Gems/SkillGemIceShot") when the source has it.
  gameId: string;
}

export interface FollowGroup {
  label: string;
  enabled: boolean;
  gems: FollowGem[];
}

export type FollowSlot = 'weapon' | 'offhand' | 'helmet' | 'body' | 'gloves' | 'boots' | 'amulet' | 'ring1' | 'ring2' | 'ring3' | 'belt' | `flask${number}` | `charm${number}`;

export interface FollowItem {
  slot: FollowSlot;
  name: string;
  base: string;
  rarity: 'normal' | 'magic' | 'rare' | 'unique' | string;
  // The first implicitCount lines are implicits.
  mods: string[];
  implicitCount: number;
}

export interface FollowTree {
  version: string;
  classId?: number;
  ascendClassId?: number;
  nodes: number[];
  // Points that only count with weapon set 1 or 2 (also listed in nodes).
  set1?: number[];
  set2?: number[];
}

export interface FollowStage {
  id: string;
  title: string;
  // Start level: from the source or the title; act = "Act 2" in the title (turned into a level with areas.json); userLevel wins over both.
  level: number | null;
  levelFrom: 'source' | 'title' | null;
  act: number | null;
  userLevel: number | null;
  // The player skipped it (a branch of the build they do not take): no stage, notice, Caps or Alt+T for it.
  skipped?: boolean;
  groups: FollowGroup[];
  tree: FollowTree | null;
  items: FollowItem[];
  notes: string;
}

export interface FollowBuild {
  format: 1;
  id: string;
  name: string;
  className: string;
  ascendancy: string;
  source: { kind: FollowSourceKind; url: string };
  importedAt: number;
  notes: string;
  stages: FollowStage[];
  // The Upgrader build (PoB file) this build is; null when the source has no PoB (Maxroll, most of Mobalytics).
  pob?: FollowPobLink | null;
}

export interface FollowPobLink {
  profileId: string;
  xmlPath: string;
  // File time when the stages were read: a newer file (edited in PoB2) rebuilds them.
  mtimeMs: number;
}

export interface PobConfig {
  enabled: boolean;
  pobPath: string;
  activeProfileId: string;
  profiles: PobBuildProfile[];
  overlayPosition: 'cursor' | 'side';
}

export interface AppConfig {
  version?: number;
  log: { file: string | null; character: string };
  guide: { showOptionals: boolean; autoAdvance: boolean };
  timer: {
    enabled: boolean;
    autoStart: boolean;
  };
  hud: {
    enabled: boolean;
    locked: boolean;
    onlyWithGame: boolean;
    opacity: number;
    showTimers: boolean;
    hideOutsideCampaign: boolean;
    // 1 = automatic by resolution.
    scale: number;
    // Multiplier on top of `scale` (1 = same as the others).
    sizes: OverlaySizes;
    layout: HudLayout;
    position?: { x: number; y: number };
  };
  // Global keys register only with PoE2 in front; from gemSetPrev on, keys are read inside an open overlay and never taken from the game.
  hotkeys: {
    prev: string;
    next: string;
    pause: string;
    toggleHud: string;
    // Held: opens the Guide over the game; a quick tap goes on to the game.
    guideHold: string;
    openGuide: string;
    omnikey: string;
    hideout: string;
    macroMenu: string;
    regexMenu: string;
    priceCheck: string;
    priceLocked: string;
    pobCompare: string;
    zoneLayouts: string;
    passiveTree: string;
    stashPrices: string;
    runeshape: string;
    followBuild: string;
    liveSearch: string;
    gemSetPrev: string;
    gemSetNext: string;
    treePrev: string;
    treeNext: string;
    treeZoomIn: string;
    treeZoomOut: string;
    treeUp: string;
    treeDown: string;
    treeLeft: string;
    treeRight: string;
  };
  // pos/pinned are changed only by the main process; turns: "<area> <drawing>" -> quarter turns 0-3 and flip.
  layouts: { enabled: boolean; pos?: { x: number; y: number } | null; pinned?: boolean; turns?: Record<string, { r: number; f: boolean }> };

  // --- slot: anoints ---
  // reforge = count emotions made from 3 of the previous one.
  anoints: { stock: Record<string, number>; reforge: boolean; sortDesc: boolean };

  // --- slot: gems ---
  gems: { enabled: boolean; pos?: { x: number; y: number } | null; pinned?: boolean };

  // --- slot: tree ---
  // pos = class start offset from the game window centre in DIP; scale 1 = game height / 10000 px per tree unit.
  tree: { enabled: boolean; pos?: { x: number; y: number } | null; scale?: number; opacity?: number; follow?: boolean; pinned?: boolean };

  // --- slot: stash ---
  // min is in price.coreCurrency; offsets in game pixels; folders = tabs inside a stash folder (the game draws them lower).
  stash: { enabled: boolean; tab: string; min: number; offsetX: number; offsetY: number; folders: Record<string, boolean> };

  // --- slot: runes ---
  runes: { enabled: boolean; pos?: { x: number; y: number } | null; pinned?: boolean };

  // --- slot: follow ---
  // activeId = followed build file in userData/follow; notify = in-game notice when the character reaches a new stage.
  follow: { enabled: boolean; activeId: string; notify: boolean; pos?: { x: number; y: number } | null; pinned?: boolean };

  // --- slot: live ---
  // card = show new listings over the game (off: only the Windows notification); pos/pinned are changed by the main process.
  live: { card: boolean; sound: boolean; volume: number; pos?: { x: number; y: number } | null; pinned?: boolean };

  price: { enabled: boolean; league: string; statRange: number; exact: boolean; listing: 'securable' | 'available' | 'online' | 'any'; coreCurrency: 'exalted' | 'chaos'; showSeller: boolean; accountName: string; defaultAll: boolean };
  pob: PobConfig;
  macros: { items: ChatMacro[] };
  updates: { autoCheck: boolean };
  ui: { lang: UiLang; gameNames: GameNamesMode; /** Set by hand: automatic detection no longer changes it. */ gameNamesManual?: boolean; /** 1 = original; default 1.1. */ appScale?: number; /** The first-run welcome on the Help page was closed. */ welcomed?: boolean; };
  window: { escMenu: boolean; startMinimized: boolean; disableGpu?: boolean; gameTitle?: string; /** Saves every item read to debug-itens.log. */ debugItems?: boolean };
  obs?: { enabled: boolean; port: number; key: string };
  itemInfo: { enabled: boolean; omnikey: boolean };
  mapInfo: {
    enabled: boolean;
    ranks: Record<string, number>;
    hidden: Record<string, boolean>;
    profile: string;
    profiles: Record<string, { ranks: Record<string, number>; hidden: Record<string, boolean> }>;
    // 1 desirable, 2 priority (absent = no interest).
    interest: Record<string, number>;
    // 0/absent = no minimum.
    mins: Record<string, number>;
    farmProfile: string;
    farmProfiles: Record<string, { interest: Record<string, number>; mins: Record<string, number> }>;
  };
  regex: {
    saved: SavedString[];
    seeded: boolean;
    quick: { onlyFavorites: boolean; closeAfter: boolean; remember: boolean; lastId?: string };
  };
}

export interface LogAreaEvent {
  type: 'area';
  areaId: string;
  areaLevel: number;
  seed: string | null;
  time: string | null;
  initial: boolean;
}
export interface LogLevelEvent {
  type: 'level';
  character: string;
  className: string;
  level: number;
  time: string | null;
  initial: boolean;
}
export interface LogLoginEvent {
  type: 'login';
  time: string | null;
  initial: boolean;
}
export interface LogStatusEvent {
  type: 'status';
  file: string | null;
  ok: boolean;
  error?: string;
}
export interface LogDeathEvent {
  type: 'death';
  character: string;
  time: string | null;
  initial: boolean;
}
export type LogEvent = LogAreaEvent | LogLevelEvent | LogLoginEvent | LogStatusEvent | LogDeathEvent;

export interface EnvInfo {
  focusDetection: boolean;
  poeFocused: boolean;
  appFocused: boolean;
  idleSec: number;
  hotkeyConflicts?: string[];
  // The game runs as administrator and we do not: Windows does not deliver the hotkeys.
  gameElevated?: boolean;
  // Neither the game in focus nor one of its windows open for more than 8 s.
  gameMissing?: boolean;
}

export interface RewardItem {
  icon: string;
  label: string;
  title: string;
  img?: string;
}

export type LevelState = 'none' | 'ok' | 'edge' | 'warn' | 'danger';

export interface HudSnapshot {
  actLabel: string;
  areaName: string;
  stepTitle: string;
  stepKind: StepKind;
  stepNotes: string[];
  optionals: { text: string; reward: RewardItem[]; league?: boolean }[];
  rewards: { from?: string; items: RewardItem[] }[];
  bonuses: { title: string; where: string; items: HudQuestItem[] }[];
  destination: string;
  optionalFocus?: boolean;
  vendorTip?: { count: number; key: string };
  progress: string;
  hasPrev: boolean;
  hasNext: boolean;
  timer: { enabled: boolean; total: string; act: string; state: 'idle' | 'running' | 'paused' | 'finished'; reason: string };
  level: { char: number | null; area: number | null; diff: string; state: LevelState; recommended: string };
  alarms: { label: string; time: string; ringing: boolean; paused: boolean }[];
  opacity: number;
  layout: HudLayout;
}

export type HudLayout = 'panel' | 'bar';

export type QuestVerb = 'use' | 'give' | 'take' | 'place' | 'sacrifice';

export interface HudQuestItem {
  name: string;
  icon: string;
  verb: QuestVerb;
}

export type WidgetKind = 'alarm' | 'note';

export interface WidgetSnapshot {
  alarmOverlay: boolean;
  // `at`: set for a time of day (no pause or restart).
  alarms: { id: string; label: string; time: string; state: 'running' | 'paused' | 'ringing'; pct: number; at: boolean; detail: string }[];
  notes: { id: string; title: string; text: string; icon: string; tasks: { id: string; text: string; done: boolean }[] }[];
}

export type WidgetCommand =
  | { type: 'alarm-pause' | 'alarm-resume' | 'alarm-restart' | 'alarm-remove' | 'alarm-snooze'; id: string }
  | { type: 'alarm-close' }
  | { type: 'note-unpin'; id: string }
  | { type: 'note-close' }
  | { type: 'note-task'; id: string; taskId: string };

export interface TimerRun {
  id: string;
  startedAt: string;
  acts: number[];
  finished: boolean;
  // A new character restarts the run.
  character?: string;
  deaths?: number;
  // Records only compare runs with the same last act; older runs are converted on load.
  lastAct?: number;
}

export interface PersistedState {
  guide: { stepId: string | null; finished?: boolean };
  timer: {
    run: TimerRun | null;
    currentAct: number;
    manualPause: boolean;
  };
  history: TimerRun[];
}

export type OverlaySizeKind = 'hud' | 'alarm' | 'note' | 'price' | 'compare' | 'layouts' | 'gems' | 'tree' | 'stash' | 'runes' | 'follow' | 'notice' | 'live';

export interface LayoutArea {
  areaId: string;
  seed: string;
}
export type OverlaySizes = Record<OverlaySizeKind, number>;
