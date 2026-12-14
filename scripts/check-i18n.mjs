// Usage: npm run check:i18n
import fs from 'node:fs';
import path from 'node:path';
import { buildContent } from '../dataParser/build-content.mjs';

const root = path.resolve(import.meta.dirname, '..');
let errors = 0;
const fail = (msg) => {
  errors++;
  console.log('ERRO: ' + msg);
};

const dict = (file) => {
  const s = fs.readFileSync(path.join(root, 'renderer/src/web/i18n', file), 'utf8');
  const out = new Map();
  for (const m of s.matchAll(/^\s*'([^']+)':\s*(.*?),?\s*$/gm)) out.set(m[1], m[2]);
  return out;
};
const pt = dict('pt-BR.ts');
const en = dict('en.ts');
for (const k of pt.keys()) if (!en.has(k)) fail(`chave só em português: ${k}`);
for (const k of en.keys()) if (!pt.has(k)) fail(`chave só em inglês: ${k}`);
const params = (v) => [...v.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
for (const [k, v] of pt) if (en.has(k) && params(v) !== params(en.get(k))) fail(`parâmetros diferentes em ${k}: ${params(v)} x ${params(en.get(k))}`);
const accent = /[ãõçáéíóúâêôà]/i;
const loan = new Set(['app.name']);
for (const [k, v] of en) if (!loan.has(k) && accent.test(v)) fail(`texto com cara de português no inglês: ${k} = ${v.slice(0, 60)}`);
const termsSrc = fs.readFileSync(path.join(root, 'renderer/src/web/background/game-terms.ts'), 'utf8');
const termKeys = new Set([...termsSrc.matchAll(/^\s*'?([A-Za-z0-9_.]+)'?:\s*\{\s*en:/gm)].map((m) => m[1]));
const forms = new Set(['pl', 'f', 'l', 'u', 'o', 'um', 'do', 'no', 'ao', 'pelo']);
let itemNames = {};
try {
  const n = JSON.parse(fs.readFileSync(path.join(root, 'renderer/public/data/names-pt.json'), 'utf8'));
  itemNames = { ...n.items, ...n.uniques, ...n.bases };
} catch {
  /* without the file: the {n:} are not checked */
}
for (const [name, d] of [['pt-BR', pt], ['en', en]])
  for (const [k, v] of d) {
    for (const m of v.matchAll(/\{g:([^:}]*)((?::[^:}]*)*)\}/g)) {
      if (!termKeys.has(m[1])) fail(`${name} ${k}: termo desconhecido {g:${m[1]}}`);
      for (const f of m[2].split(':').filter(Boolean)) if (!forms.has(f)) fail(`${name} ${k}: forma desconhecida "${f}" em {g:${m[1]}}`);
    }
    for (const m of v.matchAll(/\{n:([^}]+)\}/g)) if (Object.keys(itemNames).length && !itemNames[m[1]] && !/^(Altered Collarbone)$/.test(m[1])) console.log(`aviso: ${name} ${k}: {n:${m[1]}} sem nome em português (fica em inglês)`);
  }
console.log(`dicionários: ${pt.size} chaves em português, ${en.size} em inglês`);

// Keys built from parts are not checked.
const webDir = path.join(root, 'renderer/src/web');
const codeFiles = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return codeFiles(p);
    return /\.(ts|html)$/.test(e.name) && !/^(pt-BR|en)\.ts$/.test(e.name) && !/generated/.test(e.name) ? [p] : [];
  });
let usedKeys = 0;
for (const f of codeFiles(webDir)) {
  const s = fs.readFileSync(f, 'utf8');
  const keys = [...s.matchAll(/'([a-zA-Z][\w-]*(?:\.[\w-]+)+)'\s*\|\s*t\b/g), ...s.matchAll(/\bt\(\s*'([a-zA-Z][\w-]*(?:\.[\w-]+)+)'\s*[,)]/g)].map((m) => m[1]);
  for (const k of keys) {
    usedKeys++;
    if (!pt.has(k)) fail(`chave usada no código e sem texto: ${k} (${path.relative(root, f)})`);
  }
}
console.log(`código: ${usedKeys} usos de chaves conferidos`);

const content = buildContent();
content.errors.forEach(fail);
console.log(`conteúdo: ${content.guides} guias e ${content.builds} builds conferidos`);

const data = (f) => JSON.parse(fs.readFileSync(path.join(root, 'renderer/public/data', f), 'utf8'));
const guide = data('guide.json');
const guideEn = data('en/guide.json');
for (const act of guide.acts)
  for (const s of act.steps) {
    const t = guideEn[s.id];
    if (!t?.title) fail(`passo sem inglês: ${s.id}`);
    else if ((s.notes?.length ?? 0) !== (t.notes?.length ?? 0)) fail(`passo ${s.id}: número de notas diferente`);
  }
const bonuses = data('campaign-bonuses.json').bonuses;
const bonusesEn = data('en/campaign-bonuses.json');
if (bonuses.length !== bonusesEn.length) fail(`bônus: ${bonuses.length} em português e ${bonusesEn.length} em inglês`);
else
  bonuses.forEach((b, i) => {
    if (!bonusesEn[i].title || !bonusesEn[i].how) fail(`bônus ${i}: sem título/como em inglês`);
    if (b.warn && !bonusesEn[i].warn) fail(`bônus ${i}: aviso sem inglês`);
  });
console.log(`campanha: ${Object.keys(guideEn).length} passos e ${bonusesEn.length} bônus em inglês`);

const craftIndex = JSON.parse(fs.readFileSync(path.join(root, 'renderer/public/data/craft/index.json'), 'utf8'));
for (const c of craftIndex.classes) if (!pt.has('craft.class.' + c.slug) || !en.has('craft.class.' + c.slug)) fail(`craft: falta o nome da classe ${c.slug} (craft.class.${c.slug})`);

console.log(errors ? `\n${errors} problema(s).` : '\nTudo certo nos dois idiomas.');
process.exit(errors ? 1 : 0);
