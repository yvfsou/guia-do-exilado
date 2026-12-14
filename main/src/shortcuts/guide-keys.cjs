'use strict';
const shared = require('../app/shared.cjs');

const DEFAULT_HOLD = 'Escape';
// Off by default: the Guide opens by holding ESC.
const DEFAULT_OPEN = '';

function hotkeyOf(name, fallback) {
  const hk = shared.config?.hotkeys;
  const k = hk && typeof hk === 'object' && !Array.isArray(hk) ? hk[name] : undefined;
  return typeof k === 'string' ? k.trim() : fallback;
}

// '' = the player turned that way of opening the Guide off.
const guideHoldKey = () => hotkeyOf('guideHold', DEFAULT_HOLD);
const openGuideKey = () => hotkeyOf('openGuide', DEFAULT_OPEN);

const hasModifier = (accel) => String(accel).split('+').length > 1;

// The quick tap of the hold key closes our overlays; with another hold key (or the option off) ESC is free for the game.
function escHandledByGuide() {
  return shared.config?.window?.escMenu !== false && guideHoldKey().toLowerCase() === 'escape';
}

module.exports = { guideHoldKey, openGuideKey, hasModifier, escHandledByGuide, DEFAULT_HOLD, DEFAULT_OPEN };
