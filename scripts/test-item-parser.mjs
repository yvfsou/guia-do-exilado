// Item text reading (parser/item-parser.ts, parser/map-parser.ts) against the real texts copied from the game.
// Portuguese items need the trade lists the app saved (open one price check in Portuguese first); without them that part is skipped.
// Usage: node --no-warnings scripts/test-item-parser.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadFixtures, loadTradeData, ptTranslator, root, runner } from './item-fixtures.mjs';

const { parseItem, scaleParts, modifiersPage } = await import('../renderer/src/parser/item-parser.ts');
const { parseMap } = await import('../renderer/src/parser/map-parser.ts');
const { isPtItemText, untranslatedMods } = await import('../renderer/src/parser/item-lang.ts');

const { test, note, done } = runner('leitura de itens');
const fixtures = loadFixtures();
const en = fixtures.filter((f) => f.lang === 'en');
const pt = fixtures.filter((f) => f.lang === 'pt');
const byName = (n) => fixtures.find((f) => f.name === n).text;
const lineOf = (parts) => parts.map((p) => p.text ?? p.shown ?? '').join('');
const modTexts = (item) => item.mods.map((m) => m.lines.map(lineOf));
const allValues = (item) => item.mods.flatMap((m) => m.lines.flat()).flatMap((p) => [p.value, p.min, p.max]).filter((v) => v !== undefined);

// Same deterministic noise on every run.
function prng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

// ---------- every real item ----------

test(`fixtures carregados (${fixtures.length} itens reais, ${en.length} em inglês)`, () => {
  assert.ok(en.length >= 17, `poucos itens em inglês: ${en.length}`);
  assert.ok(pt.length >= 15, `poucos itens em português: ${pt.length}`);
});

for (const f of en) {
  test(`${f.name}: lê sem erro, com classe, raridade e nome`, () => {
    const it = parseItem(f.text);
    assert.ok(it, 'parseItem devolveu null');
    assert.ok(it.itemClass, 'sem classe');
    assert.match(it.rarity, /^(Normal|Magic|Rare|Unique|Currency|Gem)$/);
    assert.ok(it.name, 'sem nome');
    for (const v of allValues(it)) assert.ok(Number.isFinite(v), `valor não numérico: ${v}`);
    for (const m of it.mods) for (const l of m.lines) assert.ok(lineOf(l).trim(), `${m.kind}: linha de mod vazia`);
    assert.equal(it.prefixes, it.mods.filter((m) => m.kind === 'prefix').length);
    assert.equal(it.suffixes, it.mods.filter((m) => m.kind === 'suffix').length);
    if (it.rarity === 'Rare' || it.rarity === 'Magic') {
      assert.ok(it.prefixes <= it.maxAffixes + 1 && it.suffixes <= it.maxAffixes + 1, 'afixos demais para a raridade');
    }
  });
  test(`${f.name}: CRLF, espaços nas pontas e tabulação no fim dão o mesmo resultado`, () => {
    const base = parseItem(f.text);
    assert.deepEqual(parseItem(f.text.replace(/\n/g, '\r\n')), base);
    assert.deepEqual(parseItem('\n\n  ' + f.text + '  \n\n'), base);
    assert.deepEqual(parseItem(f.text.replace(/\n/g, ' \n')), base);
  });
  test(`${f.name}: texto do jogo não é marcado como português`, () => assert.equal(isPtItemText(f.text), false));
}

// ---------- each item read the right way ----------

test('Breach Ring: cabeçalho, requisitos, ilvl e os 6 mods com tier e nome', () => {
  const it = parseItem(byName('items/breach-ring.txt'));
  assert.deepEqual([it.itemClass, it.rarity, it.name, it.base, it.itemLevel, it.levelReq], ['Rings', 'Rare', 'Golem Finger', 'Breach Ring', 79, 59]);
  assert.equal(it.quality, undefined);
  assert.deepEqual(it.mods.map((m) => m.kind), ['implicit', 'prefix', 'prefix', 'suffix', 'suffix', 'suffix']);
  assert.deepEqual(it.mods.map((m) => m.tier), [undefined, 9, 5, 1, 4, 2]);
  assert.deepEqual(it.mods.map((m) => m.name), [undefined, 'Humming', 'Gentian', 'of the Titan', 'of the Philosopher', 'of Euphoria']);
  assert.equal(it.mods[1].tags, 'Damage, Elemental, Lightning, Attack');
  assert.deepEqual([it.prefixes, it.suffixes, it.maxAffixes, it.advanced, it.corrupted], [2, 3, 3, true, false]);
});

test('Breach Ring: valores, faixas e qualidade do roll', () => {
  const it = parseItem(byName('items/breach-ring.txt'));
  const adds = it.mods[1].lines[0];
  assert.equal(lineOf(adds), 'Adds 1 to 5 Lightning damage to Attacks');
  assert.deepEqual(adds.find((p) => p.value !== undefined), { value: 5, min: 4, max: 6, shown: '5' });
  // "50(40)%": single base value, max = min and no roll.
  assert.deepEqual(it.mods[0].lines[0].find((p) => p.value !== undefined), { value: 50, min: 40, max: 40, shown: '50' });
  assert.equal(it.mods[0].roll, undefined);
  assert.equal(it.mods[3].roll, 0); // 31(31-33)
  assert.equal(it.mods[5].roll, 1); // 59(50-59)
  assert.ok(Math.abs(it.mods[2].roll - 2 / 14) < 1e-9); // 92(90-104)
});

test('Headhunter: único com 2 implícitos (um com tag Charm) e 4 únicos', () => {
  const it = parseItem(byName('items/headhunter.txt'));
  assert.deepEqual([it.rarity, it.name, it.base, it.itemLevel, it.levelReq], ['Unique', 'Headhunter', 'Heavy Belt', 79, 50]);
  assert.deepEqual(it.mods.map((m) => m.kind), ['implicit', 'implicit', 'unique', 'unique', 'unique', 'unique']);
  assert.equal(it.mods[1].tags, 'Charm');
  assert.deepEqual(modTexts(it)[5], ['When you kill a Rare monster, you gain its Modifiers for 60 seconds']);
  assert.equal(it.maxAffixes, 0);
});

test('Arco: propriedades sem "(augmented)", runas, fraturado, profanado e criado', () => {
  const it = parseItem(byName('items/obliterator-bow.txt'));
  assert.deepEqual([it.quality, it.itemLevel, it.levelReq, it.sockets], [20, 82, 78, 'S S']);
  assert.deepEqual(it.attrs, [{ label: 'Dex', value: '163' }]);
  assert.deepEqual(it.properties.find((p) => p.label === 'Critical Hit Chance'), { label: 'Critical Hit Chance', value: '9.88%' });
  assert.deepEqual(it.properties.find((p) => p.label === 'Physical Damage'), { label: 'Physical Damage', value: '208-385' });
  assert.deepEqual(it.mods.map((m) => m.kind + (m.origin ? '/' + m.origin : '')), ['rune', 'rune', 'implicit', 'prefix/fractured', 'prefix', 'prefix', 'suffix', 'suffix/desecrated', 'suffix/crafted']);
  assert.deepEqual(modTexts(it)[0], ['Bow Attacks fire an additional Arrow']);
  assert.deepEqual(it.mods[6].lines[0].find((p) => p.value !== undefined), { value: 4.88, min: 4.41, max: 5, shown: '+4.88' });
  const fire = it.mods[4];
  assert.ok(Math.abs(fire.roll - ((96 - 88) / 13 + (151 - 133) / 21) / 2) < 1e-9, `roll de duas faixas: ${fire.roll}`);
  assert.equal(it.mods[8].tier, undefined);
});

test('Pillar: corrompido, melhoria de corrupção, "Requires: 9 Dexterity" e nota ignorada', () => {
  const it = parseItem(byName('items/pillar-of-the-caged-god.txt'));
  assert.deepEqual([it.corrupted, it.twiceCorrupted, it.levelReq], [true, false, undefined]);
  assert.deepEqual(it.attrs, [{ label: 'Dex', value: '9' }]);
  assert.deepEqual({ kind: it.mods[0].kind, origin: it.mods[0].origin, tags: it.mods[0].tags }, { kind: 'enchant', origin: 'corrupted', tags: 'Damage, Elemental, Fire, Attack' });
  assert.ok(!modTexts(it).flat().some((l) => /price|Forged|Note/.test(l)), 'nota ou texto de sabor virou mod');
  assert.deepEqual(it.mods[3].lines[0].find((p) => p.value !== undefined), { value: 2, min: 1, max: 1, shown: '2' });
});

test('gemas: sem mods, nível e qualidade lidos, corrompida', () => {
  const ball = parseItem(byName('gemas-emocoes-reliquias#1'));
  assert.deepEqual([ball.itemClass, ball.rarity, ball.name, ball.base, ball.quality, ball.levelReq, ball.corrupted, ball.sockets], ['Skill Gems', 'Gem', 'Ball Lightning', '', 20, 90, true, 'G G']);
  assert.equal(ball.properties.find((p) => p.label === 'Level').value, '21');
  assert.equal(ball.mods.length, 0, 'descrição da gema virou mod');
  const sup = parseItem(byName('gemas-emocoes-reliquias#2'));
  assert.deepEqual([sup.itemClass, sup.name, sup.mods.length, sup.corrupted], ['Support Gems', 'Shock Conduction', 0, false]);
});

test('gemas brutas e emoções: moeda sem mods, nome com o nível, pilha lida', () => {
  for (const [n, cls, name] of [
    ['gemas-emocoes-reliquias#3', 'Uncut Spirit Gems', 'Uncut Spirit Gem (Level 18)'],
    ['gemas-emocoes-reliquias#4', 'Uncut Skill Gems', 'Uncut Skill Gem (Level 17)'],
    ['gemas-emocoes-reliquias#12', 'Uncut Support Gems', 'Uncut Support Gem (Level 5)'],
  ]) {
    const it = parseItem(byName(n));
    assert.deepEqual([it.itemClass, it.rarity, it.name, it.base, it.mods.length], [cls, 'Currency', name, '', 0], n);
  }
  const despair = parseItem(byName('gemas-emocoes-reliquias#5'));
  assert.deepEqual([despair.name, despair.properties.find((p) => p.label === 'Stack Size').value, despair.mods.length], ['Liquid Despair', '30/10', 0]);
});

test('relíquias mágicas: base tirada do nome pelos nomes dos afixos', () => {
  for (const [n, base, ilvl] of [
    ['gemas-emocoes-reliquias#9', 'Tapestry Relic', 62],
    ['gemas-emocoes-reliquias#10', 'Urn Relic', 64],
    ['gemas-emocoes-reliquias#11', 'Urn Relic', 61],
  ]) {
    const it = parseItem(byName(n));
    assert.deepEqual([it.rarity, it.base, it.itemLevel, it.prefixes, it.suffixes, it.maxAffixes], ['Magic', base, ilvl, 1, 1, 1], n);
  }
});

test('tábua normal (EXEMPLOS_ITENS): base = nome, implícito com duas linhas', () => {
  const it = parseItem(byName('EXEMPLOS_ITENS#1'));
  assert.deepEqual([it.itemClass, it.rarity, it.name, it.base, it.itemLevel], ['Tablet', 'Normal', 'Delirium Tablet', 'Delirium Tablet', 76]);
  assert.deepEqual(modTexts(it), [['Adds a Mirror of Delirium to a Map', '10 uses remaining']]);
});

test('modifiersPage: página do PoE2DB por classe e base', () => {
  assert.equal(modifiersPage(parseItem(byName('items/breach-ring.txt'))), 'Rings');
  assert.equal(modifiersPage(parseItem(byName('items/obliterator-bow.txt'))), 'Bows');
  assert.equal(modifiersPage(parseItem(byName('gemas-emocoes-reliquias#9'))), 'Tapestry Relic');
  assert.equal(modifiersPage(parseItem(byName('EXEMPLOS_ITENS#1'))), 'Delirium Tablet');
  assert.equal(modifiersPage({ ...parseItem(byName('items/breach-ring.txt')), itemClass: '  ' }), '');
});

test('scaleParts: arredonda como o jogo, mantém o "+" e escala números do texto', () => {
  const parts = [{ text: '+' }, { value: 28, min: 24, max: 30, shown: '+28' }, { text: ' to Spirit' }];
  scaleParts(parts, 40);
  assert.deepEqual(parts[1], { value: 39, min: 34, max: 42, shown: '+39' });
  const dec = [{ value: 4.88, min: 4.41, max: 5, shown: '4.88' }];
  scaleParts(dec, 20);
  assert.deepEqual(dec[0], { value: 5.86, min: 5.29, max: 6, shown: '5.86' });
  const neg = [{ value: -50, min: -50, max: -50, shown: '-50' }];
  scaleParts(neg, 10);
  assert.equal(neg[0].value, -55);
  const txt = [{ text: 'Adds 10 to 20 Fire Damage' }];
  scaleParts(txt, 50);
  assert.equal(txt[0].text, 'Adds 15 to 30 Fire Damage');
  const zero = [{ value: 7, min: 5, max: 9, shown: '7' }];
  scaleParts(zero, 0);
  assert.equal(zero[0].value, 7);
});

// ---------- not an item / broken text ----------

test('textos que não são item devolvem null sem erro', () => {
  for (const t of ['', '   ', '\n\n\n', '--------', '--------\n--------\n', 'Item Class:', 'item class: Rings', 'Rarity: Rare\nGolem Finger', '[Global] Exile: wtb headhunter 50 div', 'Itemclass: Rings']) {
    assert.equal(parseItem(t), null, JSON.stringify(t));
  }
});

test('lixo aleatório (500 textos) nunca lança erro', () => {
  const rnd = prng(7);
  const alphabet = 'ab {}()[]-–—:+%0123456789\n\r\t"Item Class: Rarity: Tier Modifier--------ㅤáé';
  for (let i = 0; i < 500; i++) {
    let s = i % 2 ? 'Item Class: Rings\n' : '';
    const len = Math.floor(rnd() * 400);
    for (let j = 0; j < len; j++) s += alphabet[Math.floor(rnd() * alphabet.length)];
    const it = parseItem(s);
    if (it) for (const v of allValues(it)) assert.ok(Number.isFinite(v), `NaN em ${JSON.stringify(s.slice(0, 80))}`);
  }
});

test('cortado em cada linha (todos os itens em inglês): sem erro e sem NaN', () => {
  for (const f of en) {
    const lines = f.text.split('\n');
    for (let n = 0; n <= lines.length; n++) {
      const it = parseItem(lines.slice(0, n).join('\n'));
      if (!it) continue;
      assert.equal(it.itemClass, parseItem(f.text).itemClass, `${f.name} cortado em ${n}`);
      for (const v of allValues(it)) assert.ok(Number.isFinite(v), `${f.name} cortado em ${n}: NaN`);
    }
  }
});

test('cortado em cada caractere (arco): sem erro, mods completos continuam iguais', () => {
  const text = byName('items/obliterator-bow.txt');
  const full = modTexts(parseItem(text));
  for (let i = 0; i <= text.length; i++) {
    const it = parseItem(text.slice(0, i));
    if (!it) continue;
    for (const v of allValues(it)) assert.ok(Number.isFinite(v), `cortado em ${i}: NaN`);
    // Every mod except the last one (possibly cut) is identical to the full read.
    modTexts(it).slice(0, -1).forEach((m, k) => assert.deepEqual(m, full[k], `cortado em ${i}, mod ${k}`));
  }
});

test('sem a seção de requisitos ou de ilvl: o resto continua igual', () => {
  const text = byName('items/breach-ring.txt');
  const full = parseItem(text);
  const noReq = parseItem(text.replace('Requires: Level 59\n--------\n', ''));
  assert.equal(noReq.levelReq, undefined);
  assert.deepEqual(noReq.mods, full.mods);
  const noIlvl = parseItem(text.replace('Item Level: 79\n--------\n', ''));
  assert.equal(noIlvl.itemLevel, undefined);
  assert.deepEqual(noIlvl.mods, full.mods);
  const headOnly = parseItem(text.split('\n--------\n')[0]);
  assert.deepEqual([headOnly.name, headOnly.base, headOnly.mods.length], ['Golem Finger', 'Breach Ring', 0]);
});

test('sem "Rarity:": item lido com raridade vazia, sem erro', () => {
  const it = parseItem(byName('items/breach-ring.txt').replace('Rarity: Rare\n', ''));
  assert.deepEqual([it.rarity, it.name, it.maxAffixes, it.mods.length], ['', 'Golem Finger', 0, 6]);
});

test('linha de mod desconhecida no fim vai para o último mod; os anteriores não mudam', () => {
  const text = byName('items/breach-ring.txt');
  const full = modTexts(parseItem(text));
  const it = modTexts(parseItem(text + '\nZorblax the Unreadable grants 12 Wibbles'));
  assert.deepEqual(it.slice(0, -1), full.slice(0, -1));
  assert.deepEqual(it.at(-1), [...full.at(-1), 'Zorblax the Unreadable grants 12 Wibbles']);
});

test('cabeçalho de mod em formato desconhecido abre um mod novo (não suja o anterior)', () => {
  const text = byName('items/breach-ring.txt').replace('{ Suffix Modifier "of Euphoria" (Tier: 2) — Mana }', '{ Mysterious Future Thing }');
  const it = parseItem(text);
  assert.equal(it.mods.length, 6);
  assert.deepEqual(modTexts(it)[4], ['+24 to Intelligence']);
  assert.deepEqual({ kind: it.mods[5].kind, lines: modTexts(it)[5] }, { kind: 'explicit', lines: ['59% increased Mana Regeneration Rate'] });
});

test('texto simples (Ctrl+C, sem cabeçalhos de mod): linhas com número viram mods', () => {
  const plain = byName('items/breach-ring.txt')
    .split('\n')
    .filter((l) => !l.startsWith('{'))
    .join('\n');
  const it = parseItem(plain);
  assert.equal(it.advanced, false);
  assert.deepEqual(modTexts(it).flat(), ['Maximum Quality is 50%', 'Adds 1 to 5 Lightning damage to Attacks', '+92 to maximum Mana', '+31 to Strength', '+24 to Intelligence', '59% increased Mana Regeneration Rate']);
});

// Not a bug: the game never copies doubled blank lines (artificial input). Documents current behaviour: parsing does not throw.
test('linhas em branco extras (entrada artificial): lê sem erro', () => {
  const it = parseItem(byName('items/breach-ring.txt').replace(/\n/g, '\n\n'));
  assert.ok(it);
  assert.equal(it.itemClass, 'Rings');
});

// Not a bug: the game never copies a header cut in half (artificial input). Documents current behaviour: the cut header stays as a line.
test('cabeçalho de mod cortado (entrada artificial): lê sem erro', () => {
  const text = byName('items/breach-ring.txt');
  const it = parseItem(text.slice(0, text.indexOf('(Tier: 9)') + 5));
  assert.ok(it);
  assert.deepEqual(modTexts(it).at(-1), ['{ Prefix Modifier "Humming" (Tier']);
});

// ---------- waystone reading (map-parser) ----------

const defs = JSON.parse(fs.readFileSync(path.join(root, 'renderer', 'public', 'data', 'map-mods.json'), 'utf8')).mods;

test('parseMap: item sem mods de mapa não quebra (anel)', () => {
  const info = parseMap(parseItem(byName('items/breach-ring.txt')), defs, () => 0, () => false);
  assert.equal(info.tier, undefined);
  assert.deepEqual(info.summary, []);
  assert.ok(info.unknown.length > 0);
  assert.equal(info.danger, 0);
});

test('parseMap: mods escondidos não aparecem; "000" escondido não conta perigo', () => {
  const ring = parseItem(byName('items/breach-ring.txt'));
  const info = parseMap(ring, defs, (id) => (id === '000' ? 4 : 0), (id) => id === '000');
  assert.equal(info.danger, 0);
  const shown = parseMap(ring, defs, (id) => (id === '000' ? 4 : 0), () => false);
  assert.equal(shown.danger, 4);
});

// ---------- Portuguese client ----------

const trade = loadTradeData();
const translate = await ptTranslator(trade);
if (!translate) {
  note('Sem as listas do trade salvas pelo app (price-data): parte em português pulada (abra uma checagem de preço em português e rode de novo).');
} else {
  // itens-pt#10: the singular bow rune "Ataques com arco disparam 1 flecha adicional" must be translated too.
  for (const f of pt) {
    test(`${f.name}: português traduzido e lido sem erro`, () => {
      assert.equal(isPtItemText(f.text), true);
      const t = translate(f.text);
      const it = parseItem(t);
      assert.ok(it, 'não leu');
      assert.match(it.rarity, /^(Normal|Magic|Rare|Unique|Currency|Gem)$/);
      for (const v of allValues(it)) assert.ok(Number.isFinite(v));
      assert.equal(untranslatedMods(f.text, t), 0, 'mods sem tradução');
      assert.deepEqual(parseItem(translate(f.text.replace(/\n/g, '\r\n'))), it, 'CRLF');
    });
  }

  // Uncut gem classes ("Gemas de Reforço Brutas"...) come from names-pt.json.
  test('classe do item traduzida para o inglês em todos os itens em português', () => {
    const left = pt.map((f) => parseItem(translate(f.text)).itemClass).filter((c) => /[áéíóúãõç]|Gemas|Moedas|Brutas/i.test(c));
    assert.deepEqual(left, []);
  });

  test('pedra-guia T16 (português): tier pelo nome da base, propriedades e mods do mapa', () => {
    const it = parseItem(translate(byName('itens-pt#2')));
    assert.deepEqual([it.itemClass, it.base, it.itemLevel, it.corrupted, it.mods.length], ['Waystones', 'Waystone (Tier 16)', 80, true, 6]);
    const info = parseMap(it, defs, () => 1, () => false);
    assert.equal(info.tier, 16);
    assert.deepEqual(info.summary.map((s) => s.prop), ['Revives Available', 'Item Rarity', 'Monster Pack Size', 'Monster Rarity', 'Monster Effectiveness', 'Waystone Drop Chance']);
    assert.deepEqual(info.unknown, []);
    assert.deepEqual(info.mods.map((m) => m.id).sort(), ['031', '034', '039', '041', '042', '058']);
    assert.equal(info.mods.find((m) => m.id === '031').value, '221%/+25%');
    assert.equal(info.danger, 1);
  });

  test('pedra-guia: mod escondido some da lista e a ordem segue o perigo', () => {
    const it = parseItem(translate(byName('itens-pt#2')));
    const info = parseMap(it, defs, (id) => (id === '042' ? 3 : 1), (id) => id === '031');
    assert.ok(!info.mods.some((m) => m.id === '031'));
    assert.equal(info.mods[0].id, '042');
    assert.equal(info.danger, 3);
  });

  test('mesmo item nos dois idiomas: arco e Headhunter com as mesmas linhas de mod', () => {
    for (const [p, e] of [
      ['itens-pt#12', 'items/headhunter.txt'],
      ['itens-pt#10', 'items/obliterator-bow.txt'],
    ]) {
      const a = parseItem(translate(byName(p)));
      const b = parseItem(byName(e));
      assert.deepEqual([a.itemClass, a.rarity, a.base, a.itemLevel, a.levelReq], [b.itemClass, b.rarity, b.base, b.itemLevel, b.levelReq], p);
      assert.deepEqual(a.mods.map((m) => m.kind + '/' + (m.origin ?? '')), b.mods.map((m) => m.kind + '/' + (m.origin ?? '')), p);
    }
  });
}

test('item que o personagem não pode usar: o aviso não vira o nome', () => {
  const it = parseItem(byName('items/snare-trap-cannot-use.txt'));
  assert.deepEqual([it.itemClass, it.rarity, it.name, it.base, it.itemLevel], ['Traps', 'Rare', 'Dread Tool', 'Snare Trap', 53]);
  const pt = parseItem('Item Class: Traps\nRarity: Rare\nVocê não pode usar este item. Os efeitos serão ignorados.\n--------\nDread Tool\nSnare Trap\n--------\nItem Level: 53');
  assert.deepEqual([pt.name, pt.base, pt.itemLevel], ['Dread Tool', 'Snare Trap', 53]);
});

test('1.0: "Unidentified (Tier 2)" marca não identificado com o tier, e a base vem da linha única', () => {
  const it = parseItem(byName('items/cryptic-helm-unidentified-tier.txt'));
  assert.deepEqual([it.unidentified, it.unidTier, it.base, it.itemLevel], [true, 2, 'Cryptic Helm', 71]);
  const old = parseItem('Item Class: Helmets\nRarity: Rare\nCryptic Helm\n--------\nItem Level: 71\n--------\nUnidentified');
  assert.deepEqual([old.unidentified, old.unidTier], [true, null]);
});

done();
