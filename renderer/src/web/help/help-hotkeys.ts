import type { HotkeyId } from '../ui/hotkey-state';

// The five keys people ask about most (big cards on the Help start page).
export const TOP_HOTKEYS: HotkeyId[] = ['priceCheck', 'omnikey', 'regexMenu', 'toggleHud', 'passiveTree'];

export interface HotkeyMoment {
  id: string;
  keys: HotkeyId[];
  // Read inside an open overlay: one key, no modifiers.
  single?: true;
}

// Grouped by when the player uses them; every key of the config appears once (scripts/test-help.mjs).
export const HOTKEY_MOMENTS: HotkeyMoment[] = [
  { id: 'items', keys: ['priceCheck', 'priceLocked', 'omnikey', 'pobCompare', 'regexMenu', 'macroMenu', 'hideout'] },
  { id: 'campaign', keys: ['toggleHud', 'openGuide', 'guideHold', 'zoneLayouts', 'next', 'prev', 'pause'] },
  { id: 'build', keys: ['passiveTree', 'followBuild', 'runeshape'] },
  { id: 'trade', keys: ['stashPrices', 'liveSearch'] },
  {
    id: 'overlay',
    single: true,
    keys: ['gemSetPrev', 'gemSetNext', 'treePrev', 'treeNext', 'treeZoomIn', 'treeZoomOut', 'treeUp', 'treeDown', 'treeLeft', 'treeRight'],
  },
];

// Windows reports a refused key the way Electron names it; the config may differ in case.
export function hasConflict(key: string, conflicts: readonly string[]): boolean {
  const k = key.toLowerCase();
  return !!k && conflicts.some((c) => c.toLowerCase() === k);
}
