'use strict';
// Click on a group or gem = one search pasted (Ctrl+F, Ctrl+V); Q/E are only read, never taken from the game.
// Nothing is read from the screen: the gem comes from the copied text and the groups from the player's build file.
const { BrowserWindow, screen, globalShortcut, clipboard, ipcMain } = require('electron');
const { foregroundInfo, sendCtrlTap, isKeyDown } = require('../app/win32.cjs');
const shared = require('../app/shared.cjs');
const { escHandledByGuide } = require('../shortcuts/guide-keys.cjs');
const { dlog } = require('../app/debug-log.cjs');
const { PRELOAD } = require('../app/constants.cjs');
const { applyZoom, kindZoom } = require('./zoom.cjs');
const { placeOnGame, gameBounds } = require('./game-place.cjs');
const { watchClickOutside } = require('./click-outside.cjs');
const overlays = require('./overlays.cjs');
const overlayExclusive = require('./overlay-exclusive.cjs');
const overlayDrag = require('./overlay-drag.cjs');
const chat = require('../shortcuts/chat.cjs');
const itemWindow = require('./item-window.cjs');
const macroMenu = require('./macro-menu.cjs');
const regexMenu = require('./regex-menu.cjs');

// Content size in page pixels; the window is this times the zoom.
const gemsState = { visible: false, booting: false, width: 360, height: 220, mode: 'gem', cursor: null, token: 0, pending: 0, shownAt: 0 };
const MIN_SIZE = 60;
const MAX_SIZE = 1600;
const CURSOR_GAP = 24;
const EDGE = 10;
const SHOW_FALLBACK_MS = 1500;
// Windows outside the one-at-a-time list are polled while this one is open (one showing up closes this).
const OTHERS_TICK_MS = 200;
// Gemcutting window place: x = center - 0.535*height - panel width, y = 0.1125*height.
const CUT_X_PER_HEIGHT = 0.535;
const CUT_Y = 0.1125;
const SEARCH_LIMIT = 250;
// Same waits as the F6 menu (tested in game: 15 ms before Ctrl+F, 45 ms before Ctrl+V).
const PASTE_WAIT_BEFORE_FIND = 15;
const PASTE_WAIT_BEFORE_PASTE = 45;
/** A double click does not paste twice. */
const PASTE_GAP_MS = 800;
let lastPasteAt = 0;
const VK_CONTROL = 0x11;
const VK_ALT = 0x12;

function setKeys() {
  const hk = shared.config?.hotkeys || {};
  return overlayExclusive.overlayKeys({ prev: hk.gemSetPrev ?? 'Q', next: hk.gemSetNext ?? 'E' });
}
let stopSetKeys = null;
let escBound = false;
let stopOutsideWatch = null;
let othersTimer = null;
let showFallback = null;

// The gems panel reads the followed build (Minha build tab), which is also the Upgrader build.
function followedBuild() {
  try {
    return require('../follow/follow-ipc.cjs').activeBuild();
  } catch (err) {
    dlog('gemas: build seguida não lida', { code: err?.code || 'erro' });
    return null;
  }
}

function hasBuild() {
  return Boolean(shared.config?.follow?.activeId);
}

function routeEnabled() {
  return shared.config?.gems?.enabled !== false && hasBuild();
}

function buildHasGroups() {
  const ok = Boolean(followedBuild()?.stages.some((s) => !s.skipped && s.groups.length > 0));
  if (!ok) dlog('gemas: build seguida sem grupos de gemas', {});
  return ok;
}

function createGemsWindow() {
  overlayDrag.unpin('gems'); // a pin saved by an older version or a previous session does not carry over
  shared.gemsWin = new BrowserWindow({
    width: gemsState.width,
    height: gemsState.height,
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    focusable: false,
    skipTaskbar: true,
    hasShadow: false,
    alwaysOnTop: true,
    fullscreenable: false,
    backgroundColor: '#00000000',
    webPreferences: { preload: PRELOAD, contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  shared.gemsWin.setAlwaysOnTop(true, 'screen-saver');
  // Own origin: Chromium zoom is per origin.
  shared.gemsWin.loadURL(overlays.overlayUrl('gems', 'gems'));
  shared.gemsWin.webContents.on('did-finish-load', () => applyZoom(shared.gemsWin));
  shared.gemsWin.on('closed', () => {
    shared.gemsWin = null;
    if (gemsState.visible || gemsState.pending) closeGems();
  });
}

function windowSize() {
  const z = kindZoom('gems');
  return { width: Math.round(gemsState.width * z), height: Math.round(gemsState.height * z) };
}

function placeByCursor(size) {
  const c = gemsState.cursor || screen.getCursorScreenPoint();
  const { workArea } = screen.getDisplayNearestPoint(c);
  const h = Math.min(size.height, workArea.height - EDGE * 2);
  let x = c.x + CURSOR_GAP;
  if (x + size.width > workArea.x + workArea.width - EDGE) x = c.x - size.width - CURSOR_GAP;
  let y = c.y - Math.round(h / 3);
  x = Math.max(workArea.x + EDGE, Math.min(x, workArea.x + workArea.width - size.width - EDGE));
  y = Math.max(workArea.y + EDGE, Math.min(y, workArea.y + workArea.height - h - EDGE));
  shared.gemsWin.setBounds({ x: Math.round(x), y: Math.round(y), width: size.width, height: h });
}

function placeByGemcutting(size) {
  const ref = gameBounds() || screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).bounds;
  const fx = ref.width > 0 ? 0.5 - (CUT_X_PER_HEIGHT * ref.height) / ref.width : 0.5;
  placeOnGame(shared.gemsWin, { fx, fy: CUT_Y, anchor: 'top-right', ...size });
}

function placeGemsWindow() {
  if (!shared.gemsWin || shared.gemsWin.isDestroyed()) return;
  const size = windowSize();
  const saved = overlayDrag.savedPos('gems');
  if (saved) shared.gemsWin.setBounds(overlayDrag.clampToScreen(saved.x, saved.y, size.width, size.height));
  else if (gemsState.mode === 'uncut') placeByGemcutting(size);
  else placeByCursor(size);
}

const drag = overlayDrag.createWindowDrag({ getWin: () => shared.gemsWin, onMoved: (b) => overlayDrag.savePos('gems', b) });

function isGemsPinned() {
  return overlayDrag.isPinnedCfg('gems');
}

// One overlay of ours at a time next to the mouse.
function closeOtherMenus() {
  if (macroMenu.isMacroOpen()) macroMenu.closeMacroMenu();
  if (regexMenu.isRegexOpen()) regexMenu.closeRegexMenu();
  itemWindow.hideItem();
}

async function openGems(payload) {
  if (gemsState.booting) return dlog('gemas: cópia ignorada', { motivo: 'abrindo' });
  overlayExclusive.closeOthers('gems');
  if (!shared.gemsWin || !shared.gemsWin.__ready) {
    gemsState.booting = true;
    let ok = false;
    try {
      if (!shared.gemsWin) createGemsWindow();
      ok = await overlays.whenOverlayReady(shared.gemsWin, '.gems');
    } finally {
      gemsState.booting = false;
    }
    if (!ok || !shared.gemsWin) return dlog('gemas: janela não abriu', { pronto: ok });
    if (shared.config?.gems?.enabled === false) return dlog('gemas: janela não abriu', { motivo: 'desligado' });
  }
  closeOtherMenus();
  gemsState.mode = payload.mode;
  gemsState.token += 1;
  gemsState.pending = gemsState.token;
  // Shown when the page reports its new size (no flash of the previous gem).
  clearTimeout(showFallback);
  showFallback = setTimeout(() => showNow(gemsState.token), SHOW_FALLBACK_MS);
  overlays.send(shared.gemsWin, 'gems:show', { ...payload, token: gemsState.token });
  dlog('gemas: aberto', { modo: payload.mode });
}

function showNow(token) {
  if (!gemsState.pending || token !== gemsState.pending || !shared.gemsWin || shared.gemsWin.isDestroyed()) return;
  clearTimeout(showFallback);
  showFallback = null;
  gemsState.pending = 0;
  overlayExclusive.closeOthers('gems');
  placeGemsWindow();
  shared.gemsWin.showInactive();
  const wasVisible = gemsState.visible;
  gemsState.visible = true;
  gemsState.shownAt = Date.now();
  if (!wasVisible) startWhileOpen();
}

function startWhileOpen() {
  stopOutsideWatch?.();
  stopOutsideWatch = watchClickOutside(
    () => shared.gemsWin,
    () => {
      if (isGemsPinned()) return;
      dlog('gemas: fechou sozinho', { motivo: 'clique fora' });
      closeGems();
    },
  );
  stopSetKeys?.();
  stopSetKeys = overlayExclusive.watchKeyPresses(setKeys(), setKeysActive, (k) => overlays.send(shared.gemsWin, 'gems:key', k));
  syncEscBinding();
  watchOtherOverlays();
}

// Pinned, Esc is let go so it reaches the game (a global shortcut would take it).
function syncEscBinding() {
  const want = gemsState.visible && !escHandledByGuide() && !isGemsPinned();
  if (want && !escBound) {
    try {
      escBound = globalShortcut.register('Escape', closeGems);
    } catch {
      /* key already taken */
    }
  } else if (!want && escBound) unbindEsc();
}

function unbindEsc() {
  if (escBound) {
    try {
      globalShortcut.unregister('Escape');
    } catch {
      /* ignore */
    }
  }
  escBound = false;
}

// One press = one switch (key-down edge), only with the overlay up and PoE2 in front.
function setKeysActive() {
  return gemsState.visible && !!shared.lastFg?.poeFocused && !isKeyDown(VK_CONTROL) && !isKeyDown(VK_ALT) && cursorOverGems();
}

// Q/E also reach the game, so they switch the set only with the mouse on the panel.
function cursorOverGems() {
  const win = shared.gemsWin;
  if (!win || win.isDestroyed()) return false;
  const p = screen.getCursorScreenPoint();
  const b = win.getBounds();
  return p.x >= b.x && p.x < b.x + b.width && p.y >= b.y && p.y < b.y + b.height;
}

function otherOverlays() {
  return overlays
    .namedWindows()
    .filter(([name]) => !['main', 'hud', 'gems', 'price-tip'].includes(name) && !name.startsWith('widget-') && !overlayExclusive.isRegistered(name));
}

function watchOtherOverlays() {
  clearInterval(othersTimer);
  // Overlays already on screen do not count until they hide and show again.
  const before = new Set(otherOverlays().filter(([, w]) => w.isVisible()).map(([name]) => name));
  othersTimer = setInterval(() => {
    for (const [name, w] of otherOverlays()) {
      if (!w.isVisible()) before.delete(name);
      else if (isGemsPinned()) before.add(name);
      else if (!before.has(name)) {
        dlog('gemas: fechou sozinho', { motivo: 'outra janela', janela: name });
        return closeGems();
      }
    }
  }, OTHERS_TICK_MS);
}

function closeGems() {
  const wasOpen = gemsState.visible || !!gemsState.pending;
  gemsState.visible = false;
  gemsState.pending = 0;
  clearTimeout(showFallback);
  showFallback = null;
  if (!wasOpen) return;
  stopOutsideWatch?.();
  stopOutsideWatch = null;
  clearInterval(othersTimer);
  othersTimer = null;
  stopSetKeys?.();
  stopSetKeys = null;
  unbindEsc();
  drag.cancel();
  if (shared.gemsWin && !shared.gemsWin.isDestroyed()) shared.gemsWin.hide();
  overlayDrag.unpin('gems');
}

function onGemCopied(_text, parsed) {
  if (!buildHasGroups()) return false;
  gemsState.cursor = screen.getCursorScreenPoint();
  const gem = { name: String(parsed.name || ''), support: !!parsed.support, level: parsed.level ?? null, lang: parsed.lang === 'pt' ? 'pt' : 'en' };
  openGems({ mode: 'gem', gem }).catch((err) => dlog('gemas: erro', { msg: err.message }));
  return true;
}

function onUncutCopied(_text, parsed) {
  if (!buildHasGroups()) return false;
  gemsState.cursor = screen.getCursorScreenPoint();
  const type = ['skill', 'support', 'spirit'].includes(parsed.type) ? parsed.type : 'skill';
  openGems({ mode: 'uncut', uncut: { type, level: parsed.level ?? null, lang: parsed.lang === 'pt' ? 'pt' : 'en' } }).catch((err) => dlog('gemas: erro', { msg: err.message }));
  return true;
}

function validSearch(text) {
  return typeof text === 'string' && text.length > 0 && text.length <= SEARCH_LIMIT && !/[\u0000-\u001f\u007f]/.test(text);
}

// One click = one search pasted (Ctrl+F, Ctrl+V).
async function pasteSearch(text) {
  if (!gemsState.visible) return;
  if (!validSearch(text)) return dlog('gemas: busca recusada', { tamanho: typeof text === 'string' ? text.length : 0 });
  if (Date.now() - lastPasteAt < PASTE_GAP_MS) return dlog('gemas: busca ignorada', { motivo: 'seguida' });
  lastPasteAt = Date.now();
  shared.suppressClipUntil = Date.now() + 2000;
  // A chat message sent just before must not put the old clipboard back over the search.
  chat.cancelClipRestore();
  try {
    await clipboard.writeText(text);
  } catch (err) {
    dlog('gemas: erro ao copiar', { msg: String(err?.message || err) });
    return;
  }
  dlog('gemas: busca colada', { tamanho: text.length });
  // Checked again right before each key, so keys never go to another window.
  if (!foregroundInfo().poeFocused) return;
  setTimeout(() => {
    if (!foregroundInfo().poeFocused) return dlog('gemas: jogo perdeu o foco antes de colar');
    sendCtrlTap(0x46);
    setTimeout(() => {
      if (!foregroundInfo().poeFocused) return dlog('gemas: jogo perdeu o foco antes de colar');
      sendCtrlTap(0x56);
    }, PASTE_WAIT_BEFORE_PASTE);
  }, PASTE_WAIT_BEFORE_FIND);
}

function registerGemsIpc() {
  ipcMain.on('gems:pick', (_e, text) => {
    pasteSearch(text).catch((err) => dlog('gemas: erro', { msg: err.message }));
  });
  ipcMain.on('gems:close', () => closeGems());
  ipcMain.on('gems:drag-start', () => drag.start());
  ipcMain.on('gems:drag-end', () => drag.end());
  ipcMain.on('gems:pin', (_e, on) => {
    overlayDrag.setPinned('gems', on);
    syncEscBinding();
  });
  ipcMain.on('gems:reset-position', () => {
    overlayDrag.resetPos('gems');
    if (gemsState.visible) placeGemsWindow();
  });
  ipcMain.on('gems:size', (_e, width, height, token) => {
    gemsState.width = Math.max(MIN_SIZE, Math.min(MAX_SIZE, Math.round(Number(width) || gemsState.width)));
    gemsState.height = Math.max(MIN_SIZE, Math.min(MAX_SIZE, Math.round(Number(height) || gemsState.height)));
    if (!shared.gemsWin || shared.gemsWin.isDestroyed()) return;
    if (gemsState.pending && Number(token) === gemsState.pending) showNow(gemsState.pending);
    else if (gemsState.visible && !drag.isDragging()) placeGemsWindow();
  });
}

function resizeGemsWindow() {
  if (!shared.gemsWin || shared.gemsWin.isDestroyed()) return;
  applyZoom(shared.gemsWin);
  if (gemsState.visible) placeGemsWindow();
}

function isGemsOpen() {
  return gemsState.visible || !!gemsState.pending;
}

function isGemsShown() {
  return gemsState.visible;
}

// A card still loading counts as open (Esc cancels it) but not as on screen, so Esc still reaches the game.
overlayExclusive.registerOverlay('gems', { isOpen: isGemsOpen, close: closeGems, isPinned: isGemsPinned, isShown: isGemsShown });

Object.assign(exports, { onGemCopied, onUncutCopied, routeEnabled, closeGems, isGemsOpen, isGemsShown, isGemsPinned, resizeGemsWindow, registerGemsIpc });
