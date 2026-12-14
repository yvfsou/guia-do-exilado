'use strict';
const { BrowserWindow, screen, globalShortcut, clipboard, ipcMain } = require('electron');
const { foregroundInfo, sendCtrlTap, isKeyDown, keyRepeatDelayMs, vkOf } = require('../app/win32.cjs');
const { createPressGuard } = require('../shortcuts/one-press.cjs');
const shared = require('../app/shared.cjs');
const { escHandledByGuide } = require('../shortcuts/guide-keys.cjs');
const { PRELOAD } = require('../app/constants.cjs');
const { dlog } = require('../app/debug-log.cjs');
const { regexWidth, applyZoom } = require('./zoom.cjs');
const chat = require('../shortcuts/chat.cjs');
const itemWindow = require('./item-window.cjs');
const macroMenu = require('./macro-menu.cjs');
const { watchClickOutside } = require('./click-outside.cjs');
const overlays = require('./overlays.cjs');

const regexState = { visible: false, shownAt: 0, height: 400 };

const REGEX_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'Up', 'Down', 'Return'];
// Arrows only move the selection, so they keep the keyboard repeat.
const REPEAT_KEYS = new Set(['Up', 'Down']);
const pressGuard = createPressGuard({ isKeyDown, vkOf, repeatDelayMs: keyRepeatDelayMs });
// Only with the app's ESC turned off; otherwise the global ESC closes the menu.
let escBound = false;
let stopOutsideWatch = null;

function regexItems() {
  const q = shared.config?.regex?.quick || {};
  const saved = Array.isArray(shared.config?.regex?.saved) ? shared.config.regex.saved : [];
  let list = saved.filter((s) => s && Array.isArray(s.variants) && s.variants.some((v) => typeof v === 'string' && v));
  if (q.onlyFavorites !== false) {
    const favs = list.filter((s) => s.fav);
    if (favs.length) list = favs;
  }
  return list.slice(0, 9).map((s) => ({
    id: String(s.id),
    name: String(s.name || '').slice(0, 60),
    variants: s.variants.filter((v) => typeof v === 'string' && v).slice(0, 10).map((v) => v.slice(0, 500)),
  }));
}

function createRegexWindow() {
  shared.regexWin = new BrowserWindow({
    width: regexWidth(),
    height: regexState.height,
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
  shared.regexWin.setAlwaysOnTop(true, 'screen-saver');
  shared.regexWin.loadURL(overlays.overlayUrl('regex-quick', 'regex'));
  shared.regexWin.webContents.on('did-finish-load', () => applyZoom(shared.regexWin));
  shared.regexWin.on('closed', () => (shared.regexWin = null));
}

function placeRegexWindow() {
  const c = screen.getCursorScreenPoint();
  const { bounds } = screen.getDisplayNearestPoint(c);
  const w = regexWidth();
  const h = Math.min(regexState.height, bounds.height - 20);
  let x = c.x + 24;
  if (x + w > bounds.x + bounds.width - 10) x = c.x - w - 24;
  let y = c.y - Math.round(h / 3);
  x = Math.max(bounds.x + 10, Math.min(x, bounds.x + bounds.width - w - 10));
  y = Math.max(bounds.y + 10, Math.min(y, bounds.y + bounds.height - h - 10));
  shared.regexWin.setBounds({ x: Math.round(x), y: Math.round(y), width: w, height: h });
}

let regexBooting = false;

async function openRegexMenu() {
  // Logged so a "nothing happened" report can be told apart from a key that never reached the app.
  if (regexBooting) return dlog('regex rapida: tecla ignorada', { motivo: 'abrindo' });
  if (!foregroundInfo().poeFocused) return dlog('regex rapida: tecla ignorada', { motivo: 'jogo sem foco' });
  if (!shared.regexWin || !shared.regexWin.__ready) {
    regexBooting = true;
    let ok = false;
    try {
      if (!shared.regexWin) createRegexWindow();
      ok = await overlays.whenOverlayReady(shared.regexWin, '.menu');
    } finally {
      regexBooting = false;
    }
    if (!ok || !shared.regexWin || !foregroundInfo().poeFocused) return dlog('regex rapida: menu não abriu', { pronto: ok });
  }
  const items = regexItems();
  const q = shared.config?.regex?.quick || {};
  macroMenu.closeMacroMenu();
  itemWindow.hideItem();
  overlays.send(shared.regexWin, 'regex:show', { items, last: q.remember !== false ? q.lastId || null : null });
  placeRegexWindow();
  shared.regexWin.showInactive();
  dlog('regex rapida: menu aberto', { itens: items.length });
  regexState.visible = true;
  regexState.shownAt = Date.now();
  stopOutsideWatch?.();
  stopOutsideWatch = watchClickOutside(
    () => shared.regexWin,
    () => {
      dlog('regex rapida: menu fechou sozinho', { motivo: 'clique fora' });
      closeRegexMenu();
    },
  );
  for (const k of REGEX_KEYS) {
    const send = () => overlays.send(shared.regexWin, 'regex:key', k);
    try {
      globalShortcut.register(k, REPEAT_KEYS.has(k) ? send : pressGuard.oncePerPress(k, send));
    } catch {
      /* key already taken */
    }
  }
  if (!escHandledByGuide()) {
    try {
      escBound = globalShortcut.register('Escape', closeRegexMenu) || escBound;
    } catch {
      /* key already taken */
    }
  }
}

function closeRegexMenu() {
  if (!regexState.visible) return;
  regexState.visible = false;
  stopOutsideWatch?.();
  stopOutsideWatch = null;
  const keys = escBound ? [...REGEX_KEYS, 'Escape'] : REGEX_KEYS;
  escBound = false;
  pressGuard.reset();
  for (const k of keys) {
    try {
      globalShortcut.unregister(k);
    } catch {
      /* ignore */
    }
  }
  shared.regexWin?.hide();
}

// Tested in game: 15 ms before Ctrl+F, 45 ms before Ctrl+V.
const PASTE_WAIT_BEFORE_FIND = 15;

const PASTE_WAIT_BEFORE_PASTE = 45;
const PICK_GAP_MS = 800;

let picking = false;
let lastPickAt = 0;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function pickRegex(id, variantIndex) {
  const item = regexItems().find((s) => s.id === String(id));
  if (!item) return;
  if (picking || Date.now() - lastPickAt < PICK_GAP_MS) return dlog('regex rapida: escolha ignorada', { motivo: 'seguida' });
  picking = true;
  lastPickAt = Date.now();
  try {
    await pasteChoice(item, variantIndex);
  } finally {
    picking = false;
  }
}

async function pasteChoice(item, variantIndex) {
  const text = item.variants[Math.max(0, Math.min(item.variants.length - 1, Number(variantIndex) || 0))];
  const q = shared.config?.regex?.quick || {};
  shared.suppressClipUntil = Date.now() + 2000;
  // A chat message sent just before must not put the old clipboard back over the search.
  chat.cancelClipRestore();
  try {
    // Writing is asynchronous: paste only once the search is in the clipboard.
    await clipboard.writeText(text);
  } catch (err) {
    dlog('regex rapida erro', String(err && err.message ? err.message : err));
    return;
  }
  if (q.remember !== false && q.lastId !== item.id) {
    shared.config.regex = { ...(shared.config.regex || {}), quick: { ...q, lastId: item.id } };
    shared.configStore.write(shared.config);
    overlays.broadcastConfig();
  }
  if (q.closeAfter !== false) closeRegexMenu();
  dlog('regex rapida', { id: item.id });
  // Waits let the chosen key be released and the game focus the field; one player choice = Ctrl+F and Ctrl+V.
  if (!foregroundInfo().poeFocused) return;
  await sleep(PASTE_WAIT_BEFORE_FIND);
  if (!foregroundInfo().poeFocused) return dlog('regex rapida: jogo perdeu o foco antes de colar');
  sendCtrlTap(0x46);
  await sleep(PASTE_WAIT_BEFORE_PASTE);
  if (!foregroundInfo().poeFocused) return dlog('regex rapida: jogo perdeu o foco antes de colar');
  sendCtrlTap(0x56);
}

function registerRegexIpc() {
  ipcMain.on('regex:pick', (_e, id, variant) => {
    pickRegex(id, variant).catch((err) => dlog('regex rapida erro', String(err?.message || err)));
  });
  ipcMain.on('regex:close', () => closeRegexMenu());
  ipcMain.on('regex:size', (_e, height) => {
    regexState.height = Math.max(80, Math.min(900, Math.ceil(Number(height) || 400)));
    if (shared.regexWin && regexState.visible) placeRegexWindow();
  });
}

function isRegexOpen() {
  return regexState.visible;
}

function regexOpenMs() {
  return Date.now() - regexState.shownAt;
}

function markRegexShown() {
  regexState.visible = true;
  regexState.shownAt = Date.now();
}

Object.assign(exports, { createRegexWindow, isRegexOpen, regexOpenMs, markRegexShown, closeRegexMenu, openRegexMenu, regexItems, registerRegexIpc });
