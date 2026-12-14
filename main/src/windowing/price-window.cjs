'use strict';
const { BrowserWindow, screen, ipcMain } = require('electron');
const { modifiersOf, foregroundInfo, foregroundHandle, copyItemForPrice, copyItemAfterRelease, cancelCopyAfterRelease, copyDeadline, COPY_WAIT_MS, restoreForeground, isKeyDown } = require('../app/win32.cjs');
const shared = require('../app/shared.cjs');
const { DRAG_MS, PRELOAD } = require('../app/constants.cjs');
const { dlog } = require('../app/debug-log.cjs');
const { priceWidth, applyZoom, priceZoom } = require('./zoom.cjs');
const clipboardWatch = require('../shortcuts/clipboard-watch.cjs');
const itemWindow = require('./item-window.cjs');
const overlays = require('./overlays.cjs');
const priceTipWindow = require('./price-tip.cjs');
const { dropFocusable } = require('./overlay-show.cjs');

const priceState = { visible: false, locked: false, engaged: false, holdMods: [], anchor: { x: 0, y: 0 }, shownAt: 0, height: 400, pending: null, lastKey: 0, prevFg: null, gameHwnd: null, guardUntil: 0, pinned: false, moved: null };
let priceWatch = null;
let pricePoll = null;

function createPriceWindow() {
  shared.priceWin = new BrowserWindow({
    width: priceWidth(),
    height: priceState.height,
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
  shared.priceWin.setAlwaysOnTop(true, 'screen-saver');
  shared.priceWin.on('blur', () => {
    dropFocusable(shared.priceWin);
  });
  shared.priceWin.loadURL(overlays.overlayUrl('price', 'price'));
  shared.priceWin.webContents.on('did-finish-load', () => applyZoom(shared.priceWin));
  shared.priceWin.on('closed', () => (shared.priceWin = null));
  // A crashed page leaves an invisible window that never shows a price: drop it so the next check builds a new one.
  shared.priceWin.webContents.on('render-process-gone', (_e, details) => {
    dlog('preço: janela travou, será recriada', { motivo: String(details?.reason || '') });
    priceState.visible = false;
    stopPriceWatch();
    if (shared.priceWin && !shared.priceWin.isDestroyed()) shared.priceWin.destroy();
  });
}

// Next to the game's side panel, opposite the cursor; the game panel is 986/1600 of the screen height.
function placePriceWindow() {
  if (!shared.priceWin) return;
  const c = priceState.anchor;
  const { bounds } = screen.getDisplayNearestPoint(c);
  const w = priceWidth();
  const h = Math.min(priceState.height, bounds.height - 12);
  const panel = Math.round(bounds.height * (986 / 1600));
  const x = c.x - bounds.x > bounds.width / 2 ? bounds.x + bounds.width - panel - w : bounds.x + panel;
  const y = bounds.y + 6;
  if (priceState.moved) {
    const m = priceState.moved;
    const d = screen.getDisplayNearestPoint({ x: m.x, y: m.y }).bounds;
    const mh = Math.min(priceState.height, d.height - 12);
    return shared.priceWin.setBounds({ x: Math.round(Math.min(Math.max(d.x, m.x), d.x + d.width - w)), y: Math.round(Math.min(Math.max(d.y, m.y), d.y + d.height - mh)), width: w, height: mh });
  }
  shared.priceWin.setBounds({ x: Math.round(Math.max(bounds.x, x)), y, width: w, height: h });
}

let priceDragTimer = null;

function endPriceDrag() {
  if (!priceDragTimer) return;
  clearInterval(priceDragTimer);
  priceDragTimer = null;
}

let priceBooting = false;
let pendingPrice = null;

function showPrice(text, locked) {
  if (shared.priceWin && shared.priceWin.__ready) return doShowPrice(text, locked);
  pendingPrice = { text, locked };
  if (priceBooting) return;
  priceBooting = true;
  void (async () => {
    try {
      if (!shared.priceWin) createPriceWindow();
      const ready = await overlays.whenOverlayReady(shared.priceWin, 'app-price-check');
      if (!ready) dlog('preço: janela não ficou pronta a tempo');
      else if (pendingPrice) doShowPrice(pendingPrice.text, pendingPrice.locked);
    } catch (err) {
      dlog('erro ao abrir a checagem de preço', String(err?.message || err));
    } finally {
      priceBooting = false;
      pendingPrice = null;
    }
  })();
}

function doShowPrice(text, locked) {
  if (!shared.priceWin) return;
  if (!shared.priceTipWin) priceTipWindow.createPriceTipWindow();
  itemWindow.hideItem();
  priceState.anchor = screen.getCursorScreenPoint();
  priceState.shownAt = Date.now();
  priceState.visible = true;
  priceState.locked = !!locked;
  priceState.engaged = false;
  priceState.guardUntil = Date.now() + 1500;
  priceState.pinned = false;
  priceState.moved = null;
  endPriceDrag();
  priceState.holdMods = modifiersOf(locked ? shared.config?.hotkeys?.priceLocked : shared.config?.hotkeys?.priceCheck);
  startPriceWatch();
  overlays.send(shared.priceWin, 'price:show', { text, locked: !!locked });
  placePriceWindow();
  shared.priceWin.showInactive();
}

function hidePrice() {
  endPriceDrag();
  if (!shared.priceWin || !priceState.visible) return;
  priceState.visible = false;
  stopPriceWatch();
  priceTipWindow.hidePriceTip();
  // Hiding a focused window does not hand focus back to the game, and hotkeys only work with the game in front.
  const hadFocus = shared.priceWin.isFocused();
  const back = priceState.prevFg || priceState.gameHwnd;
  priceState.prevFg = null;
  if (hadFocus && back) restoreForeground(back);
  // Hidden first: made unfocusable while visible, the window would hand the foreground to the taskbar.
  shared.priceWin.hide();
  dropFocusable(shared.priceWin);
}

// "auto-close" closes when the mouse moves away (holding Ctrl keeps it); "no auto-close" stays until Esc, × or a click outside.
function startPriceCheck(locked) {
  const now = Date.now();
  // Auto-repeat and a press right after opening are ignored; a new press while waiting copies again and restarts the wait.
  const busy = now - priceState.lastKey < 350 ? 'repetida' : !priceState.pending && priceState.visible && now - priceState.shownAt < 1200 ? 'recém-aberta' : '';
  if (busy) {
    dlog('preço: tecla ignorada', { motivo: busy });
    return;
  }
  dlog('preço: tecla', { locked: !!locked, deNovo: !!priceState.pending });
  priceState.lastKey = now;
  const fg = foregroundInfo();
  const ours = !!shared.priceWin && !shared.priceWin.isDestroyed() && shared.priceWin.isFocused();
  if (!fg.poeFocused && !ours) {
    dlog('preço: atalho ignorado (jogo sem foco)', { cls: fg.className || '' });
    return;
  }
  if (priceState.visible && priceState.locked && locked) {
    hidePrice();
    return;
  }
  // From our own window only the close above applies: the copy keys would go to us, not the game.
  if (!fg.poeFocused) return;
  // If something steals the game's focus right after the window opens, focus goes back.
  priceState.gameHwnd = foregroundHandle();
  const accel = locked ? shared.config?.hotkeys?.priceLocked : shared.config?.hotkeys?.priceCheck;
  priceState.pending = { locked, since: now, until: now + COPY_WAIT_MS };
  // With Shift in the hotkey the game only copies once the chord is let go (same as compare).
  if (modifiersOf(accel).includes('shift')) {
    priceState.copyId = copyItemAfterRelease(
      accel,
      () => {
        if (priceState.pending) priceState.pending = { ...priceState.pending, until: Date.now() + COPY_WAIT_MS };
      },
      () => foregroundInfo().poeFocused,
    );
  } else {
    priceState.copyId = -1;
    copyItemForPrice(accel || '', (r) => dlog('preço: cópia enviada', { segurando: r.held, soltouCedo: r.early }));
  }
  if (pricePoll) clearInterval(pricePoll);
  pricePoll = setInterval(() => {
    // Keys still held: the game may only copy when they are let go, so the wait goes on.
    if (priceState.pending) priceState.pending = { ...priceState.pending, until: copyDeadline(priceState.pending, accel || '') };
    if (!priceState.pending || Date.now() > priceState.pending.until) {
      if (priceState.pending) dlog('preço: o jogo não copiou o item a tempo', { locked: priceState.pending.locked });
      cancelCopyAfterRelease(priceState.copyId ?? -1);
      clearInterval(pricePoll);
      pricePoll = null;
      priceState.pending = null;
      return;
    }
    void clipboardWatch.clipboardTick();
  }, 40);
}

function startPriceWatch() {
  if (priceWatch) return;
  priceWatch = setInterval(priceTick, 60);
}

function stopPriceWatch() {
  if (priceWatch) clearInterval(priceWatch);
  priceWatch = null;
}

let priceKeyWasDown = false;

function priceTick() {
  if (!priceState.visible || !shared.priceWin || shared.priceWin.isDestroyed()) return stopPriceWatch();
  const p = screen.getCursorScreenPoint();
  const b = shared.priceWin.getBounds();
  const inside = p.x >= b.x && p.x <= b.x + b.width && p.y >= b.y && p.y <= b.y + b.height;
  const age = Date.now() - priceState.shownAt;
  // Safety net: the price window must never take the game's focus.
  if (Date.now() < priceState.guardUntil && priceState.gameHwnd && !shared.priceWin.isFocused() && !foregroundInfo().poeFocused) restoreForeground(priceState.gameHwnd);
  const click = isKeyDown(0x01);
  // Pinned (for screenshots): only ×, Esc or unpinning close it.
  if (priceState.pinned) {
    priceKeyWasDown = click;
    return;
  }
  if (click && !priceKeyWasDown && !inside && age > 500 && !shared.priceWin.isFocused()) {
    priceKeyWasDown = true;
    return hidePrice();
  }
  priceKeyWasDown = click;
  if (priceState.locked) return;
  if (inside) {
    priceState.engaged = true;
    return;
  }
  const holding = priceState.holdMods.some((m) => isKeyDown(m === 'ctrl' ? 0x11 : m === 'alt' ? 0x12 : 0x10));
  if (holding || age < 600) return;
  // Before entering the window, distance is measured to the item spot; afterwards, to the window itself.
  const margin = Math.round(40 * priceZoom());
  let dist;
  if (priceState.engaged) {
    const dx = Math.max(b.x - p.x, 0, p.x - (b.x + b.width));
    const dy = Math.max(b.y - p.y, 0, p.y - (b.y + b.height));
    dist = Math.hypot(dx, dy);
  } else {
    dist = Math.hypot(p.x - priceState.anchor.x, p.y - priceState.anchor.y);
  }
  if (dist > margin) hidePrice();
}

function registerPriceIpc() {
  ipcMain.on('price:size', (_e, height) => {
    priceState.height = Math.max(120, Math.min(1600, Math.round((Number(height) || 400) * priceZoom())));
    if (priceState.visible) placePriceWindow();
  });
  ipcMain.on('price:close', () => hidePrice());
  ipcMain.on('price:drag-start', () => {
    if (!shared.priceWin || shared.priceWin.isDestroyed() || !priceState.visible) return;
    endPriceDrag();
    priceTipWindow.hidePriceTip();
    const cur = screen.getCursorScreenPoint();
    const b0 = shared.priceWin.getBounds();
    const off = { x: cur.x - b0.x, y: cur.y - b0.y };
    let lx = null;
    let ly = null;
    const t0 = Date.now();
    priceDragTimer = setInterval(() => {
      if (!shared.priceWin || shared.priceWin.isDestroyed() || !priceState.visible) return endPriceDrag();
      if (Date.now() - t0 > 250 && !isKeyDown(0x01)) return endPriceDrag();
      const p = screen.getCursorScreenPoint();
      const x = p.x - off.x;
      const y = p.y - off.y;
      if (x === lx && y === ly) return;
      lx = x;
      ly = y;
      if (!priceState.moved && Math.hypot(p.x - cur.x, p.y - cur.y) < 4) return;
      priceState.moved = { x, y };
      priceState.engaged = true;
      const w = shared.priceWin.getBounds();
      shared.priceWin.setBounds({ x: Math.round(x), y: Math.round(y), width: w.width, height: w.height });
    }, DRAG_MS);
  });
  ipcMain.on('price:drag-end', () => endPriceDrag());
  ipcMain.on('price:pin', (_e, on) => {
    priceState.pinned = !!on;
  });
  ipcMain.on('price:focus', () => {
    // Only when the player clicks a number field: the window becomes focusable to receive the keyboard.
    if (!shared.priceWin || shared.priceWin.isDestroyed() || !priceState.visible) return;
    priceState.engaged = true;
    if (!shared.priceWin.isFocused()) priceState.prevFg = foregroundHandle();
    shared.priceWin.setFocusable(true);
    shared.priceWin.focus();
  });
  ipcMain.on('price:blur', () => {
    if (!shared.priceWin || shared.priceWin.isDestroyed()) return;
    const had = shared.priceWin.isFocused();
    const back = priceState.prevFg || (had ? priceState.gameHwnd : null);
    priceState.prevFg = null;
    // Otherwise hotkeys only return after a click on the game; blur() would hand focus to whatever window is next.
    const ok = !!back && restoreForeground(back);
    if (had && !ok) shared.priceWin.blur();
    dropFocusable(shared.priceWin);
    priceState.guardUntil = Date.now() + 1500;
  });
}

function isPriceVisible() {
  return priceState.visible;
}

function hasPendingPrice() {
  return !!priceState.pending;
}

function priceRequested() {
  return !!priceState.pending && Date.now() < priceState.pending.until;
}

function priceRequestAge() {
  return priceRequested() ? Date.now() - priceState.pending.since : -1;
}

function takePendingPrice() {
  const pend = priceState.pending;
  priceState.pending = null;
  return pend;
}

Object.assign(exports, { createPriceWindow, isPriceVisible, hasPendingPrice, priceRequested, priceRequestAge, takePendingPrice, hidePrice, showPrice, startPriceCheck, registerPriceIpc });
