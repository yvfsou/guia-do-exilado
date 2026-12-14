'use strict';
const path = require('node:path');
const { app, ipcMain, clipboard, shell } = require('electron');
const fs = require('node:fs');
const shared = require('./shared.cjs');
const { tr } = require('./lang.cjs');
const { itemLogFile } = require('./item-log.cjs');
const { applyZoom, hudSize, appZoom } = require('../windowing/zoom.cjs');
const logSession = require('../host-files/log-session.cjs');
const obsMirror = require('../server/obs-mirror.cjs');
const clipboardWatch = require('../shortcuts/clipboard-watch.cjs');
const gameFocus = require('../shortcuts/game-focus.cjs');
const hotkeys = require('../shortcuts/hotkeys.cjs');
const hudWindow = require('../windowing/hud-window.cjs');
const overlays = require('../windowing/overlays.cjs');
const trayMenu = require('../windowing/tray.cjs');
const widgets = require('../windowing/widgets.cjs');
const layoutWindow = require('../windowing/layout-window.cjs');
// --- slot: gems ---
const gemsWindow = require('../windowing/gems-window.cjs');

// --- slot: tree ---
const treeWindow = require('../windowing/tree-window.cjs');

// --- slot: stash ---
const stashWindow = require('../windowing/stash-window.cjs');

// --- slot: runes ---
const runesWindow = require('../windowing/runes-window.cjs');

// --- slot: follow ---
const followWindow = require('../windowing/follow-window.cjs');

// --- slot: live ---
const liveWindow = require('../windowing/live-window.cjs');

// --- slot: anoints ---
const anointsIpc = require('../anoints/anoints-ipc.cjs');

function exportsDir() {
  return path.join(app.getPath('documents'), 'Guia do Exilado');
}

function registerAppIpc() {
  ipcMain.handle('config:get', () => shared.config);
  ipcMain.handle('config:set', (e, next) => {
    const prev = shared.config;
    if (!next || typeof next !== 'object' || Array.isArray(next)) return false;
    // The HUD position is saved by the main process on drag end; the UI's copy must not restore the old one.
    if (prev?.hud?.pos && next.hud && typeof next.hud === 'object') {
      next.hud = { ...next.hud, pos: prev.hud.pos, posH: prev.hud.posH, posW: prev.hud.posW, posV: prev.hud.posV };
    }
    if (next.layouts && typeof next.layouts === 'object') next.layouts = { ...next.layouts, pos: prev?.layouts?.pos ?? null, pinned: prev?.layouts?.pinned === true };
    // --- slot: gems ---
    if (next.gems && typeof next.gems === 'object') next.gems = { ...next.gems, pos: prev?.gems?.pos ?? null, pinned: prev?.gems?.pinned === true };

    // --- slot: tree ---
    if (next.tree && typeof next.tree === 'object') next.tree = { ...next.tree, pos: prev?.tree?.pos ?? null, scale: prev?.tree?.scale ?? 1, pinned: prev?.tree?.pinned === true };

    // --- slot: stash ---

    // --- slot: runes ---
    if (next.runes && typeof next.runes === 'object') next.runes = { ...next.runes, pos: prev?.runes?.pos ?? null, pinned: prev?.runes?.pinned === true };

    // --- slot: follow ---
    if (next.follow && typeof next.follow === 'object') next.follow = { ...next.follow, activeId: prev?.follow?.activeId ?? '', pos: prev?.follow?.pos ?? null, pinned: prev?.follow?.pinned === true };

    // --- slot: live ---
    if (next.live && typeof next.live === 'object') next.live = { ...next.live, pos: prev?.live?.pos ?? null, pinned: prev?.live?.pinned === true };

    // --- slot: anoints ---
    // A save built just before the omnikey count arrived keeps the new count.
    if (next.anoints && typeof next.anoints === 'object' && anointsIpc.staleStock(next.anoints.stock)) {
      next.anoints = { ...next.anoints, stock: prev?.anoints?.stock ?? {} };
    }

    shared.config = next;
    shared.configStore.write(shared.config);
    if (prev?.ui?.lang !== shared.config?.ui?.lang) trayMenu.applyLang();
    if (prev?.log?.file !== shared.config?.log?.file || prev?.log?.character !== shared.config?.log?.character) void logSession.startWatcher();
    const switched = ['price', 'pob', 'layouts', 'gems', 'tree', 'stash', 'runes', 'follow'].some((k) => prev?.[k]?.enabled !== shared.config?.[k]?.enabled);
    if (switched || JSON.stringify(prev?.hotkeys) !== JSON.stringify(shared.config?.hotkeys) || prev?.itemInfo?.omnikey !== shared.config?.itemInfo?.omnikey) hotkeys.registerHotkeys();
    clipboardWatch.startClipboardWatch();
    const layoutChanged = (prev?.hud?.layout || 'panel') !== (shared.config?.hud?.layout || 'panel');
    if (layoutChanged || prev?.hud?.scale !== shared.config?.hud?.scale || JSON.stringify(prev?.hud?.sizes) !== JSON.stringify(shared.config?.hud?.sizes)) {
      for (const w of overlays.overlayWindows()) applyZoom(w);
      widgets.resizeWidgets();
      layoutWindow.resizeLayoutWindow();
      // --- slot: gems ---
      gemsWindow.resizeGemsWindow();

      // --- slot: tree ---
      treeWindow.resizeTreeWindow();

      // --- slot: stash ---
      stashWindow.resizeStashWindow();

      // --- slot: runes ---
      runesWindow.resizeRunesWindow();

      // --- slot: follow ---
      followWindow.resizeFollowWindow();

      // --- slot: live ---
      liveWindow.resizeLiveWindow();

      if (shared.hudWin) {
        const b = shared.hudWin.getBounds();
        const size = hudSize();
        // Keep the HUD centered on a layout change and inside the screen.
        const x = hudWindow.clampHudX(layoutChanged ? b.x + Math.round((b.width - size.width) / 2) : b.x, size.width, b);
        shared.hudWin.setBounds({ x, y: b.y + b.height - size.height, ...size });
        hudWindow.saveHudPosition();
      }
    }
    obsMirror.syncObsServer(prev);
    if (prev?.ui?.appScale !== shared.config?.ui?.appScale && shared.mainWin && !shared.mainWin.isDestroyed()) shared.mainWin.webContents.setZoomFactor(appZoom());
    hudWindow.applyHudLock();
    shared.lastEnvKey = '';
    gameFocus.pollEnv();
    overlays.broadcastConfig(e.sender);
    return true;
  });
  ipcMain.handle('state:get', () => shared.stateStore.read());
  ipcMain.handle('state:set', (_e, data) => {
    return shared.stateStore.write(data);
  });
  ipcMain.on('env:key-capture', (e, on) => {
    if (e.sender === shared.mainWin?.webContents) shared.keyCapture = on === true;
  });
  ipcMain.handle('clipboard:write', async (_e, text) => {
    await clipboard.writeText(String(text ?? ''));
    return true;
  });
  ipcMain.handle('export:save', (_e, { fileName, content }) => {
    const dir = exportsDir();
    fs.mkdirSync(dir, { recursive: true });
    let safe = String(fileName || 'campanhas-poe2.csv').replace(/[\\/:*?"<>|]/g, '_').replace(/^\.+/, '');
    if (!/\.(csv|json)$/i.test(safe) || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(safe)) safe = 'campanhas-poe2.csv';
    const file = path.join(dir, safe);
    if (path.dirname(file) !== dir) throw new Error(tr('Nome de arquivo inválido', 'Invalid file name'));
    // BOM only for CSV, so Excel opens it as UTF-8; JSON readers reject it.
    const bom = /\.csv$/i.test(safe) ? '\ufeff' : '';
    fs.writeFileSync(file, bom + String(content ?? ''), 'utf8');
    return file;
  });
  ipcMain.handle('shell:openExports', () => {
    fs.mkdirSync(exportsDir(), { recursive: true });
    return shell.openPath(exportsDir());
  });
  ipcMain.handle('shell:openItemLog', () => {
    const file = itemLogFile();
    if (fs.existsSync(file)) shell.showItemInFolder(file);
    else void shell.openPath(path.dirname(file));
    return true;
  });
  ipcMain.handle('shell:openExternal', (_e, url) => {
    if (typeof url === 'string' && /^https:\/\//.test(url)) shell.openExternal(url);
    return true;
  });
  ipcMain.handle('channel:get', () => shared.channel?.status ?? null);
  ipcMain.handle('channel:refresh', () => shared.channel?.check());
  ipcMain.handle('update:get', () => shared.updater?.status ?? null);
  ipcMain.handle('update:check', () => shared.updater?.check());
  ipcMain.handle('update:install', () => shared.updater?.install());
}

Object.assign(exports, { registerAppIpc });
