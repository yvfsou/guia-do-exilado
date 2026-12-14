// Usage: npm run test:help
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';

// The app imports TypeScript files without extension (also from the parent folder).
registerHooks({
  resolve: (spec, ctx, next) => (/^\.\.?\//.test(spec) && !path.extname(spec) && ctx.parentURL?.endsWith('.ts') ? next(spec + '.ts', ctx) : next(spec, ctx)),
});
const web = '../renderer/src/web/';
const tx = await import(web + 'help/help-text.ts');
const hk = await import(web + 'ui/hotkey-state.ts');
const { HELP_PT } = await import(web + 'help/help-content.pt.ts');
const { HELP_EN } = await import(web + 'help/help-content.en.ts');
const { HOTKEY_MOMENTS, TOP_HOTKEYS, hasConflict } = await import(web + 'help/help-hotkeys.ts');
const { FIX_FLOWS, FIX_NODES } = await import(web + 'help/help-fix.ts');
const swap = await import(web + 'ui/hotkey-swap.ts');

const root = path.resolve(import.meta.dirname, '..');
let errors = 0;
let checked = 0;
const ok = (cond, msg) => {
  checked++;
  if (!cond && ++errors <= 30) console.log('ERRO: ' + msg);
};
const same = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), `${msg}: ${JSON.stringify(a)} != ${JSON.stringify(b)}`);

// Inline markup.
same(tx.helpSegments('Use **F6** now'), [{ t: 'Use ', kind: 'text' }, { t: 'F6', kind: 'b' }, { t: ' now', kind: 'text' }], 'negrito');
same(tx.helpSegments('Press [[k:Ctrl+F]] then [[hk:regexMenu]].'), [
  { t: 'Press ', kind: 'text' },
  { t: 'Ctrl+F', kind: 'key' },
  { t: ' then ', kind: 'text' },
  { t: 'regexMenu', kind: 'hk' },
  { t: '.', kind: 'text' },
], 'teclas fixas e do jogador');
same(tx.helpSegments(''), [], 'texto vazio');
same(tx.plain('**A** [[k:Esc]] [[hk:omnikey]]', (id) => id.toUpperCase()), 'A Esc OMNIKEY', 'texto puro para a pesquisa');
same(tx.blockText({ t: 'faq', items: [{ q: 'Q?', a: 'A.' }] }), 'Q? A.', 'texto de pergunta');
same(tx.blockText({ t: 'goto', label: 'X', route: '/x' }), '', 'botão não entra na pesquisa');

// Key state follows the feature switches.
const cfg = {
  hotkeys: { omnikey: 'Capslock', priceCheck: 'Ctrl+D', zoneLayouts: '', next: 'F2' },
  itemInfo: { enabled: true, omnikey: true },
  price: { enabled: false },
  layouts: { enabled: true },
};
same(hk.hotkeyState(cfg, 'omnikey'), { keys: 'Caps Lock', state: 'on' }, 'Caps Lock com nome bonito');
same(hk.hotkeyState(cfg, 'priceCheck').state, 'off', 'preço desligado');
same(hk.hotkeyState(cfg, 'zoneLayouts').state, 'unset', 'tecla vazia');
same(hk.hotkeyState(cfg, 'next'), { keys: 'F2', state: 'on' }, 'tecla comum');
same(hk.hotkeyState({ ...cfg, itemInfo: { enabled: true, omnikey: false } }, 'omnikey').state, 'off', 'omnikey desligada');

// Content: both languages match and every reference exists.
const cfgSrc = fs.readFileSync(path.join(root, 'renderer/src/web/background/config.service.ts'), 'utf8');
const hotkeyIds = new Set([...cfgSrc.match(/hotkeys: \{([^}]*)\}/)[1].matchAll(/(\w+):/g)].map((m) => m[1]));
const routesSrc = fs.readFileSync(path.join(root, 'renderer/src/web/app.routes.ts'), 'utf8');
const routes = new Set([...routesSrc.matchAll(/path: '([\w-]+)'/g)].map((m) => m[1]));
const icons = fs.readFileSync(path.join(root, 'renderer/src/web/ui/icon.component.ts'), 'utf8');
const demos = ['status', 'hud', 'f6', 'filter', 'upgrader', 'macros'];

same(HELP_PT.map((s) => s.id), HELP_EN.map((s) => s.id), 'mesmas seções e ordem nos dois idiomas');
for (const [lang, list] of [['pt', HELP_PT], ['en', HELP_EN]]) {
  ok(new Set(list.map((s) => s.id)).size === list.length, `${lang}: id repetido`);
  for (const s of list) {
    const other = (lang === 'pt' ? HELP_EN : HELP_PT).find((x) => x.id === s.id);
    same(s.blocks.map((b) => b.t), other?.blocks.map((b) => b.t), `${lang}/${s.id}: blocos diferentes entre os idiomas`);
    ok(icons.includes(`${s.icon}:`) || icons.includes(`'${s.icon}'`), `${lang}/${s.id}: ícone ${s.icon} não existe`);
    const texts = [s.title, s.intro, ...s.blocks.map(tx.blockText)];
    for (const b of s.blocks) {
      if (b.t === 'goto') ok(routes.has(b.route.slice(1).split('?')[0]), `${lang}/${s.id}: rota ${b.route} não existe`);
      if (b.t === 'demo') ok(demos.includes(b.demo), `${lang}/${s.id}: demo ${b.demo}`);
      if (b.t === 'keys') for (const r of b.rows) ok(r.hk ? hotkeyIds.has(r.hk) : !!r.key, `${lang}/${s.id}: linha de tecla sem tecla`);
    }
    for (const t of texts) {
      ok((t.match(/\*\*/g) ?? []).length % 2 === 0, `${lang}/${s.id}: negrito sem fechar em "${t.slice(0, 50)}"`);
      ok((t.match(/\[\[/g) ?? []).length === (t.match(/\]\]/g) ?? []).length, `${lang}/${s.id}: [[ ]] sem fechar`);
      for (const m of t.matchAll(/\[\[hk:([^\]]+)\]\]/g)) ok(hotkeyIds.has(m[1]), `${lang}/${s.id}: atalho ${m[1]} não existe`);
    }
  }
}

// Start page: every key of the config shows once, and its short name exists in both languages.
const dict = (f) => new Set([...fs.readFileSync(path.join(root, 'renderer/src/web/i18n', f), 'utf8').matchAll(/^\s*'([^']+)':/gm)].map((m) => m[1]));
const pt = dict('pt-BR.ts');
const en = dict('en.ts');
const both = (k, msg) => ok(pt.has(k) && en.has(k), `${msg}: falta ${k} em ${pt.has(k) ? 'inglês' : 'português'}`);
const listed = HOTKEY_MOMENTS.flatMap((m) => m.keys);
same([...listed].sort(), [...hotkeyIds].sort(), 'todos os atalhos aparecem no Início');
ok(new Set(listed).size === listed.length, 'atalho repetido no Início');
for (const id of TOP_HOTKEYS) ok(listed.includes(id), `mais usado ${id} fora da lista`);
for (const id of listed) both('help.hk.' + id, 'nome do atalho');
for (const m of HOTKEY_MOMENTS) {
  both('help.mo.' + m.id, 'grupo de atalhos');
  // Keys read inside an overlay swap only among themselves (hotkey-swap groups).
  for (const id of m.keys) ok((swap.hotkeyGroup(id) !== 'global') === !!m.single, `${id}: grupo de tecla única diferente do da troca`);
}
ok(hasConflict('ctrl+f8', ['Ctrl+F8']), 'conflito sem diferença de maiúsculas');
ok(!hasConflict('', ['']), 'tecla vazia nunca é conflito');

// "Not working": every node is reachable, every text exists in both languages.
const reach = new Set();
const walk = (id) => {
  if (reach.has(id)) return;
  reach.add(id);
  const n = FIX_NODES[id];
  ok(!!n, `pergunta ${id} não existe`);
  if (!n) return;
  ok(!!(n.q || n.a), `${id}: sem pergunta nem resposta`);
  for (const k of [n.q, n.a, n.go?.label, ...(n.opts ?? []).map((o) => o.label)].filter(Boolean)) both(k, id);
  if (n.go?.route) ok(routes.has(n.go.route.slice(1).split('?')[0]), `${id}: rota ${n.go.route}`);
  if (n.go?.flow) ok(FIX_FLOWS.some((f) => f.id === n.go.flow), `${id}: fluxo ${n.go.flow}`);
  for (const o of n.opts ?? []) walk(o.next);
};
for (const f of FIX_FLOWS) {
  both(f.title, 'título do problema');
  ok(icons.includes(`${f.icon}:`), `ícone ${f.icon}`);
  walk(f.start);
}
same([...reach].sort(), Object.keys(FIX_NODES).sort(), 'toda pergunta é alcançável');
for (const k of ['help.fix.keyOff', 'help.fix.keyUnset', 'help.fix.keyRefused', 'help.fix.keyOk', 'help.fix.goChange', 'help.fix.goContact']) both(k, 'resposta do atalho');
for (const s of [...HELP_PT, ...HELP_EN]) ok(!!s.short, `${s.id}: sem frase curta`);

console.log(errors ? `${errors} erro(s) em ${checked} verificações` : `Ajuda OK (${checked} verificações)`);
process.exit(errors ? 1 : 0);
