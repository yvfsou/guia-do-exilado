// Needs the trade lists the app saved: open a Portuguese price check once before running. Usage: npm run test:lang
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';

registerHooks({
  resolve: (spec, ctx, next) => (spec.startsWith('./') && !path.extname(spec) && ctx.parentURL?.endsWith('.ts') ? next(spec + '.ts', ctx) : next(spec, ctx)),
});
const lang = await import('../renderer/src/parser/item-lang.ts');
const game = await import('../renderer/src/parser/item-lang-game.ts');
const { parseItem } = await import('../renderer/src/parser/item-parser.ts');

const root = path.resolve(import.meta.dirname, '..');
const dataDir = path.join(process.env.APPDATA ?? '', 'guia-do-exilado', 'price-data');
const read = (f) => JSON.parse(fs.readFileSync(path.join(dataDir, f), 'utf8'));
let en;
let pt;
try {
  en = read('trade-data-en.json');
  pt = read('trade-data-pt.json');
} catch {
  console.log('Sem as listas do trade salvas pelo app (price-data). Abra uma checagem de preço em português no app e rode de novo.');
  process.exit(1);
}
const names = JSON.parse(fs.readFileSync(path.join(root, 'renderer', 'public', 'data', 'names-pt.json'), 'utf8'));
const dicts = {
  ...lang.buildDicts(names, lang.buildStatMap(pt.stats, en.stats), lang.buildNameMap(en.items, pt.items, en.static, pt.static)),
  byId: lang.buildStatTexts(pt.stats, en.stats),
};
const g = game.buildGameDicts(dicts);

let errors = 0;
let checked = 0;
const notRead = [];
const fail = (msg) => {
  errors++;
  console.log('ERRO: ' + msg);
};

const bare = (line) =>
  line
    .replace(/ㅤ/g, '')
    .replace(/\(-?\d+(?:\.\d+)?-\d+(?:\.\d+)?\)/g, '')
    .replace(/\s+—\s+(Valor não escalável|Unscalable Value)$/, '')
    .replace(/\s\((rune|runa|implicit|enchant|crafted|fractured|desecrated|augmented)\)$/i, '')
    .trim();

const SAME_TEXT = new Set(['Map contains an additional Essence', 'Has 2 Charm Slot']);

// The app passes the trade id: the implicit charm slot keeps its own Portuguese wording.
{
  const back = game.gameStat('Has 2 Charm Slot', 'implicit.stat_1416292992', g);
  checked++;
  if (back !== 'Tem 2 espaços de patuá') fail(`espaço de patuá com o id do trade voltou como "${back}"`);
}

const items = fs.readFileSync(path.join(root, 'scripts', 'fixtures', 'itens-pt.txt'), 'utf8').replace(/\r/g, '').split(/\n=====\n/);
for (const raw of items) {
  const ptLines = raw.split('\n');
  const enLines = lang.translateItemText(raw, dicts).split('\n');
  if (ptLines.length !== enLines.length) fail(`linhas diferentes depois da tradução: ${ptLines[2]}`);
  const parsed = parseItem(enLines.join('\n'));
  if (!parsed) {
    fail(`não leu o item: ${ptLines[2]}`);
    continue;
  }
  const own = new Set(ptLines.map(bare));
  for (const mod of parsed.mods) {
    for (const parts of mod.lines) {
      const text = parts.map((p) => p.text ?? p.shown ?? '').join('');
      const back = game.gameStat(text, undefined, g);
      checked++;
      if (back === text) {
        notRead.push(text);
        continue;
      }
      // Same English text for two ids with different Portuguese wording: the app picks by trade id, this test cannot.
      if (!own.has(bare(back)) && !SAME_TEXT.has(text)) fail(`"${text}" voltou como "${back}"`);
    }
  }
}

const cases = [
  ['+38% total Elemental Resistance', 'pseudo.pseudo_total_elemental_resistance', '+38% total de Resistências Elementais'],
  ['+55 total maximum Life', 'pseudo.pseudo_total_life', '+55 total de Vida máxima'],
  ['35% increased Movement Speed', 'pseudo.pseudo_increased_movement_speed', '35% de aumento da Velocidade de Movimento'],
  ['2 Empty Suffix Modifiers', 'pseudo.pseudo_number_of_empty_suffix_mods', '2 Modificadores de Sufixo Vazios'],
  ['8 uses remaining (Tablets)', 'pseudo.pseudo_number_of_uses_remaining', '8 usos restantes (tábuas)'],
];
for (const [text, id, want] of cases) {
  checked++;
  const got = game.gameStat(text, id, g);
  if (got !== want) fail(`pseudo "${text}" → "${got}" (esperado "${want}")`);
}
for (const [text, want] of [
  ['Armour: 147', 'Armadura: 147'],
  ['Runic Ward: 292', 'Salvaguarda Rúnica: 292'],
  ['Item Rarity: 15%', 'Raridade de Itens: 15%'],
  ['Total DPS: 512.3', 'DPS Total: 512.3'],
]) {
  checked++;
  const got = game.gameProp(text, g);
  if (got !== want) fail(`propriedade "${text}" → "${got}"`);
}
checked++;
if (g.names.get('Chaos Orb') !== 'Orbe do Caos') fail(`moeda Chaos Orb → ${g.names.get('Chaos Orb')}`);

if (notRead.length) console.log(`Ficam em inglês (sem par no trade em português), ${notRead.length}:\n  ` + notRead.join('\n  '));
console.log(`${checked} textos conferidos, ${errors} erro(s).`);
process.exit(errors ? 1 : 0);
