// Price check filters (price-check/filters/*) built from the real texts copied from the game.
// The part that matches mods needs the trade lists the app saved (open one price check before running); without them it is skipped.
// Usage: node --no-warnings scripts/test-price-filters.mjs
import assert from 'node:assert/strict';
import { EMPTY_DATA, loadFixtures, loadTradeData, makePriceData, ptTranslator, runner } from './item-fixtures.mjs';

const { parseItem } = await import('../renderer/src/parser/item-parser.ts');
const { buildPlan } = await import('../renderer/src/web/price-check/filters/create-plan.ts');
const { createBasePlan } = await import('../renderer/src/web/price-check/filters/create-item-filters.ts');
const { applyRange } = await import('../renderer/src/web/price-check/filters/adjust-filters.ts');
const { withRange, propRange, value, bounds, num, avgRange, nf, typesFor } = await import('../renderer/src/web/price-check/filters/util.ts');
const { pseudoFilters } = await import('../renderer/src/web/price-check/filters/pseudo/pseudo-mods.ts');
const { emptyModifierFilter } = await import('../renderer/src/web/price-check/filters/pseudo/empty-modifiers.ts');
const { propertyFilters, applyQuality } = await import('../renderer/src/web/price-check/filters/pseudo/item-property.ts');
const { mapFilters } = await import('../renderer/src/web/price-check/filters/pseudo/map-property.ts');
const { canonicalClass } = await import('../renderer/src/web/price-check/filters/item-classes.ts');

const { test, note, done } = runner('filtros do price check');
const fixtures = loadFixtures();
const byName = (n) => fixtures.find((f) => f.name === n).text;
const EXACT = 0;
const BROAD = 10;

// Range sanity shared by every plan.
function checkRanges(label, plan, range) {
  for (const s of plan.stats) {
    for (const k of ['value', 'min', 'max']) if (s[k] !== null && s[k] !== undefined) assert.ok(Number.isFinite(s[k]), `${label}: ${s.text}.${k} = ${s[k]}`);
    if (s.min !== null && s.max !== null) assert.ok(s.min <= s.max, `${label}: ${s.text} min ${s.min} > max ${s.max}`);
    if (s.value === null || s.option !== undefined) continue;
    if (s.propKey === 'reload_time') {
      assert.ok(s.max >= s.value, `${label}: recarga ${s.max} < ${s.value}`);
      continue;
    }
    assert.ok(s.min <= s.value + 1e-9, `${label}: ${s.text} min ${s.min} > valor ${s.value}`);
    const fixed = plan.fixedRange || range === EXACT;
    if (fixed) assert.ok(s.value - s.min < 0.011, `${label}: exato mas ${s.text} min ${s.min} != ${s.value}`);
    else assert.ok(s.min >= (s.value >= 0 ? s.value * 0.9 : s.value * 1.1) - 1.01, `${label}: amplo demais em ${s.text}: ${s.min}`);
  }
  for (const n of ['ilvl', 'quality', 'gemLevel', 'tier', 'sockets', 'gemSockets']) {
    const f = plan.filters[n];
    for (const k of ['min', 'max']) if (f[k] !== null) assert.ok(Number.isFinite(f[k]), `${label}: filtro ${n}.${k}`);
    if (f.enabled) assert.ok(f.min !== null || f.max !== null, `${label}: filtro ${n} ligado sem valor`);
  }
}

// ---------- pure helpers ----------

test('withRange: exato mantém o valor; amplo baixa 10% arredondando para baixo na precisão do valor', () => {
  assert.deepEqual(withRange(62, EXACT), { min: 62, max: null });
  assert.deepEqual(withRange(62, BROAD), { min: 55, max: null });
  assert.deepEqual(withRange(1.5, BROAD), { min: 1.3, max: null });
  assert.deepEqual(withRange(4.88, BROAD), { min: 4.39, max: null });
  assert.deepEqual(withRange(0.15, 100 - 300), { min: 0.45, max: null }); // float noise 0.15 * 3
  assert.deepEqual(withRange(-50, BROAD), { min: -55, max: null });
  assert.deepEqual(withRange(0, BROAD), { min: 0, max: null });
  assert.equal(withRange(1.23456, EXACT).min, 1.23); // the game shows at most two decimals
});

test('propRange: recarga só com máximo (menor é melhor), o resto só com mínimo', () => {
  assert.deepEqual(propRange('reload_time', 0.8, BROAD), { min: null, max: 0.88 });
  assert.deepEqual(propRange('aps', 1.1, BROAD), { min: 0.99, max: null });
  assert.deepEqual(propRange('crit', 9.88, EXACT), { min: 9.88, max: null });
});

test('value, bounds, num, avgRange e nf', () => {
  assert.equal(value([]), null);
  assert.equal(value([7]), 7);
  assert.equal(value([96, 151]), 123.5);
  assert.equal(bounds([{ text: 'x' }]), null);
  assert.deepEqual(bounds([{ value: 96, min: 88, max: 101 }, { text: ' to ' }, { value: 151, min: 133, max: 154 }]), { lo: 110.5, hi: 127.5 });
  assert.equal(num('+20%'), 20);
  assert.equal(num('1,25'), 1.25);
  assert.equal(num(undefined), null);
  assert.equal(num('abc'), null);
  assert.equal(avgRange('96-151 (fire), 10-228 (lightning)'), 242.5);
  assert.equal(avgRange(''), 0);
  assert.deepEqual(nf(0, true), { enabled: false, min: 0, max: null });
  assert.deepEqual(nf(5, true), { enabled: true, min: 5, max: null });
});

test('typesFor: origem do mod decide os tipos procurados no site', () => {
  assert.deepEqual(typesFor({ kind: 'prefix', origin: 'fractured', lines: [] }), ['fractured', 'explicit']);
  assert.deepEqual(typesFor({ kind: 'suffix', origin: 'crafted', lines: [] }), ['crafted', 'explicit']);
  assert.deepEqual(typesFor({ kind: 'suffix', origin: 'desecrated', lines: [] }), ['desecrated', 'explicit']);
  assert.deepEqual(typesFor({ kind: 'implicit', lines: [] }), ['implicit', 'explicit']);
  assert.deepEqual(typesFor({ kind: 'rune', lines: [] }), ['rune', 'implicit']);
  assert.deepEqual(typesFor({ kind: 'enchant', origin: 'corrupted', lines: [] }), ['enchant']);
});

test('canonicalClass: singular e plural do jogo', () => {
  assert.equal(canonicalClass('Tablet'), 'Tablets');
  assert.equal(canonicalClass('Rings'), 'Rings');
  assert.equal(canonicalClass(' Bows '), 'Bows');
  assert.equal(canonicalClass('Tower Augment'), 'Tablets');
  assert.equal(canonicalClass('Something New'), 'Something New');
  assert.equal(canonicalClass(''), '');
});

const stat = (key, v, extra = {}) => ({ key, kind: 'stat', tradeId: 'explicit.' + key, tag: 'explicit', text: key.replace('#', v), value: v, enabled: false, min: v, max: null, ...extra });

test('pseudoFilters: resistências somadas, vida com força x2, mods somados vão para "Ocultos"', () => {
  const fire = stat('#% to fire resistance', 30);
  const all = stat('#% to all elemental resistances', 10);
  const life = stat('# to maximum life', 50);
  const str = stat('# to strength', 20);
  const out = pseudoFilters([fire, all, life, str], EXACT);
  const by = Object.fromEntries(out.map((s) => [s.tradeId, s]));
  assert.equal(by['pseudo.pseudo_total_elemental_resistance'].value, 60);
  assert.equal(by['pseudo.pseudo_total_life'].value, 90);
  assert.equal(by['pseudo.pseudo_total_fire_resistance'].value, 40);
  assert.equal(by['pseudo.pseudo_total_fire_resistance'].hidden, true);
  assert.ok(fire.hidden && all.hidden && life.hidden && str.hidden);
  assert.ok(!out.some((s) => s.tradeId === 'pseudo.pseudo_total_strength'), 'força já usada na vida');
});

test('pseudoFilters: runas, valores nulos e lista vazia não somam', () => {
  assert.deepEqual(pseudoFilters([], BROAD), []);
  assert.deepEqual(pseudoFilters([stat('#% to fire resistance', 30, { tag: 'rune' }), stat('# to maximum life', null)], BROAD), []);
});

test('pseudoFilters: movimento só do implícito não vira pseudo; empate de elementos não gera "maior elemento"', () => {
  assert.deepEqual(pseudoFilters([stat('#% increased movement speed', 10, { tag: 'implicit' })], EXACT), []);
  const out = pseudoFilters([stat('#% to fire resistance', 20), stat('#% to cold resistance', 20)], EXACT);
  assert.deepEqual(out.map((s) => s.tradeId), ['pseudo.pseudo_total_elemental_resistance']);
});

const ring = parseItem(byName('items/breach-ring.txt'));
const bow = parseItem(byName('items/obliterator-bow.txt'));

test('emptyModifierFilter: anel raro com 2 prefixos = 1 prefixo vazio; cheio, corrompido ou normal = nada', () => {
  const e = emptyModifierFilter(ring, [], false, false);
  assert.deepEqual({ id: e.tradeId, text: e.text, v: e.value, on: e.enabled, hidden: e.hidden }, { id: 'pseudo.pseudo_number_of_empty_prefix_mods', text: '1 Empty Prefix Modifiers', v: 1, on: false, hidden: true });
  assert.equal(emptyModifierFilter(ring, [], false, true).enabled, true);
  assert.equal(emptyModifierFilter(bow, [], false, false), null);
  assert.equal(emptyModifierFilter({ ...ring, corrupted: true }, [], false, false), null);
  assert.equal(emptyModifierFilter(ring, [], true, false), null);
  assert.equal(emptyModifierFilter(parseItem(byName('gemas-emocoes-reliquias#9')), [], false, false), null);
  assert.equal(emptyModifierFilter(parseItem(byName('EXEMPLOS_ITENS#1')), [], false, false), null);
});

test('emptyModifierFilter: runa "+1 Suffix Modifier allowed" abre um sufixo a mais', () => {
  const runeStat = { ...stat('# suffix modifier allowed', 1), text: '+1 Suffix Modifier allowed' };
  const full = { ...ring, prefixes: 3, suffixes: 3 };
  assert.equal(emptyModifierFilter(full, [], false, false), null);
  const e = emptyModifierFilter(full, [runeStat], false, false);
  assert.deepEqual([e.tradeId, e.value], ['pseudo.pseudo_number_of_empty_suffix_mods', 1]);
});

test('propertyFilters (arco): DPS físico, elemental e total pelas propriedades', () => {
  const props = Object.fromEntries(propertyFilters(bow, EXACT).map((s) => [s.propKey, s]));
  assert.ok(Math.abs(props.pdps.value - 296.5 * 1.1) < 1e-9);
  assert.ok(Math.abs(props.edps.value - 242.5 * 1.1) < 1e-9);
  assert.ok(Math.abs(props.dps.value - 539 * 1.1) < 1e-9);
  assert.equal(props.dps.text, 'Total DPS: 592.9');
  assert.equal(props.dps.enabled, true);
  assert.deepEqual([props.aps.min, props.crit.min, props.aps.enabled], [1.1, 9.88, false]);
  assert.deepEqual(propertyFilters(ring, BROAD), []);
});

test('applyQuality: simular qualidade igual à atual não muda nada; 0% sobe para 20%', () => {
  const plan = { stats: propertyFilters(bow, EXACT), simQuality: null };
  const same = applyQuality(plan, bow, 20, EXACT);
  assert.equal(same.simQuality, null);
  assert.deepEqual(same.stats.map((s) => s.value), plan.stats.map((s) => s.value));
  const zero = { ...bow, quality: 0 };
  const up = applyQuality({ stats: propertyFilters(zero, EXACT), simQuality: null }, zero, 20, EXACT);
  const pd = up.stats.find((s) => s.propKey === 'pdps');
  // 179% increased Physical Damage: base / (100 + 0 + 179) * (100 + 20 + 179)
  assert.ok(Math.abs(pd.value - 326.15 * (299 / 279)) < 1e-6, String(pd.value));
  assert.equal(up.simQuality, 20);
});

test('createBasePlan: raridade, ilvl, qualidade e encaixes do anel e do arco', () => {
  const r = createBasePlan(ring);
  assert.deepEqual([r.mode, r.category, r.baseType, r.title, r.subtitle, r.filters.ilvl.min, r.filters.rarity.value], ['search', 'accessory.ring', 'Breach Ring', 'Golem Finger', 'Breach Ring', 79, 'nonunique']);
  const b = createBasePlan(bow);
  assert.deepEqual([b.sockets.total, b.sockets.empty, b.filters.sockets.enabled, b.filters.quality.min], [2, 0, false, 20]);
  const normal = createBasePlan(parseItem(byName('EXEMPLOS_ITENS#1')));
  assert.deepEqual([normal.rarity, normal.subtitle, normal.filters.rarity.value], ['Normal', '', 'normal']);
});

test('sem as listas do site: nenhuma linha reconhecida, todas em "não reconhecidas", sem erro', () => {
  for (const f of fixtures.filter((x) => x.lang === 'en')) {
    const it = parseItem(f.text);
    for (const preset of ['pseudo', 'base']) {
      const plan = buildPlan(it, EMPTY_DATA, BROAD, preset);
      checkRanges(f.name, plan, BROAD);
      if (plan.mode !== 'search' || plan.gem) continue;
      assert.ok(!plan.stats.some((s) => s.kind === 'stat' && s.tag !== 'pseudo'), `${f.name}: stat sem lista do site`);
    }
  }
  const p = buildPlan(ring, EMPTY_DATA, BROAD);
  assert.equal(p.unmatched.length, 6);
});

test('gemas: nível 21 e qualidade 20 ligados; 2 encaixes não', () => {
  const plan = buildPlan(parseItem(byName('gemas-emocoes-reliquias#1')), EMPTY_DATA, BROAD);
  assert.deepEqual([plan.gem, plan.baseType, plan.subtitleLevel], ['Ball Lightning', null, 21]);
  assert.deepEqual([plan.filters.gemLevel, plan.filters.quality.enabled, plan.filters.gemSockets.enabled], [{ enabled: true, min: 21, max: null }, true, false]);
  const sup = buildPlan(parseItem(byName('gemas-emocoes-reliquias#2')), EMPTY_DATA, BROAD);
  assert.deepEqual([sup.gem, sup.filters.gemLevel.enabled, sup.filters.quality.enabled], ['Shock Conduction', false, false]);
});

test('applyRange: exato e amplo refazem só os mínimos; tábua (faixa fixa) não muda', () => {
  const plan = buildPlan(bow, EMPTY_DATA, BROAD);
  const exact = applyRange(plan, EXACT);
  checkRanges('arco exato', exact, EXACT);
  checkRanges('arco amplo', applyRange(exact, BROAD), BROAD);
  assert.notEqual(exact, plan, 'applyRange devolve um plano novo');
  const fixed = { ...plan, fixedRange: true };
  assert.equal(applyRange(fixed, EXACT), fixed);
  const opt = { ...plan, stats: [{ ...stat('x #', 3), option: 7 }] };
  assert.deepEqual(applyRange(opt, EXACT).stats[0], opt.stats[0]);
});

// ---------- with the trade lists: every real item ----------

const trade = loadTradeData();
if (!trade) {
  note('Sem as listas do trade salvas pelo app (price-data): parte com o site pulada (abra uma checagem de preço e rode de novo).');
  done();
} else {
  const data = await makePriceData(trade.en);
  const translate = await ptTranslator(trade);
  const read = (n) => {
    const f = fixtures.find((x) => x.name === n);
    return parseItem(f.lang === 'pt' ? translate(f.text) : f.text);
  };
  const usable = fixtures.filter((f) => f.lang === 'en' || translate);
  if (!translate) note('Sem trade-data-pt.json: itens em português pulados.');
  const plans = new Map();
  for (const f of usable) for (const range of [EXACT, BROAD]) for (const preset of ['pseudo', 'base']) plans.set(`${f.name}|${range}|${preset}`, buildPlan(read(f.name), data, range, preset));
  const plan = (n, range = BROAD, preset = 'pseudo') => plans.get(`${n}|${range}|${preset}`);

  for (const f of usable) {
    test(`${f.name}: filtros criados nos 4 modos (exato/amplo x pseudo/base) com faixas válidas`, () => {
      for (const range of [EXACT, BROAD]) {
        for (const preset of ['pseudo', 'base']) {
          const p = plan(f.name, range, preset);
          assert.ok(['search', 'bulk', 'unsupported'].includes(p.mode));
          checkRanges(`${f.name} ${range}/${preset}`, p, range);
          for (const s of p.stats) {
            if (s.kind === 'stat') assert.match(s.tradeId, /^(pseudo|explicit|implicit|fractured|crafted|enchant|rune|desecrated|sanctum|skill)\.\S+$/, s.text);
            if (s.alt) assert.notEqual(s.alt, s.tradeId);
            if (s.enabled) assert.ok(!s.hidden, `${s.text}: ligado mas oculto`);
          }
          if (preset === 'base' && !p.canBase) assert.equal(p.preset, 'pseudo');
          const back = applyRange(p, range === EXACT ? BROAD : EXACT);
          checkRanges(`${f.name} ${preset} trocado`, back, range === EXACT ? BROAD : EXACT);
        }
      }
    });
    // Same stat from two mods is summed like EE2 (itens-pt#13: 106% + 36% increased Evasion Rating).
    test(`${f.name}: sem filtros repetidos (mesmo id do site)`, () => {
      const p = plan(f.name);
      const ids = p.stats.filter((s) => s.tradeId).map((s) => s.tradeId);
      assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), []);
    });
  }

  test('anel raro: pseudo de mana (92 + 24 Int x2) e atributos; preset base liga implícito e afixo vazio', () => {
    const p = plan('items/breach-ring.txt');
    const ids = p.stats.filter((s) => s.tag === 'pseudo').map((s) => [s.tradeId, s.value]);
    assert.deepEqual(ids, [
      ['pseudo.pseudo_total_mana', 140],
      ['pseudo.pseudo_total_strength', 31],
      ['pseudo.pseudo_total_intelligence', 24],
      ['pseudo.pseudo_number_of_empty_prefix_mods', 1],
    ]);
    assert.deepEqual(p.unmatched, []);
    assert.equal(p.canBase, true);
    const b = plan('items/breach-ring.txt', BROAD, 'base');
    assert.deepEqual([b.preset, b.filters.byBase, b.filters.ilvl, b.filters.rarity, b.filters.noFractured], ['base', true, { enabled: true, min: 79, max: null }, { enabled: true, value: 'nonunique' }, true]);
    assert.deepEqual(b.stats.filter((s) => s.enabled).map((s) => s.tradeId), ['implicit.stat_275498888', 'pseudo.pseudo_number_of_empty_prefix_mods']);
    assert.ok(b.stats.filter((s) => s.tag === 'explicit').every((s) => s.hidden), 'raro com 5 mods: explícitos ocultos no preset base');
  });

  test('arco: fraturado/profanado/criado com o id normal como alternativa; preset base recusado (tem mod criado)', () => {
    const p = plan('items/obliterator-bow.txt');
    const by = (t) => p.stats.find((s) => s.text === t);
    assert.deepEqual([by('179% increased Physical Damage').origin, by('179% increased Physical Damage').alt, by('179% increased Physical Damage').anyOrigin], ['fractured', 'explicit.stat_1509134228', true]);
    assert.equal(by('+24% to Critical Damage Bonus').origin, 'desecrated');
    assert.equal(by('+2 to Level of all Attack Skills').origin, 'crafted');
    assert.equal(by('50% reduced Projectile Range').value, -50);
    assert.equal(by('Bow Attacks fire an additional Arrow').value, 1);
    assert.equal(by('Adds 96 to 151 Fire Damage').value, 123.5);
    assert.deepEqual(p.unmatched, []);
    assert.equal(p.canBase, false);
    assert.deepEqual(p.stats.filter((s) => s.enabled).map((s) => s.propKey), ['dps', 'edps']);
  });

  test('Headhunter: único sem pseudo; mods com faixa ligados, o sem número não', () => {
    const p = plan('items/headhunter.txt');
    assert.deepEqual(p.unique, { name: 'Headhunter', type: 'Heavy Belt' });
    assert.equal(p.category, null);
    assert.ok(!p.stats.some((s) => s.tag === 'pseudo'));
    assert.deepEqual(p.stats.filter((s) => !s.enabled).map((s) => s.text), ['When you kill a Rare monster, you gain its Modifiers for 60 seconds']);
    assert.deepEqual(plan('items/headhunter.txt', BROAD, 'base').preset, 'pseudo');
  });

  test('Pillar: melhoria de corrupção ligada e marcada como corrompida', () => {
    const p = plan('items/pillar-of-the-caged-god.txt');
    const en = p.stats.find((s) => s.tag === 'enchant');
    assert.deepEqual([en.origin, en.enabled, en.value], ['corrupted', true, 24.5]);
    assert.deepEqual(p.unmatched, []);
  });

  test('emoções, Orbe do Caos e gemas brutas em português: troca em massa (bulk) com o id certo', () => {
    const want = {
      'gemas-emocoes-reliquias#5': 'liquid-despair',
      'gemas-emocoes-reliquias#6': 'potent-liquid-contempt',
      'gemas-emocoes-reliquias#7': 'diluted-liquid-greed',
      'gemas-emocoes-reliquias#8': 'ancient-potent-liquid-ferocity',
      'itens-pt#6': 'chaos',
    };
    if (translate) Object.assign(want, { 'gemas-emocoes-reliquias#14': 'uncut-support-gem-5', 'gemas-emocoes-reliquias#17': 'liquid-despair', 'gemas-emocoes-reliquias#18': 'ancient-concentrated-liquid-isolation' });
    for (const [n, id] of Object.entries(want)) {
      if (!plans.has(`${n}|${BROAD}|pseudo`)) continue;
      const p = plan(n);
      assert.deepEqual([p.mode, p.bulk?.id], ['bulk', id], n);
      assert.ok(p.bulk.stack >= 1);
    }
    assert.equal(plan('gemas-emocoes-reliquias#5').bulk.stack, 30);
  });

  // The game writes the level in the name ("Uncut Spirit Gem (Level 18)").
  test('gemas brutas em inglês: troca em massa (bulk) no nível certo', () => {
    for (const [n, id] of [
      ['gemas-emocoes-reliquias#3', 'uncut-spirit-gem-18'],
      ['gemas-emocoes-reliquias#4', 'uncut-skill-gem-17'],
      ['gemas-emocoes-reliquias#12', 'uncut-support-gem-5'],
    ]) {
      const p = plan(n);
      assert.deepEqual([p.mode, p.bulk?.id, p.gem], ['bulk', id, null], n);
    }
  });

  // The site lists relic mods under "sanctum" (same as EE2).
  test('relíquias: mods reconhecidos (grupo sanctum do site)', () => {
    const p = plan('gemas-emocoes-reliquias#9');
    assert.deepEqual(p.unmatched, []);
    assert.deepEqual(p.stats.filter((s) => s.kind === 'stat').map((s) => s.tradeId).sort(), ['sanctum.stat_2287831219', 'sanctum.stat_3226329527']);
  });

  test('relíquia mágica: sem preset base e sem afixo vazio (está cheia)', () => {
    const p = plan('gemas-emocoes-reliquias#10', BROAD, 'base');
    assert.deepEqual([p.canBase, p.preset, p.category], [false, 'pseudo', 'sanctum.relic']);
    assert.ok(!p.stats.some((s) => /Empty/.test(s.text)));
  });

  test('tábua normal (inglês): busca pela base, raridade normal, usos como pseudo', () => {
    const p = plan('EXEMPLOS_ITENS#1');
    assert.deepEqual([p.mode, p.filters.byBase, p.baseType, p.filters.rarity, p.fixedRange], ['search', true, 'Delirium Tablet', { enabled: true, value: 'normal' }, true]);
    assert.deepEqual(p.stats.map((s) => [s.tradeId, s.min, s.enabled]), [['pseudo.pseudo_number_of_uses_remaining', 10, true]]);
  });

  // Tablet implicits ("Adds a Mirror of Delirium to a Map") come with the base and must not go to debug.log.
  test('tábuas: o implícito do tipo da tábua não vira linha não reconhecida', () => {
    for (const n of ['EXEMPLOS_ITENS#1', ...(translate ? ['EXEMPLOS_ITENS#2', 'itens-pt#7'] : [])]) assert.deepEqual(plan(n).unmatched, [], n);
  });

  if (translate) {
    test('tábua rara (português): todos os mods ligados com a faixa fixa', () => {
      for (const range of [EXACT, BROAD]) {
        const p = plan('itens-pt#7', range);
        const mods = p.stats.filter((s) => s.tag === 'explicit');
        assert.equal(mods.length, 5);
        assert.ok(mods.every((s) => s.enabled && (s.value === null || s.min === s.value)));
        assert.ok(!p.stats.some((s) => /Empowers/.test(s.text)));
      }
    });

    test('pedra-guia: propriedades do mapa todas desligadas (EE2), mods ocultos', () => {
      const p = plan('itens-pt#2');
      assert.equal(p.isWaystone, true);
      assert.deepEqual(p.stats.filter((s) => s.kind === 'map').map((s) => [s.propKey, s.value, s.enabled]), [
        ['map_iir', 15, false],
        ['map_packsize', 16, false],
        ['map_rare_monsters', 36, false],
        ['map_magic_monsters', 13, false],
        ['map_bonus', 75, false],
      ]);
      assert.ok(p.stats.filter((s) => s.kind === 'stat').every((s) => s.hidden && !s.enabled));
      assert.deepEqual(mapFilters(read('itens-pt#2'), EXACT).map((s) => s.min), [15, 16, 36, 13, 75]);
    });

    // The game text has the tier only in the base ("Waystone (Tier 16)").
    test('pedra-guia T16: tier 16 ou maior (EE2)', () => {
      const p = plan('itens-pt#2');
      assert.deepEqual(p.filters.tier, { enabled: true, min: 16, max: null });
      assert.equal(p.title, 'Waystone (Tier 16)');
    });

    test('botas (português): pseudo de resistência e movimento e as duas defesas (EE2) ligados; mods somados ocultos', () => {
      const p = plan('itens-pt#1');
      assert.deepEqual(p.stats.filter((s) => s.kind === 'prop' && s.enabled).map((s) => s.propKey), ['ar', 'ev']);
      const on = p.stats.filter((s) => s.enabled && s.kind !== 'prop').map((s) => [s.tradeId, s.value]);
      assert.deepEqual(on, [
        ['pseudo.pseudo_total_elemental_resistance', 38],
        ['pseudo.pseudo_increased_movement_speed', 35],
      ]);
      assert.ok(p.stats.find((s) => s.text === '+38% to Fire Resistance').hidden);
      assert.deepEqual(p.unmatched, []);
    });

    test('peitoral corrompido: resistências 41 + 39 = 80; preset base recusado (corrompido)', () => {
      const p = plan('itens-pt#13');
      assert.equal(p.stats.find((s) => s.tradeId === 'pseudo.pseudo_total_elemental_resistance').value, 80);
      assert.equal(p.canBase, false);
      assert.equal(p.stats.find((s) => s.propKey === 'es'), undefined);
      assert.equal(p.stats.find((s) => s.propKey === 'ev').value, 3273);
    });

    test('Chama Sagrada (corrompida duas vezes): nenhum mod ligado, preço pelo tipo', () => {
      const p = plan('itens-pt#5');
      assert.equal(p.statsIgnored, true);
      assert.ok(p.stats.filter((s) => s.kind === 'stat').every((s) => !s.enabled));
    });

    test('Vocação do Caça-runas: com 2 mods visíveis sem faixa, os dois ligados; runas não', () => {
      const p = plan('itens-pt#4');
      assert.deepEqual(p.stats.filter((s) => s.enabled).map((s) => s.tradeId), ['explicit.stat_326412910', 'explicit.stat_704409219']);
      assert.ok(p.stats.filter((s) => s.tag === 'rune').every((s) => !s.enabled));
    });

    // Covers the singular rune "Ataques com arco disparam 1 flecha adicional" and the "Concede Habilidade" lines.
    test('mesmo item nos dois idiomas: os mesmos ids do site (arco e Headhunter)', () => {
      for (const [a, b] of [
        ['itens-pt#12', 'items/headhunter.txt'],
        ['itens-pt#10', 'items/obliterator-bow.txt'],
      ]) {
        const ids = (n) => plan(n).stats.map((s) => s.tradeId).filter(Boolean).sort();
        assert.deepEqual(ids(a), ids(b), a);
        assert.deepEqual(plan(a).unmatched, [], a);
      }
      assert.deepEqual([...plan('itens-pt#4').unmatched, ...plan('itens-pt#5').unmatched], []);
    });
  }

  test('variações quebradas dos itens reais: plano criado sem erro e com faixas válidas', () => {
    for (const f of usable) {
      const text = f.lang === 'pt' ? translate(f.text) : f.text;
      const lines = text.split('\n');
      const variants = [text.replace(/\n/g, '\n\n'), lines.slice(0, Math.ceil(lines.length / 2)).join('\n'), text + '\nTotally Unknown Line 99', text.replace(/\d/g, '9'), text.replace(/\(\d+(?:\.\d+)?-\d+(?:\.\d+)?\)/g, '')];
      for (const [i, v] of variants.entries()) {
        const it = parseItem(v);
        if (!it) continue;
        for (const range of [EXACT, BROAD]) checkRanges(`${f.name} variação ${i}`, buildPlan(it, data, range), range);
      }
    }
  });

  done();
}
