// Usage: node --no-warnings scripts/test-hotkeys-config.mjs
// Hotkeys: the settings field (what can be saved), swaps on conflict, and what main registers (hotkeys.cjs) with odd configs.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { ROOT, collector, installTsHarness, provide, requireMain, signal } from './fixtures/test-harness.mjs';

const { ok, same, throwsNot, done } = collector('atalhos');
const require = createRequire(import.meta.url);

const ConfigToken = class ConfigService {};
// What the field tells main: true while it waits for a key (ESC must not hide the Guide then).
const keyCaptures = [];
installTsHarness({
  virtual: {
    '../background/config.service': { ConfigService: ConfigToken },
    '../i18n/i18n': { TPipe: class {} },
    '../background/bridge': { bridge: { env: { keyCapture: (on) => keyCaptures.push(on) } } },
  },
  only: {
    '../background/config.service': ['ui/hotkey-field.component.ts'],
    '../i18n/i18n': ['ui/hotkey-field.component.ts'],
    '../background/bridge': ['ui/hotkey-field.component.ts'],
  },
});
const web = '../renderer/src/web/';
const { assignHotkey, hotkeyGroup } = await import(web + 'ui/hotkey-swap.ts');
const { hotkeyState } = await import(web + 'ui/hotkey-state.ts');
const { keyLabel, singleKeyName } = await import(web + 'ui/key-label.ts');
const { HotkeyFieldComponent } = await import(web + 'ui/hotkey-field.component.ts');

// Default hotkeys straight from the source (same approach as test-help.mjs).
const cfgSrc = fs.readFileSync(path.join(ROOT, 'renderer/src/web/background/config.service.ts'), 'utf8');
const DEFAULT_HOTKEYS = Object.fromEntries([...cfgSrc.match(/hotkeys: \{([^}]*)\}/)[1].matchAll(/(\w+): '([^']*)'/g)].map((m) => [m[1], m[2]]));
ok(Object.keys(DEFAULT_HOTKEYS).length > 20, 'atalhos padrão lidos do código');

// ---------- Electron accelerator rules (what globalShortcut.register accepts) ----------
const MODS = new Set(['command', 'cmd', 'control', 'ctrl', 'commandorcontrol', 'cmdorctrl', 'alt', 'option', 'altgr', 'shift', 'super', 'meta']);
const NAMED = new Set(['plus', 'space', 'tab', 'capslock', 'numlock', 'scrolllock', 'backspace', 'delete', 'insert', 'return', 'enter', 'up', 'down', 'left', 'right', 'home', 'end', 'pageup', 'pagedown', 'escape', 'esc', 'printscreen', 'numdec', 'numadd', 'numsub', 'nummult', 'numdiv']);
const validKey = (k) => /^[a-z0-9]$/.test(k) || /^f([1-9]|1\d|2[0-4])$/.test(k) || /^num[0-9]$/.test(k) || NAMED.has(k) || (k.length === 1 && ')!@#$%^&*(:;+=<,_->.?/~`{][|\\}"\''.includes(k));
function validAccelerator(accel) {
  if (typeof accel !== 'string' || !accel) return false;
  const parts = accel.split('+');
  // "Ctrl++" style: a trailing empty token stands for the plus key.
  if (accel.endsWith('++')) parts.splice(-2, 2, '+');
  const lower = parts.map((p) => p.trim().toLowerCase());
  const key = lower.at(-1);
  return lower.slice(0, -1).every((m) => MODS.has(m)) && !!key && !MODS.has(key) && validKey(key);
}
same(['Ctrl+D', 'Capslock', 'F5', 'Alt+Up', 'Ctrl+Shift+C', 'Shift+Space', '='].map(validAccelerator), [true, true, true, true, true, true, true], 'regra de teclas: válidas');
same(['', 'Ctrl+', 'Ctrl+Alt', 'Foo+Bar', 'Ctrl+Dead', 'Alt+Ç', 'Ctrl+Unidentified', 'F25'].map(validAccelerator), [false, false, false, false, false, false, false, false], 'regra de teclas: inválidas');

// ---------- Settings field (hotkey-field.component.ts) ----------
function field(name, hotkeys = DEFAULT_HOTKEYS, single = false) {
  const cfg = {
    config: signal({ hotkeys: { ...hotkeys } }),
    patch(section, values) {
      this.config.set({ ...this.config(), [section]: { ...this.config()[section], ...values } });
    },
  };
  provide(ConfigToken, cfg);
  const c = new HotkeyFieldComponent();
  c.name = () => name;
  c.single = () => single;
  return { c, cfg };
}
const ev = (key, o = {}) => {
  const e = { key, code: o.code ?? '', ctrlKey: !!o.ctrl, altKey: !!o.alt, shiftKey: !!o.shift, metaKey: false, prevented: false };
  e.preventDefault = () => (e.prevented = true);
  return e;
};
const press = (name, e, hotkeys, single) => {
  const { c, cfg } = field(name, hotkeys, single);
  c.capture(e);
  return { value: cfg.config().hotkeys[name], all: cfg.config().hotkeys, e };
};

for (const [label, e, want] of [
  ['Ctrl+q', ev('q', { ctrl: true }), 'Ctrl+Q'],
  ['Ctrl+Alt+k', ev('k', { ctrl: true, alt: true }), 'Ctrl+Alt+K'],
  ['Ctrl+Shift+a', ev('A', { ctrl: true, shift: true }), 'Ctrl+Shift+A'],
  ['F9 sem modificador', ev('F9'), 'F9'],
  ['F12 com Shift', ev('F12', { shift: true }), 'Shift+F12'],
  ['Insert', ev('Insert'), 'Insert'],
  ['Alt+seta', ev('ArrowUp', { alt: true }), 'Alt+Up'],
  ['Ctrl+espaço', ev(' ', { ctrl: true }), 'Ctrl+Space'],
  ['Caps Lock', ev('CapsLock'), 'Capslock'],
]) {
  const r = press('runeshape', e);
  same(r.value, want, `campo: ${label}`);
  ok(validAccelerator(r.value), `campo: ${label} é aceito pelo Electron`);
}
for (const [label, e] of [
  ['letra sem modificador', ev('a')],
  ['número sem modificador', ev('5')],
  ['Shift+letra (come maiúscula no chat)', ev('A', { shift: true })],
  ['Ctrl+Alt+C (a omnikey manda)', ev('c', { ctrl: true, alt: true })],
  ['Ctrl+C', ev('c', { ctrl: true })],
  ['Ctrl+V', ev('v', { ctrl: true })],
  ['Ctrl+F', ev('f', { ctrl: true })],
  ['Ctrl+A', ev('a', { ctrl: true })],
  ['só Ctrl', ev('Control', { ctrl: true })],
  ['só Shift', ev('Shift', { shift: true })],
  ['só Alt', ev('Alt', { alt: true })],
  ['Windows', ev('Meta')],
  ['Enter sem modificador', ev('Enter')],
]) {
  same(press('runeshape', e).value, DEFAULT_HOTKEYS.runeshape, `campo: ${label} é recusado`);
}
// Keys Electron cannot register must not be saved (dead keys and ç on the ABNT2 keyboard).
// Regression: the field used to save any ev.key with a modifier; "Ctrl+Dead", "Alt+Ç" never register.
for (const [label, e] of [
  ['Ctrl+acento (tecla morta)', ev('Dead', { ctrl: true })],
  ['Alt+ç', ev('ç', { alt: true })],
  ['Ctrl+tecla desconhecida', ev('Unidentified', { ctrl: true })],
  ['Ctrl+AltGraph', ev('AltGraph', { ctrl: true })],
]) {
  const v = press('runeshape', e).value;
  ok(v === DEFAULT_HOTKEYS.runeshape || validAccelerator(v), `campo: ${label} não salva tecla inválida (salvou "${v}")`);
}
for (const k of ['Escape', 'Backspace', 'Delete']) same(press('passiveTree', ev(k)).value, '', `campo: ${k} apaga o atalho`);
same(press('guideHold', ev('Escape')).value, 'Escape', 'campo: ESC vira a tecla de segurar do Guia');
for (const k of ['Backspace', 'Delete']) same(press('guideHold', ev(k)).value, '', `campo: ${k} apaga a tecla de segurar`);
same(press('guideHold', ev('F9')).value, 'F9', 'campo: tecla de segurar trocada por F9');
same(press('guideHold', ev(';', { ctrl: true })).value, DEFAULT_HOTKEYS.guideHold, 'campo: segurar recusa tecla que o main não sabe ler');
same(press('priceCheck', ev('m', { alt: true })).value, 'Alt+M', 'campo: Alt+M no preço');
same(press('openGuide', ev(' ', { alt: true })).value, 'Alt+Space', 'campo: abrir o Guia com Alt+Espaço');
{
  const r = press('passiveTree', ev('Tab'));
  same([r.value, r.e.prevented], [DEFAULT_HOTKEYS.passiveTree, false], 'campo: Tab só muda de campo');
}
{
  // Capture swaps with the action that had the key.
  const r = press('runeshape', ev('b', { alt: true }));
  same([r.all.runeshape, r.all.followBuild], ['Alt+B', 'Alt+R'], 'campo: tecla de outra ação troca as duas');
  const caps = press('hideout', ev('CapsLock'));
  same([caps.all.hideout, caps.all.omnikey], ['Capslock', 'F5'], 'campo: Caps Lock para outra ação troca com a omnikey');
}
// Keys read inside an overlay: one key, no modifier.
for (const [label, e, want] of [
  ['letra', ev('w', { code: 'KeyW' }), 'W'],
  ['cirílico', ev('ц', { code: 'KeyW' }), 'W'],
  ['dígito', ev('!', { code: 'Digit1' }), '1'],
  ['numpad', ev('5', { code: 'Numpad5' }), 'num5'],
  ['numpad +', ev('+', { code: 'NumpadAdd' }), 'numadd'],
  ['seta', ev('ArrowLeft', { code: 'ArrowLeft' }), 'Left'],
  ['espaço', ev(' ', { code: 'Space' }), 'Space'],
  ['igual', ev('=', { code: 'Equal' }), '='],
  ['mais', ev('+', { code: 'Equal' }), '='],
]) {
  same(press('treeZoomIn', e, DEFAULT_HOTKEYS, true).value, want, `campo de overlay: ${label}`);
}
for (const [label, e] of [
  ['com Ctrl', ev('w', { code: 'KeyW', ctrl: true })],
  ['F5', ev('F5', { code: 'F5' })],
  ['Home', ev('Home', { code: 'Home' })],
  ['ç', ev('ç', { code: 'Semicolon' })],
  ['tecla morta', ev('Dead', { code: 'BracketLeft' })],
]) {
  same(press('treeZoomIn', e, DEFAULT_HOTKEYS, true).value, DEFAULT_HOTKEYS.treeZoomIn, `campo de overlay: ${label} é recusado`);
}
same([keyLabel(undefined), keyLabel(''), keyLabel('  '), keyLabel('num7'), keyLabel('UP'), keyLabel('='), keyLabel('Alt+T')], ['—', '—', '—', 'Num 7', '↑', '+', 'Alt+T'], 'nomes das teclas');
same(singleKeyName({ code: 'Numpad0', key: 'Insert' }), 'num0', 'numpad sem Num Lock');
same(singleKeyName({ code: '', key: undefined }), '', 'evento sem tecla');

// ---------- assignHotkey (beyond scripts/test-hotkey-swap.mjs) ----------
same(assignHotkey({}, 'x', 'F5'), { x: 'F5' }, 'troca: mapa vazio');
same(assignHotkey({ a: 'Alt+B' }, 'novo', 'alt+b'), { a: '', novo: 'alt+b' }, 'troca: ação nova pega tecla de outra (maiúscula não importa)');
same(assignHotkey({ a: '', b: '', c: 'F1' }, 'c', ''), { c: '' }, 'troca: apagar não mexe nas outras vazias');
same(assignHotkey({ gemSetPrev: 'Q', treePrev: 'Q', hideout: 'F5' }, 'treeNext', 'Q'), { treePrev: '', treeNext: 'Q' }, 'troca: grupo da árvore não mexe nas gemas');
same(assignHotkey({ treePrev: 'Q' }, 'hideout', 'Q'), { hideout: 'Q' }, 'troca: global não mexe nas teclas de overlay');
same([hotkeyGroup('tree'), hotkeyGroup('treeX'), hotkeyGroup('gemSet'), hotkeyGroup('treezoom'), hotkeyGroup('')], ['global', 'tree', 'gem', 'global', 'global'], 'grupos de borda');
{
  // Random maps without repeats never get a repeat inside a group.
  let seed = 3;
  const rand = (n) => ((seed = (seed * 1103515245 + 12345) % 2147483648), seed % n);
  const names = Object.keys(DEFAULT_HOTKEYS);
  const keys = ['F1', 'F2', 'f3', 'Alt+B', 'alt+b', 'Capslock', 'CAPSLOCK', 'Q', 'E', '', 'Ctrl+D', 'Up'];
  let bad = 0;
  for (let i = 0; i < 3000; i++) {
    const map = {};
    const used = new Map();
    for (const n of names) {
      const k = keys[rand(keys.length)];
      const id = hotkeyGroup(n) + '|' + k.toLowerCase();
      if (k && used.has(id)) continue;
      used.set(id, n);
      map[n] = k;
    }
    const name = names[rand(names.length)];
    const next = { ...map, ...assignHotkey(map, name, keys[rand(keys.length)]) };
    const seen = new Set();
    for (const [n, k] of Object.entries(next)) {
      if (!k) continue;
      const id = hotkeyGroup(n) + '|' + k.toLowerCase();
      if (seen.has(id)) bad++;
      seen.add(id);
    }
  }
  same(bad, 0, 'troca: 3000 sorteios sem tecla repetida no mesmo grupo');
}

// ---------- hotkeyState with odd values ----------
{
  const c = { hotkeys: { omnikey: 'CAPSLOCK', next: null }, itemInfo: { enabled: true, omnikey: true }, price: { enabled: true } };
  same(hotkeyState(c, 'omnikey'), { keys: 'Caps Lock', state: 'on' }, 'estado: CAPSLOCK em maiúsculas');
  same(hotkeyState(c, 'next').state, 'unset', 'estado: null = sem tecla');
  same(hotkeyState(c, 'prev').state, 'unset', 'estado: atalho que nem existe = sem tecla');
}

// ---------- registerHotkeys (main/src/shortcuts/hotkeys.cjs) ----------
const registered = new Map();
const taken = new Set();
const norm = (a) => {
  const p = a.split('+').map((t) => t.trim().toLowerCase());
  return [...p.slice(0, -1).sort(), p.at(-1)].join('+');
};
const globalShortcut = {
  register(accel, fn) {
    if (typeof accel !== 'string') throw new TypeError('Error processing argument at index 0, conversion failure from ' + accel);
    if (!validAccelerator(accel)) throw new Error('Error processing argument at index 0, conversion failure from ' + accel);
    const k = norm(accel);
    if (registered.has(k) || taken.has(k)) return false;
    registered.set(k, { accel, fn });
    return true;
  },
  unregisterAll: () => registered.clear(),
};
const calls = [];
const fg = { available: true, poeFocused: true, className: 'POEWindowClass' };
let copies = 0;
const hotkeys = requireMain('shortcuts/hotkeys.cjs', {
  electron: { globalShortcut },
  real: ['app/shared.cjs', 'shortcuts/one-press.cjs', 'shortcuts/guide-keys.cjs'],
  stubs: {
    'app/win32.cjs': { foregroundInfo: () => fg, sendAdvancedCopy: () => copies++, isKeyDown: () => false, keyRepeatDelayMs: () => 250, vkOf: (k) => (k ? 0x41 : 0) },
    'shortcuts/chat.cjs': { sendChatCommand: async () => undefined },
    'windowing/stash-window.cjs': { showStash: async () => undefined },
  },
  calls,
});
const shared = require('../main/src/app/shared.cjs');
const run = (config, { active = true } = {}) => {
  shared.config = config;
  shared.hotkeysActive = active;
  registered.clear();
  calls.length = 0;
  hotkeys.registerHotkeys();
  return { keys: [...registered.values()].map((r) => r.accel), conflicts: [...shared.hotkeyConflicts] };
};
const base = { hotkeys: { ...DEFAULT_HOTKEYS }, price: { enabled: true }, pob: { enabled: false }, itemInfo: { enabled: true, omnikey: true }, window: { escMenu: true } };

{
  const r = run(base, { active: false });
  same(r.keys, [], 'main: fora do jogo nada é registrado');
}
{
  const r = run(base);
  // Shift+Space is off by default (v20): the Guide opens by holding ESC.
  const want = ['F5', 'Escape', 'Alt+H', 'F3', 'F6', 'Alt+L', 'Alt+T', 'F7', 'Alt+R', 'Alt+B', 'F8', 'Ctrl+Alt+D', 'Ctrl+D', 'Capslock'];
  same([...r.keys].sort(), [...want].sort(), 'main: atalhos padrão registrados');
  same(r.conflicts, [], 'main: padrão sem conflito');
  ok(!r.keys.some((k) => ['Q', 'E', '=', '-', 'Up', 'Down', 'Left', 'Right'].includes(k)), 'main: teclas de overlay nunca viram atalho global');
}
for (const [label, cfg] of [
  ['config vazia', {}],
  ['config null', null],
  ['atalhos null', { hotkeys: null }],
  ['atalhos texto', { hotkeys: 'F5' }],
  ['atalhos lista', { hotkeys: ['F5', 'F6'] }],
  ['seções texto', { hotkeys: {}, price: 'x', window: 'x', itemInfo: 'x', layouts: 'x' }],
]) {
  const r = await throwsNot(() => run(cfg), `main: ${label}`);
  if (r) ok(r.keys.includes('Escape') && r.keys.includes('Capslock') && r.keys.includes('Alt+B') && r.keys.includes('F8'), `main: ${label} usa os padrões do main (${r.keys.join(', ')})`);
}
{
  const empty = Object.fromEntries(Object.keys(DEFAULT_HOTKEYS).map((k) => [k, '']));
  const r = run({ ...base, hotkeys: empty });
  same(r.keys, [], 'main: todos apagados (teclas do Guia inclusive) = nada');
  const guideOnly = run({ ...base, hotkeys: { ...empty, guideHold: 'Escape', openGuide: 'Shift+Space' } });
  same([...guideOnly.keys].sort(), ['Escape', 'Shift+Space'], 'main: só as teclas do Guia = ESC e Shift+Espaço');
  same(run({ ...base, hotkeys: empty, window: { escMenu: false } }).keys, [], 'main: sem menu do ESC e sem atalhos = nada');
}
{
  // Guide keys changed by the player: ESC and Shift+Space are left to the game.
  const r = run({ ...base, hotkeys: { ...DEFAULT_HOTKEYS, guideHold: 'F9', openGuide: 'Alt+G' } });
  ok(r.keys.includes('F9') && r.keys.includes('Alt+G'), 'main: teclas novas do Guia registradas');
  ok(!r.keys.includes('Escape') && !r.keys.includes('Shift+Space'), 'main: ESC e Shift+Espaço livres para o jogo');
  same(run({ ...base, hotkeys: { ...DEFAULT_HOTKEYS, guideHold: 'F9' }, window: { escMenu: false } }).keys.includes('F9'), false, 'main: opção do Guia desligada não registra a tecla de segurar');
  same(run({ ...base, hotkeys: { ...DEFAULT_HOTKEYS, guideHold: 'Shift+Space', openGuide: 'Shift+Space' } }).keys.filter((k) => k === 'Shift+Space').length, 1, 'main: segurar e apertar na mesma tecla registra uma vez');
  // Combinations with Alt on other actions (players asked for Alt+M on the price check).
  const alt = run({ ...base, hotkeys: { ...DEFAULT_HOTKEYS, priceCheck: 'Alt+M', liveSearch: 'Alt+N', toggleHud: 'Ctrl+Shift+H' } });
  ok(['Alt+M', 'Alt+N', 'Ctrl+Shift+H'].every((k) => alt.keys.includes(k)), 'main: combinações com Alt/Ctrl+Shift registradas');
  same(alt.conflicts, [], 'main: combinações sem conflito');
}
{
  const r = run({ ...base, hotkeys: { ...DEFAULT_HOTKEYS, macroMenu: 'F5' } });
  same(r.keys.filter((k) => k === 'F5').length, 1, 'main: mesma tecla em duas ações registra uma vez');
  same(r.conflicts, ['F5'], 'main: tecla repetida aparece como conflito');
}
{
  const r = run({ ...base, hotkeys: { ...DEFAULT_HOTKEYS, priceLocked: 'Ctrl+D' } });
  same(r.conflicts, ['Ctrl+D'], 'main: preço e preço travado iguais = conflito avisado');
}
for (const bad of ['Ctrl+', 'Foo+Bar', '+++', 'Ctrl+Alt', 'Ctrl+Dead', 'F99', 5, true, { a: 1 }]) {
  const r = await throwsNot(() => run({ ...base, hotkeys: { ...DEFAULT_HOTKEYS, runeshape: bad } }), `main: tecla inválida ${JSON.stringify(bad)}`);
  if (!r) continue;
  ok(r.conflicts.length === 1, `main: tecla inválida ${JSON.stringify(bad)} vira aviso`);
  ok(r.keys.includes('Alt+T') && r.keys.includes('Capslock'), `main: tecla inválida ${JSON.stringify(bad)} não derruba as outras`);
}
{
  taken.add('f6');
  const r = run(base);
  taken.clear();
  same(r.conflicts, ['F6'], 'main: tecla usada por outro programa vira aviso');
  ok(r.keys.includes('F7'), 'main: as outras continuam');
}
{
  const before = shared.hotkeyConflicts;
  run(base, { active: true });
  const again = run(base);
  same(again.conflicts, [], 'main: registrar de novo não acusa conflito consigo mesmo');
  ok(before !== shared.hotkeyConflicts, 'main: lista de conflitos refeita a cada registro');
}
for (const sent of ['Ctrl+Alt+C', 'ctrl + c', 'CTRL+V', 'Ctrl+A']) {
  const r = run({ ...base, hotkeys: { ...DEFAULT_HOTKEYS, omnikey: sent } });
  ok(!r.keys.some((k) => k.toLowerCase().replace(/\s+/g, '') === sent.toLowerCase().replace(/\s+/g, '')), `main: ${sent} (tecla que o app manda) não vira atalho`);
}
{
  // Omnikey on Caps Lock: one Ctrl+Alt+C per press, only with PoE2 in front.
  const r = run(base);
  ok(r.keys.includes('Capslock'), 'omnikey: Caps Lock registrado');
  const fn = registered.get('capslock').fn;
  copies = 0;
  fn();
  fn();
  same(copies, 1, 'omnikey: tecla segurada (repetição do Windows) copia uma vez');
  run(base);
  fg.poeFocused = false;
  registered.get('capslock').fn();
  fg.poeFocused = true;
  same(copies, 1, 'omnikey: com outra janela na frente não copia');
  same(run({ ...base, itemInfo: { enabled: true, omnikey: false } }).keys.includes('Capslock'), false, 'omnikey desligada: Caps Lock livre');
  const noKey = { ...DEFAULT_HOTKEYS };
  delete noKey.omnikey;
  same(run({ ...base, hotkeys: noKey }).keys.includes('Capslock'), true, 'omnikey sem tecla salva: Caps Lock padrão');
  same(run({ ...base, hotkeys: { ...DEFAULT_HOTKEYS, omnikey: '' } }).keys.includes('Capslock'), false, 'omnikey apagada: Caps Lock livre');
  same(run({ ...base, hotkeys: { ...DEFAULT_HOTKEYS, omnikey: 'CAPSLOCK' } }).keys.includes('CAPSLOCK'), true, 'omnikey em maiúsculas registra');
}
{
  const r = run({ ...base, hotkeys: { ...DEFAULT_HOTKEYS, toggleHud: 'Shift+Space' } });
  same([r.keys.filter((k) => k === 'Shift+Space').length, r.conflicts], [1, []], 'main: Shift+Espaço do jogador não vira conflito');
}
{
  same(run({ ...base, price: { enabled: false } }).keys.includes('Ctrl+D'), false, 'main: preço desligado não registra Ctrl+D');
  same(run({ ...base, pob: { enabled: true } }).keys.includes('Ctrl+Shift+C'), true, 'main: PoB2 ligado registra a comparação');
  same(run({ ...base, tree: { enabled: false } }).keys.includes('Alt+T'), false, 'main: árvore desligada não registra Alt+T');
  same(run({ ...base, stash: { enabled: false } }).keys.includes('F7'), false, 'main: baú desligado não registra F7');
}
{
  // toggleHud flips and saves the HUD; works even when the hud section was missing.
  const saved = [];
  shared.configStore = { write: (c) => saved.push(structuredClone(c)) };
  run({ ...base, hotkeys: { ...DEFAULT_HOTKEYS, toggleHud: 'Ctrl+H' } });
  registered.get('ctrl+h').fn();
  same(shared.config.hud, { enabled: false }, 'toggleHud: desliga o HUD sem seção hud');
  same(saved.length, 1, 'toggleHud: grava');
}

// ESC over the game: main must know while a field waits, so ESC clears the key instead of hiding the Guide.
{
  keyCaptures.length = 0;
  const { c, cfg } = field('runeshape', { runeshape: 'Alt+R' });
  c.setWaiting(true);
  c.capture(ev('Escape'));
  same(cfg.config().hotkeys.runeshape, '', 'ESC no campo limpa a tecla');
  c.setWaiting(false);
  same(keyCaptures, [true, false], 'campo avisa quando espera e quando para');
  const held = field('runeshape', { runeshape: 'Alt+R' });
  const rep = ev('Escape');
  rep.repeat = true;
  held.c.capture(rep);
  same(held.cfg.config().hotkeys.runeshape, 'Alt+R', 'ESC segurado (repetição) não limpa a tecla');
  c.setWaiting(true);
  c.ngOnDestroy();
  same(keyCaptures.at(-1), false, 'sair da tela com o campo esperando libera o ESC');
}

done();
