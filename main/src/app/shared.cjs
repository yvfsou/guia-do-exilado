'use strict';
module.exports = {
  mainWin: null,
  hudWin: null,
  itemWin: null,
  macroWin: null,
  regexWin: null,
  priceWin: null,
  priceTipWin: null,
  compareWin: null,
  layoutWin: null,

  // --- slot: gems ---
  gemsWin: null,

  // --- slot: tree ---
  treeWin: null,

  // --- slot: stash ---
  stashWin: null,

  // --- slot: runes ---
  runesWin: null,

  // --- slot: follow ---
  followWin: null,
  noticeWin: null,

  // --- slot: live ---
  liveWin: null,

  exclusiveOverlays: new Map(),

  widgetWins: {},
  pobWorker: null,
  trade: null,
  updater: null,
  // Main window over the game (holding ESC or "See route"); minimizes again on a click in the game.
  overGame: false,
  channel: null,
  obs: null,
  // While a chat macro is using the clipboard, item info ignores changes.
  suppressClipUntil: 0,
  configStore: undefined,
  stateStore: undefined,
  config: {},
  lastEnvKey: '',
  // area = last { areaId, seed } from the log, for the zone layouts.
  game: { atLogin: false, hasArea: false, campaign: false, area: null },
  dragTimer: null,
  forceShowUntil: 0,
  lastHotkeyAt: 0,
  // Hotkeys are only registered while PoE2 is in the foreground (CapsLock goes back to normal outside the game).
  hotkeysActive: false,
  hotkeyConflicts: new Set(),
  lastFg: { available: false, poeFocused: false },
  onGameFocused: [],
  // Called once when the game window disappears (closed), after the 8 s grace.
  onGameGone: [],
  gameMissing: false,
  escHeld: false,
  // A hotkey field of the main window waits for a key: ESC clears it instead of hiding the Guide.
  keyCapture: false,
  quitting: false,
};
