'use strict';
const { BrowserWindow, app, shell } = require('electron');
const { foregroundInfo } = require('../app/win32.cjs');
const shared = require('../app/shared.cjs');
const { PRELOAD } = require('../app/constants.cjs');
const { appZoom } = require('./zoom.cjs');
const gameFocus = require('../shortcuts/game-focus.cjs');
const overlays = require('./overlays.cjs');
const splashWindow = require('./splash-window.cjs');

function showMainOverGame() {
  if (!shared.mainWin) return;
  gameFocus.rememberGame();
  shared.overGame = true;
  overGameAt = Date.now();
  shared.mainWin.setAlwaysOnTop(true, 'screen-saver');
  if (shared.mainWin.isMinimized()) shared.mainWin.restore();
  shared.mainWin.show();
  shared.mainWin.focus();
  shared.mainWin.moveTop();
}

function showMain() {
  if (!shared.mainWin) return;
  gameFocus.rememberGame();
  if (shared.mainWin.isMinimized()) shared.mainWin.restore();
  shared.mainWin.show();
  shared.mainWin.focus();
}

function hideMain() {
  if (!shared.mainWin || shared.mainWin.isDestroyed()) return;
  shared.overGame = false;
  shared.keyCapture = false;
  // Focus goes back first, while the Guide is still in front (Windows refuses it more often once hidden).
  gameFocus.giveBackToGame();
  shared.mainWin.setAlwaysOnTop(false);
  shared.mainWin.hide();
}

let overGameAt = 0;

function createMainWindow() {
  shared.mainWin = new BrowserWindow({
    width: 1320,
    height: 820,
    minWidth: 1200,
    minHeight: 680,
    show: false,
    backgroundColor: '#181613',
    title: 'Guia do Exilado',
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#00000000', symbolColor: '#c9a27a', height: 40 },
    webPreferences: {
      preload: PRELOAD,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false, // the timer runs in this window
    },
  });
  shared.mainWin.loadURL(overlays.rendererUrl('campanha'));
  // Old zoom stored in the profile: the main window stays at 100%.
  shared.mainWin.webContents.on('did-finish-load', () => {
    shared.mainWin?.webContents.setZoomFactor(appZoom());
    splashWindow.finishSplash();
  });
  shared.mainWin.once('ready-to-show', () => {
    if (shared.config?.window?.startMinimized === true && !process.env.GDE_SNAPSHOT_DIR) return;
    if (foregroundInfo().poeFocused) shared.mainWin.showInactive();
    else shared.mainWin.show();
  });
  // Ignores the ESC still held since opening (and its auto-repeat).
  // A reload or a crashed page never sends the field's blur.
  const dropKeyCapture = () => (shared.keyCapture = false);
  shared.mainWin.webContents.on('did-start-navigation', (e) => {
    if (e.isMainFrame && !e.isSameDocument) dropKeyCapture();
  });
  shared.mainWin.webContents.on('render-process-gone', dropKeyCapture);
  shared.mainWin.webContents.on('before-input-event', (ev, input) => {
    if (input.key !== 'Escape' || input.type !== 'keyDown' || !shared.overGame) return;
    if (shared.escHeld || shared.keyCapture || input.isAutoRepeat || Date.now() - overGameAt < 400) return;
    ev.preventDefault();
    hideMain();
  });
  shared.mainWin.on('close', (ev) => {
    if (shared.quitting || process.env.GDE_SNAPSHOT_DIR) return;
    ev.preventDefault();
    hideMain();
  });
  shared.mainWin.on('minimize', () => gameFocus.giveBackToGame());
  shared.mainWin.on('focus', () => gameFocus.noteMainFocused());
  shared.mainWin.on('blur', () => {
    if (!shared.overGame) return;
    // Right after opening (ESC still held) the game may pull focus back: take it again.
    if (shared.escHeld || Date.now() - overGameAt < 800) {
      setTimeout(() => {
        if (shared.overGame && shared.mainWin && !shared.mainWin.isFocused()) shared.mainWin.focus();
      }, 30);
      return;
    }
    shared.overGame = false;
    shared.mainWin.setAlwaysOnTop(false);
    gameFocus.forgetGame();
    setTimeout(() => {
      if (!shared.overGame && foregroundInfo().poeFocused) shared.mainWin?.hide();
    }, 50);
  });
  shared.mainWin.on('closed', () => {
    shared.mainWin = null;
    app.quit();
  });
  shared.mainWin.webContents.setWindowOpenHandler(({ url }) => {
    if (typeof url === 'string' && /^https:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
}

Object.assign(exports, { showMainOverGame, showMain, hideMain, createMainWindow });
