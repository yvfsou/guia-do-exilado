'use strict';
const { BrowserWindow, screen, globalShortcut, ipcMain } = require('electron');
const { foregroundInfo } = require('../app/win32.cjs');
const shared = require('../app/shared.cjs');
const { escHandledByGuide } = require('../shortcuts/guide-keys.cjs');
const { dlog } = require('../app/debug-log.cjs');
const { PRELOAD } = require('../app/constants.cjs');
const { macroWidth, applyZoom, overlayZoom } = require('./zoom.cjs');
const chat = require('../shortcuts/chat.cjs');
const { watchClickOutside } = require('./click-outside.cjs');
const overlays = require('./overlays.cjs');
const regexMenu = require('./regex-menu.cjs');

const macroState = { visible: false, shownAt: 0, height: 300 };
const MACRO_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

function macroItems() {
  return Array.isArray(shared.config?.macros?.items) ? shared.config.macros.items.filter((m) => m && m.command).slice(0, 9) : [];
}

function createMacroWindow() {
  shared.macroWin = new BrowserWindow({
    width: macroWidth(),
    height: macroState.height,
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
  shared.macroWin.setAlwaysOnTop(true, 'screen-saver');
  // Own origin: Chromium zoom is per origin, and the menu's smaller zoom would shrink the HUD.
  shared.macroWin.loadURL(overlays.overlayUrl('macros', 'macros'));
  shared.macroWin.webContents.on('did-finish-load', () => applyZoom(shared.macroWin));
  shared.macroWin.on('closed', () => (shared.macroWin = null));
}

function placeMacroWindow() {
  const c = screen.getCursorScreenPoint();
  const { bounds } = screen.getDisplayNearestPoint(c);
  const h = Math.min(macroState.height, bounds.height - 20);
  const x = Math.max(bounds.x + 10, Math.min(c.x - Math.round(macroWidth() / 2), bounds.x + bounds.width - macroWidth() - 10));
  const y = Math.max(bounds.y + 10, Math.min(c.y - Math.round(h / 2), bounds.y + bounds.height - h - 10));
  shared.macroWin.setBounds({ x, y, width: macroWidth(), height: h });
}

let macroBooting = false;
// Only with the app's ESC turned off; otherwise the global ESC closes the menu.
let escBound = false;
let stopOutsideWatch = null;

async function openMacroMenu() {
  // Logged so a "nothing happened" report can be told apart from a key that never reached the app.
  if (macroBooting) return dlog('macros: tecla ignorada', { motivo: 'abrindo' });
  if (!foregroundInfo().poeFocused) return dlog('macros: tecla ignorada', { motivo: 'jogo sem foco' });
  const items = macroItems();
  if (!items.length) return dlog('macros: tecla ignorada', { motivo: 'nenhuma macro' });
  if (!shared.macroWin || !shared.macroWin.__ready) {
    macroBooting = true;
    let ok = false;
    try {
      if (!shared.macroWin) createMacroWindow();
      ok = await overlays.whenOverlayReady(shared.macroWin, '.menu');
    } finally {
      macroBooting = false;
    }
    if (!ok || !shared.macroWin || !foregroundInfo().poeFocused) return dlog('macros: menu não abriu', { pronto: ok });
  }
  // Both menus use the number keys: only one can be open.
  regexMenu.closeRegexMenu();
  overlays.send(shared.macroWin, 'macros:show', items);
  placeMacroWindow();
  shared.macroWin.showInactive();
  dlog('macros: menu aberto', { itens: items.length });
  macroState.visible = true;
  macroState.shownAt = Date.now();
  stopOutsideWatch?.();
  stopOutsideWatch = watchClickOutside(
    () => shared.macroWin,
    () => {
      dlog('macros: menu fechou sozinho', { motivo: 'clique fora' });
      closeMacroMenu();
    },
  );
  MACRO_KEYS.forEach((k, i) => {
    try {
      globalShortcut.register(k, () => runMacro(i).catch((err) => dlog('macro: erro', { msg: err.message })));
    } catch {
      /* key already taken */
    }
  });
  if (!escHandledByGuide()) {
    try {
      escBound = globalShortcut.register('Escape', closeMacroMenu) || escBound;
    } catch {
      /* key already taken */
    }
  }
}

function closeMacroMenu() {
  if (!macroState.visible) return;
  macroState.visible = false;
  stopOutsideWatch?.();
  stopOutsideWatch = null;
  const keys = escBound ? [...MACRO_KEYS, 'Escape'] : MACRO_KEYS;
  escBound = false;
  for (const k of keys) {
    try {
      globalShortcut.unregister(k);
    } catch {
      /* ignore */
    }
  }
  shared.macroWin?.hide();
}

async function runMacro(index) {
  // A double click arrives after the menu closed: one choice = one message.
  if (!macroState.visible) return;
  const item = macroItems()[index];
  closeMacroMenu();
  if (item) await chat.sendChatCommand(item.command);
}

function registerMacroIpc() {
  ipcMain.on('macros:run', (_e, index) => runMacro(Number(index)).catch((err) => dlog('macro: erro', { msg: err.message })));
  ipcMain.on('macros:close', () => closeMacroMenu());
  ipcMain.on('macros:size', (_e, height) => {
    macroState.height = Math.max(60, Math.min(1200, Math.round((Number(height) || 300) * overlayZoom())));
    if (macroState.visible) placeMacroWindow();
  });
}

function isMacroOpen() {
  return macroState.visible;
}

function macroOpenMs() {
  return Date.now() - macroState.shownAt;
}

function markMacroShown() {
  macroState.visible = true;
  macroState.shownAt = Date.now();
}

Object.assign(exports, { macroItems, createMacroWindow, isMacroOpen, macroOpenMs, markMacroShown, closeMacroMenu, openMacroMenu, placeMacroWindow, registerMacroIpc });
