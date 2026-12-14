// Trade site query (price-check/trade/pathofexile-trade.ts, pathofexile-bulk.ts) and result rows (listing-rows.ts, price-tip.ts).
// Queries from the real items need the trade lists the app saved (open one price check before running); without them that part is skipped.
// Usage: node --no-warnings scripts/test-trade-query.mjs
import assert from 'node:assert/strict';
import { EMPTY_DATA, LISTINGS, checkQuery, loadFixtures, loadTradeData, makePriceData, ptTranslator, runner } from './item-fixtures.mjs';

const { parseItem } = await import('../renderer/src/parser/item-parser.ts');
const { buildPlan } = await import('../renderer/src/web/price-check/filters/create-plan.ts');
const { buildSearchQuery, statIds, impliedRarity } = await import('../renderer/src/web/price-check/trade/pathofexile-trade.ts');
const { buildExchangeQuery } = await import('../renderer/src/web/price-check/trade/pathofexile-bulk.ts');
const { toListingRows, groupListings, timeAgo, sellerStatus, normalizedPrice } = await import('../renderer/src/web/price-check/trade/listing-rows.ts');
const { cleanMarkup, toTip } = await import('../renderer/src/web/price-check/trade/price-tip.ts');

const { test, note, done } = runner('busca no trade');
const fixtures = loadFixtures();
const byName = (n) => fixtures.find((f) => f.name === n).text;
const clone = (o) => JSON.parse(JSON.stringify(o));

// ---------- query from plans without the site lists ----------

const ring = parseItem(byName('items/breach-ring.txt'));
const basePlan = () => buildPlan(ring, EMPTY_DATA, 10);
const sf = (o) => ({ key: o.tradeId, kind: 'stat', tag: 'explicit', text: 't', value: 10, enabled: true, min: 9, max: null, ...o });

test('busca básica: categoria, status escolhido, collapse e ordenação', () => {
  for (const l of LISTINGS) {
    const q = buildSearchQuery(basePlan(), l);
    checkQuery(l, q, false);
    assert.equal(q.query.status.option, l);
  }
  const q = buildSearchQuery(basePlan(), 'online');
  // Rarity choice off: still no uniques (like EE2).
  assert.deepEqual(q.query.filters.type_filters.filters, { category: { option: 'accessory.ring' }, rarity: { option: 'nonunique' } });
  assert.equal(q.query.type, undefined);
});

test('pela base: "type" no lugar da categoria; único: nome, tipo e raridade; foil', () => {
  const p = basePlan();
  p.filters.byBase = true;
  const q = buildSearchQuery(p, 'online');
  assert.equal(q.query.type, 'Breach Ring');
  assert.deepEqual(q.query.filters.type_filters.filters, { rarity: { option: 'nonunique' } });
  const hh = buildPlan(parseItem(byName('items/headhunter.txt')), EMPTY_DATA, 10);
  const u = buildSearchQuery(hh, 'online');
  assert.deepEqual([u.query.name, u.query.type, u.query.filters.type_filters.filters.rarity], ['Headhunter', 'Heavy Belt', { option: 'unique' }]);
  hh.filters.foil = 'yes';
  assert.deepEqual(buildSearchQuery(hh, 'online').query.filters.type_filters.filters.rarity, { option: 'uniquefoil' });
});

test('gema: "type" é o nome da gema; nível e qualidade em misc/type', () => {
  const g = buildPlan(parseItem(byName('gemas-emocoes-reliquias#1')), EMPTY_DATA, 10);
  const q = buildSearchQuery(g, 'online');
  checkQuery('gema', q, false);
  assert.equal(q.query.type, 'Ball Lightning');
  assert.deepEqual(q.query.filters.misc_filters.filters.gem_level, { min: 21 });
  assert.deepEqual(q.query.filters.type_filters.filters.quality, { min: 20 });
});

test('filtros do item: ilvl, qualidade, encaixes, nível exigido (só máximo), tier', () => {
  const p = basePlan();
  Object.assign(p.filters, { ilvl: { enabled: true, min: 79, max: 82 }, quality: { enabled: true, min: 0, max: null }, sockets: { enabled: true, min: 2, max: null }, reqLevel: { enabled: true, min: 10, max: 59 }, tier: { enabled: false, min: 16, max: 16 } });
  const f = buildSearchQuery(p, 'online').query.filters;
  assert.deepEqual(f.type_filters.filters.ilvl, { min: 79, max: 82 });
  assert.equal(f.type_filters.filters.quality, undefined, 'mínimo 0 sem máximo fica de fora');
  assert.deepEqual(f.equipment_filters.filters.rune_sockets, { min: 2 });
  assert.deepEqual(f.req_filters.filters.lvl, { max: 59 });
  assert.equal(f.map_filters, undefined, 'tier desligado não entra');
});

test('relíquia e charm começam pela base (como o EE2); a troca para categoria continua', () => {
  const relic = fixtures.find((f) => /^Item Class: Relics\nRarity: Magic/m.test(f.text));
  const p = buildPlan(parseItem(relic.text), EMPTY_DATA, 10);
  assert.equal(p.filters.byBase, true);
  assert.equal(buildSearchQuery(p, 'online').query.type, p.baseType);
});

test('mágico no preset da base: raridade "mágico" fica desligada e a busca não traz únicos', () => {
  const magic = byName('items/breach-ring.txt').replace('Rarity: Rare\nGolem Finger\nBreach Ring', 'Rarity: Magic\nHumming Breach Ring of the Titan').replace(/\{ Prefix Modifier "Gentian"[^\n]*\n[^\n]*\n/, '').replace(/\{ Suffix Modifier "of the Philosopher"[^\n]*\n[^\n]*\n?/, '');
  const p = buildPlan(parseItem(magic), EMPTY_DATA, 10, 'base');
  assert.equal(p.preset, 'base');
  assert.deepEqual(p.filters.rarity, { enabled: false, value: 'magic' });
  assert.deepEqual(buildSearchQuery(p, 'online').query.filters.type_filters.filters.rarity, { option: 'nonunique' });
});

test('item corrompido duas vezes com "Corrompido = sim": busca os de duas vezes, nunca o contrário', () => {
  const twice = byName('items/breach-ring.txt') + '\n--------\nTwice Corrupted';
  const p = buildPlan(parseItem(twice), EMPTY_DATA, 10);
  p.filters.corrupted = 'yes';
  assert.deepEqual(buildSearchQuery(p, 'online').query.filters.misc_filters.filters.twice_corrupted, { option: 'true' });
  const once = buildPlan(parseItem(byName('items/breach-ring.txt') + '\n--------\nCorrupted'), EMPTY_DATA, 10);
  once.filters.corrupted = 'yes';
  assert.deepEqual(buildSearchQuery(once, 'online').query.filters.misc_filters.filters.twice_corrupted, { option: 'false' });
});

test('não identificado da 1.0: tier vai em misc_filters.unidentified_tier, ligado só do tier 5 para cima (EE2)', () => {
  const p = buildPlan(parseItem(byName('items/cryptic-helm-unidentified-tier.txt')), EMPTY_DATA, 10);
  assert.deepEqual(p.filters.unidTier, { enabled: false, min: 2, max: null });
  assert.equal(buildSearchQuery(p, 'online').query.filters.misc_filters?.filters.unidentified_tier, undefined);
  const t6 = buildPlan(parseItem(byName('items/cryptic-helm-unidentified-tier.txt').replace('Tier 2', 'Tier 6')), EMPTY_DATA, 10);
  assert.deepEqual(buildSearchQuery(t6, 'online').query.filters.misc_filters.filters.unidentified_tier, { min: 6 });
});

test('seletor de raridade: cada escolha vai para o site; "qualquer" não manda filtro; desligado = não único', () => {
  const rar = (r) => {
    const p = basePlan();
    if (r) p.filters.rarity = { enabled: true, value: r };
    return buildSearchQuery(p, 'online').query.filters.type_filters.filters.rarity;
  };
  assert.deepEqual(rar(null), { option: 'nonunique' });
  for (const r of ['normal', 'magic', 'rare', 'unique', 'nonunique']) assert.deepEqual(rar(r), { option: r });
  assert.equal(rar('any'), undefined);
});

test('nível exigido como no EE2: só raro de campanha (nível e ilvl até 75), desligado; nunca na busca pela base', () => {
  const ring = byName('items/breach-ring.txt');
  assert.equal(buildPlan(parseItem(ring), EMPTY_DATA, 10).filters.reqLevel.max, null, 'ilvl 79: sem nível exigido');
  const low = buildPlan(parseItem(ring.replace('Item Level: 79', 'Item Level: 60')), EMPTY_DATA, 10);
  assert.deepEqual(low.filters.reqLevel, { enabled: false, min: null, max: 59 });
  const magic = buildPlan(parseItem(ring.replace('Item Level: 79', 'Item Level: 60').replace('Rarity: Rare\nGolem Finger\nBreach Ring', 'Rarity: Magic\nHumming Breach Ring')), EMPTY_DATA, 10);
  assert.equal(magic.filters.reqLevel.max, null, 'mágico: sem nível exigido');
});

test('único não identificado: sem filtro de raridade, e o seletor mostra "qualquer raridade" (o mesmo que a busca manda)', () => {
  const p = buildPlan(parseItem('Item Class: Gloves\nRarity: Unique\nTorn Gloves\n--------\nItem Level: 40\n--------\nUnidentified'), EMPTY_DATA, 10);
  assert.equal(buildSearchQuery(p, 'online').query.filters?.type_filters?.filters?.rarity, undefined);
  assert.equal(impliedRarity(p), 'any');
  assert.equal(impliedRarity(basePlan()), 'nonunique');
});

test('duas vezes corrompido com santificado: não manda twice_corrupted (EE2)', () => {
  const p = basePlan();
  p.filters.corrupted = 'yes';
  p.filters.twiceCorrupted = 'yes';
  p.filters.sanctified = 'yes';
  assert.equal(buildSearchQuery(p, 'online').query.filters.misc_filters.filters.twice_corrupted, undefined);
  p.filters.sanctified = 'any';
  assert.deepEqual(buildSearchQuery(p, 'online').query.filters.misc_filters.filters.twice_corrupted, { option: 'true' });
});

test('estados padrão como o EE2: item limpo exclui, item corrompido/espelhado/santificado não exclui o próprio tipo', () => {
  const states = (patch) => buildPlan({ ...ring, ...patch }, EMPTY_DATA, 10).filters;
  const pick = (f) => [f.corrupted, f.mirrored, f.sanctified];
  assert.deepEqual(pick(states({})), ['no', 'no', 'no']);
  assert.deepEqual(pick(states({ corrupted: true })), ['any', 'no', 'no']);
  assert.deepEqual(pick(states({ mirrored: true })), ['no', 'any', 'no']);
  assert.deepEqual(pick(states({ sanctified: true, corrupted: true })), ['any', 'no', 'any']);
  assert.deepEqual(pick(states({ sanctified: true })), ['any', 'no', 'any'], 'santificado não manda "não corrompido" (EE2)');
  const p = basePlan();
  Object.assign(p.filters, { corrupted: 'no', mirrored: 'any', sanctified: 'yes' });
  assert.deepEqual(buildSearchQuery(p, 'online').query.filters.misc_filters.filters, { sanctified: { option: 'true' } }, 'santificado tira o "não corrompido"');
});

test('corrompido, duas vezes, espelhado, santificado, sem fraturado', () => {
  const p = basePlan();
  const misc = () => buildSearchQuery(p, 'online').query.filters.misc_filters?.filters;
  // Clean rare ring, like EE2: no corrupted, mirrored or sanctified copies.
  assert.deepEqual(misc(), { corrupted: { option: 'false' }, mirrored: { option: 'false' }, sanctified: { option: 'false' } });
  Object.assign(p.filters, { corrupted: 'any', mirrored: 'any', sanctified: 'any' });
  assert.equal(misc(), undefined);
  Object.assign(p.filters, { corrupted: 'yes', twiceCorrupted: 'yes' });
  assert.deepEqual(misc(), { corrupted: { option: 'true' }, twice_corrupted: { option: 'true' } });
  Object.assign(p.filters, { corrupted: 'no', twiceCorrupted: 'yes' });
  assert.deepEqual(misc(), { corrupted: { option: 'false' } }, 'duas vezes só junto com corrompido');
  Object.assign(p.filters, { corrupted: 'yes', twiceCorrupted: 'any', sanctified: 'no' });
  assert.deepEqual(misc(), { corrupted: { option: 'true' }, twice_corrupted: { option: 'false' } }, 'não santificado some quando corrompido = sim; corrompido uma vez exclui duas vezes');
  Object.assign(p.filters, { corrupted: 'yes', twiceCorrupted: 'any', sanctified: 'yes' });
  assert.deepEqual(misc(), { corrupted: { option: 'true' }, sanctified: { option: 'true' } }, 'santificado: sem filtro de duas vezes (EE2)');
  Object.assign(p.filters, { corrupted: 'any', sanctified: 'no', mirrored: 'no', noFractured: true });
  assert.deepEqual(misc(), { mirrored: { option: 'false' }, fractured_item: { option: 'false' }, sanctified: { option: 'false' } });
  Object.assign(p.filters, { sanctified: 'yes', mirrored: 'yes', noFractured: false });
  assert.deepEqual(misc(), { mirrored: { option: 'true' }, sanctified: { option: 'true' } });
});

test('moeda do preço: a do filtro vence a padrão; anunciado há', () => {
  const p = basePlan();
  assert.equal(buildSearchQuery(p, 'online').query.filters.trade_filters.filters.price, undefined);
  assert.deepEqual(buildSearchQuery(p, 'online', 'divine').query.filters.trade_filters.filters.price, { option: 'divine' });
  p.filters.currency = 'exalted';
  p.filters.listed = '1week';
  const t = buildSearchQuery(p, 'online', 'divine').query.filters.trade_filters.filters;
  assert.deepEqual([t.price, t.indexed], [{ option: 'exalted' }, { option: '1week' }]);
});

test('stats: ligado vai ativo; desligado vai desligado; oculto e sem id ficam de fora', () => {
  const p = basePlan();
  p.stats = [sf({ tradeId: 'explicit.a' }), sf({ tradeId: 'explicit.b', enabled: false }), sf({ tradeId: 'explicit.c', enabled: false, hidden: true }), sf({ tradeId: '', enabled: false }), sf({ tradeId: 'explicit.d', option: 3, min: null })];
  const q = buildSearchQuery(p, 'online');
  checkQuery('stats', q, false);
  assert.deepEqual(q.query.stats, [
    {
      type: 'and',
      filters: [
        { id: 'explicit.a', value: { min: 9 }, disabled: false },
        { id: 'explicit.b', value: { min: 9 }, disabled: true },
        { id: 'explicit.d', value: { option: 3 }, disabled: false },
      ],
    },
  ]);
  const simple = buildSearchQuery(p, 'online', undefined, true);
  checkQuery('stats simples', simple, true);
  assert.deepEqual(simple.query.stats[0].filters.map((f) => f.id), ['explicit.a', 'explicit.d']);
});

test('origem especial e local: grupo count; busca simples usa o id normal (local em arma)', () => {
  const s = sf({ tradeId: 'fractured.x', alt: 'explicit.x', anyOrigin: true, localId: 'fractured.xl', altLocal: 'explicit.xl', preferLocal: true });
  assert.deepEqual(statIds(s), ['fractured.x', 'fractured.xl', 'explicit.x', 'explicit.xl']);
  assert.deepEqual(statIds({ ...s, anyOrigin: false }), ['fractured.x', 'fractured.xl']);
  assert.deepEqual(statIds({ tradeId: 'explicit.y' }), ['explicit.y']);
  const p = basePlan();
  p.stats = [s];
  const q = buildSearchQuery(p, 'online');
  checkQuery('count', q, false);
  assert.deepEqual(q.query.stats[1], { type: 'count', value: { min: 1 }, filters: statIds(s).map((id) => ({ id, value: { min: 9 }, disabled: false })) });
  assert.deepEqual(buildSearchQuery(p, 'online', undefined, true).query.stats, [{ type: 'and', filters: [{ id: 'explicit.xl', value: { min: 9 }, disabled: false } ] }]);
  p.stats = [{ ...s, preferLocal: false }];
  assert.equal(buildSearchQuery(p, 'online', undefined, true).query.stats[0].filters[0].id, 'explicit.x');
});

test('propriedades vão para equipment_filters e do mapa para map_filters', () => {
  const p = basePlan();
  p.stats = [{ key: 'prop:dps', kind: 'prop', tradeId: '', propKey: 'dps', tag: 'property', text: 'x', value: 100, enabled: true, min: 90, max: null }, { key: 'map:map_iir', kind: 'map', tradeId: '', propKey: 'map_iir', tag: 'property', text: 'x', value: 15, enabled: true, min: 13, max: null }];
  const f = buildSearchQuery(p, 'online').query.filters;
  assert.deepEqual([f.equipment_filters.filters.dps, f.map_filters.filters.map_iir], [{ min: 90 }, { min: 13 }]);
});

test('buildSearchQuery não altera o plano recebido', () => {
  const p = basePlan();
  p.stats = [sf({ tradeId: 'explicit.a', alt: 'explicit.b', anyOrigin: true })];
  const before = clone(p);
  buildSearchQuery(p, 'online');
  buildSearchQuery(p, 'online', 'divine', true);
  assert.deepEqual(clone(p), before);
});

test('troca em massa: status online (ou qualquer), mínimo só quando há', () => {
  assert.deepEqual(buildExchangeQuery('chaos', ['divine', 'exalted'], 'securable'), { engine: 'new', query: { status: { option: 'online' }, have: ['divine', 'exalted'], want: ['chaos'] }, sort: { have: 'asc' } });
  assert.equal(buildExchangeQuery('chaos', [], 'any').query.status.option, 'any');
  assert.equal(buildExchangeQuery('chaos', ['divine'], 'online', 0).query.minimum, undefined);
  assert.equal(buildExchangeQuery('chaos', ['divine'], 'online', 5).query.minimum, 5);
});

// ---------- every real item, with the site lists ----------

const trade = loadTradeData();
if (!trade) {
  note('Sem as listas do trade salvas pelo app (price-data): buscas dos itens reais puladas (abra uma checagem de preço e rode de novo).');
} else {
  const data = await makePriceData(trade.en);
  const translate = await ptTranslator(trade);
  for (const f of fixtures.filter((x) => x.lang === 'en' || translate)) {
    const item = parseItem(f.lang === 'pt' ? translate(f.text) : f.text);
    // No repeated ids: itens-pt#13 (two "increased Evasion Rating") and itens-pt#14 (desecrated + normal "increased Energy Shield" in the simple search).
    test(`${f.name}: busca válida em todos os modos (padrão, tudo ligado, simples)`, () => {
      for (const preset of ['pseudo', 'base']) {
        for (const range of [0, 10]) {
          const plan = buildPlan(item, data, range, preset);
          if (plan.mode !== 'search') continue;
          for (const l of LISTINGS) checkQuery(`${preset}/${range}/${l}`, buildSearchQuery(plan, l), false);
          const all = { ...plan, stats: plan.stats.map((s) => ({ ...s, enabled: !s.hidden })) };
          const full = buildSearchQuery(all, 'securable');
          const simple = buildSearchQuery(all, 'securable', 'divine', true);
          checkQuery(`${preset}/${range} tudo ligado`, full, false);
          checkQuery(`${preset}/${range} simples`, simple, true, all);
          const count = (q) => q.query.stats.reduce((n, g) => n + g.filters.length, 0);
          assert.ok(count(simple) <= count(full), 'a busca simples tem mais filtros que a normal');
          const twinGroups = all.stats.filter((s) => s.enabled && s.kind === 'stat' && ((s.anyOrigin && s.alt ? s.altTwins : s.twins) ?? []).length).length;
          assert.equal(simple.query.stats.length, 1 + twinGroups);
        }
      }
    });
  }

  test('arco com tudo ligado: 3 grupos count (fraturado, profanado, criado) e DPS em equipment_filters', () => {
    const plan = buildPlan(parseItem(byName('items/obliterator-bow.txt')), data, 10);
    const q = buildSearchQuery({ ...plan, stats: plan.stats.map((s) => ({ ...s, enabled: !s.hidden })) }, 'securable');
    assert.deepEqual(q.query.stats.slice(1).map((g) => g.filters.map((f) => f.id)), [
      ['fractured.stat_1509134228', 'explicit.stat_1509134228'],
      ['desecrated.stat_2694482655', 'explicit.stat_2694482655'],
      ['crafted.stat_3035140377', 'explicit.stat_3035140377'],
    ]);
    assert.deepEqual(q.query.filters.equipment_filters.filters.dps, { min: 533.61 });
    assert.deepEqual(q.query.filters.type_filters.filters.category, { option: 'weapon.bow' });
  });

  test('crítico de arma: "increased Critical Hit Chance" busca o global OU o local (mesmo texto no site); simples usa o local', () => {
    const plan = buildPlan(parseItem(byName('items/snare-trap-cannot-use.txt')), data, 10);
    const crit = plan.stats.find((s) => s.key === '#% increased critical hit chance');
    assert.deepEqual([crit.tradeId, crit.localId], ['explicit.stat_587431675', 'explicit.stat_2375316951']);
    const on = { ...plan, stats: plan.stats.map((s) => ({ ...s, enabled: s === crit })) };
    const groups = buildSearchQuery(on, 'securable').query.stats;
    assert.deepEqual(groups.find((g) => g.type === 'count')?.filters.map((f) => f.id), ['explicit.stat_587431675', 'explicit.stat_2375316951']);
    const simple = buildSearchQuery(on, 'securable', 'divine', true).query.stats[0].filters.filter((f) => !f.disabled);
    assert.deepEqual(simple.map((f) => f.id), ['explicit.stat_2375316951']);
  });

  test('Headhunter: nome + tipo, raridade única, só os mods ligados ativos', () => {
    const q = buildSearchQuery(buildPlan(parseItem(byName('items/headhunter.txt')), data, 10), 'online');
    assert.deepEqual([q.query.name, q.query.type], ['Headhunter', 'Heavy Belt']);
    const f = q.query.stats[0].filters;
    assert.deepEqual(f.filter((x) => x.disabled).map((x) => x.id), ['explicit.stat_2913235441']);
    assert.deepEqual(f.find((x) => x.id === 'explicit.stat_3299347043').value, { min: 49 });
  });
}

// ---------- result rows ----------

const NOW = Date.now();
const ago = (min) => new Date(NOW - min * 60000).toISOString();
const ctx = (o = {}) => ({
  accountName: 'Me#1234',
  league: 'Standard',
  lang: 'pt',
  currency: (id) => ({ divine: { text: 'Divine Orb', image: 'https://web.poecdn.com/d.png' }, exalted: { text: 'Exalted Orb', image: 'https://web.poecdn.com/e.png' } })[id],
  toDiv: (id, n) => (id === 'divine' ? n : id === 'exalted' ? n / 400 : null),
  ...o,
});
const listing = (o = {}, item = {}) => ({
  id: o.id ?? 'abc',
  gone: o.gone,
  listing: { indexed: ago(5), price: { amount: 2, currency: 'divine' }, account: { name: 'Seller#1', lastCharacterName: 'SellerChar', online: { status: 'online' } }, ...o.listing },
  item: { name: 'Golem Finger', typeLine: 'Breach Ring', ilvl: 79, ...item },
});

test('linha normal: preço, moeda, valor em divine, vendedor e sussurro montado', () => {
  const [r] = toListingRows([listing()], ctx());
  assert.deepEqual([r.amount, r.currency, r.currencyText, r.image, r.div, r.status, r.ign, r.ilvl, r.mine, r.count, r.instant], [2, 'divine', 'Divine Orb', 'https://web.poecdn.com/d.png', 2, 'online', 'SellerChar', 79, false, 1, false]);
  assert.equal(r.whisper, '@SellerChar Hi, I would like to buy your Golem Finger listed for 2 Divine Orb in Standard');
  assert.ok(r.ago && r.agoFull);
});

test('sem preço: valor 0, moeda vazia, "—", sem divine e sussurro sem "listed for"', () => {
  const [r] = toListingRows([listing({ listing: { price: undefined } })], ctx());
  assert.deepEqual([r.amount, r.currency, r.currencyText, r.image, r.div], [0, '', '—', '', null]);
  assert.equal(r.whisper, '@SellerChar Hi, I would like to buy your Golem Finger in Standard');
});

test('moeda desconhecida: mostra o id do site, sem imagem e sem divine', () => {
  const [r] = toListingRows([listing({ listing: { price: { amount: 3, currency: 'mystery-coin' } } })], ctx());
  assert.deepEqual([r.currencyText, r.image, r.div], ['mystery-coin', '', null]);
  assert.match(r.whisper, /listed for 3 mystery-coin in Standard$/);
});

test('preço zero ou negativo: não quebra e mantém o valor', () => {
  const rows = toListingRows([listing({ id: 'z', listing: { price: { amount: 0, currency: 'exalted' } } }), listing({ id: 'n', listing: { price: { amount: -5, currency: 'divine' } } })], ctx());
  assert.deepEqual(rows.map((r) => [r.amount, r.div]), [[0, 0], [-5, -5]]);
  for (const r of rows) assert.ok(Number.isFinite(r.amount));
});

test('conta do jogador (sem diferença de maiúsculas); sem conta configurada nunca é "minha"', () => {
  assert.equal(toListingRows([listing({ listing: { account: { name: 'me#1234' } } })], ctx())[0].mine, true);
  assert.equal(toListingRows([listing({ listing: { account: { name: 'Seller#1' } } })], ctx({ accountName: '   ' }))[0].mine, false);
});

test('sussurro do site vence o montado; sem personagem não há sussurro; hideout token só se texto', () => {
  assert.equal(toListingRows([listing({ listing: { whisper: '@x hi' } })], ctx())[0].whisper, '@x hi');
  const [r] = toListingRows([listing({ listing: { account: { name: 'A' } } })], ctx());
  assert.deepEqual([r.whisper, r.ign, r.status], ['', '', 'offline']);
  assert.equal(toListingRows([listing({ listing: { hideout_token: 42 } })], ctx())[0].hideoutToken, '');
  assert.equal(toListingRows([listing({ listing: { hideout_token: 'tok', fee: 0 } })], ctx())[0].instant, true);
});

test('propriedades com marcação: qualidade e nível lidos; dps só se número', () => {
  const [r] = toListingRows([listing({}, { properties: [{ name: '[Quality]', values: [['+20%', 1]] }, { name: 'Level', values: [['21 (Max)', 0]] }], extended: { dps: 512.3 } })], ctx());
  assert.deepEqual([r.quality, r.level, r.dps], [20, 21, 512.3]);
  const [s] = toListingRows([listing({}, { extended: { dps: '12' } })], ctx());
  assert.deepEqual([s.quality, s.level, s.dps], [null, null, null]);
});

test('lista vazia e anúncio sumido/procurado', () => {
  assert.deepEqual(toListingRows([], ctx()), []);
  const [r] = toListingRows([listing({ gone: true, listing: { in_demand: true } })], ctx());
  assert.deepEqual([r.gone, r.demand], [true, true]);
});

// An invalid "indexed" date shows nothing, like timeAgo.
test('data inválida ou ausente: sem erro e sem "Invalid Date" na tela', () => {
  for (const indexed of ['', 'garbage', undefined]) {
    const [r] = toListingRows([listing({ listing: { indexed } })], ctx());
    assert.equal(r.ago, '');
    assert.ok(!/Invalid/i.test(r.agoFull), `agoFull = ${r.agoFull}`);
  }
});

test('timeAgo: minutos, horas, dias, meses e data futura', () => {
  assert.equal(timeAgo(ago(5), 'en'), '5 min. ago');
  assert.equal(timeAgo(ago(0), 'en'), 'this minute');
  assert.equal(timeAgo(ago(-30), 'en'), 'this minute');
  assert.equal(timeAgo(ago(180), 'en'), '3 hr. ago');
  assert.equal(timeAgo(ago(3 * 1440), 'en'), '3 days ago');
  assert.equal(timeAgo(ago(65 * 1440), 'en'), '2 mo. ago');
  assert.ok(timeAgo(ago(5), 'pt').length > 0);
  assert.equal(timeAgo('not a date', 'en'), '');
});

test('sellerStatus: online, afk e offline', () => {
  assert.equal(sellerStatus({ online: { status: 'afk' } }), 'afk');
  assert.equal(sellerStatus({ online: {} }), 'online');
  assert.equal(sellerStatus({ online: null }), 'offline');
  assert.equal(sellerStatus({}), 'offline');
});

test('groupListings: junta mesma conta, moeda e valor; não altera as linhas recebidas', () => {
  const rows = toListingRows([listing({ id: '1' }), listing({ id: '2' }), listing({ id: '3', listing: { price: { amount: 3, currency: 'divine' } } }), listing({ id: '4', listing: { account: { name: 'Other' } } })], ctx());
  const before = clone(rows);
  const g = groupListings(rows);
  assert.deepEqual(g.map((r) => [r.id, r.count]), [['1', 2], ['3', 1], ['4', 1]]);
  assert.deepEqual(clone(rows), before);
  assert.deepEqual(groupListings([]), []);
});

// ---------- item tooltip ----------

test('cleanMarkup: tira a marcação do site e aceita vazio', () => {
  assert.equal(cleanMarkup('[Resistances|Fire Resistance]'), 'Fire Resistance');
  assert.equal(cleanMarkup('+20% to [Armour]'), '+20% to Armour');
  assert.equal(cleanMarkup(undefined), '');
  assert.equal(cleanMarkup(null), '');
  assert.equal(cleanMarkup('[unclosed'), '[unclosed');
});

test('toTip: sem item ou sem nome = null', () => {
  assert.equal(toTip(null), null);
  assert.equal(toTip(undefined), null);
  assert.equal(toTip({}), null);
  assert.equal(toTip({ name: '  ', typeLine: '' }), null);
});

test('toTip: ícone só do CDN do jogo', () => {
  assert.equal(toTip({ typeLine: 'x', icon: 'https://web.poecdn.com/a.png' }).icon, 'https://web.poecdn.com/a.png');
  for (const icon of ['http://web.poecdn.com/a.png', 'https://evil.example/a.png', 'javascript:alert(1)', 'https://web.poecdn.com.evil.example/a.png', 42]) assert.equal(toTip({ typeLine: 'x', icon }).icon, '', String(icon));
});

test('toTip: raridade pelo texto ou pelo frameType', () => {
  assert.equal(toTip({ typeLine: 'x', rarity: 'Unique' }).rarity, 'unique');
  assert.deepEqual([1, 2, 3, 4, 5, 0, 99].map((frameType) => toTip({ typeLine: 'x', frameType }).rarity), ['magic', 'rare', 'unique', 'gem', 'currency', 'normal', 'normal']);
});

test('toTip: propriedades, requisitos, mods com tier, pilha e estados', () => {
  const tip = toTip({
    name: 'Golem Finger',
    typeLine: 'Breach Ring',
    ilvl: 79,
    stackSize: 3,
    maxStackSize: 20,
    properties: [{ name: '[Quality]', values: [['+20%', 1]], displayMode: 0 }, { name: 'Stack {0} of {1}', values: [['3', 0], ['20', 0]], displayMode: 3 }, { name: 'Empty', values: [] }],
    requirements: [{ name: 'Level', values: [['59', 0]] }],
    implicitMods: ['Maximum Quality is 50%'],
    explicitMods: [{ description: '+92 to maximum [Mana]', mods: [{ tier: 'P5' }] }, 'plain'],
    fracturedMods: [{ text: 'frac' }],
    corrupted: true,
    identified: false,
  });
  assert.deepEqual(tip.title, ['Golem Finger', 'Breach Ring']);
  assert.deepEqual(tip.sections[0].map((l) => (l.label ?? '') + l.text), ['Quality: +20%', 'Stack 3 of 20', 'Empty', 'Stack Size: 3/20']);
  assert.deepEqual(tip.sections[1], [{ kind: 'req', label: 'Requires: ', text: 'Level 59' }]);
  assert.deepEqual(tip.sections.find((s) => s[0].kind === 'fractured').map((l) => [l.text, l.tier]), [['frac', undefined], ['+92 to maximum Mana', 'P5'], ['plain', undefined]]);
  assert.deepEqual(tip.sections.at(-1).map((l) => l.text), ['Corrupted', 'Unidentified']);
  assert.ok(tip.sections.every((s) => s.length && s.every((l) => l.text)), 'seção ou linha vazia');
});

// ---------- low-price currency (EE2 autoCurrency) ----------

test('preço convertido: abaixo de 0,8 div vai para a moeda escolhida; acima, para divine; sem repetir a moeda do anúncio', () => {
  // 1 div = 100 ex = 20 c.
  assert.deepEqual(normalizedPrice({ currency: 'chaos', div: 0.1 }, 'exalted', 100), { n: 10, id: 'exalted' });
  assert.deepEqual(normalizedPrice({ currency: 'alch', div: 0.05 }, 'chaos', 20), { n: 1, id: 'chaos' });
  assert.deepEqual(normalizedPrice({ currency: 'chaos', div: 3 }, 'exalted', 100), { n: 3, id: 'divine' });
  assert.equal(normalizedPrice({ currency: 'exalted', div: 0.1 }, 'exalted', 100), null, 'já está na moeda escolhida');
  assert.equal(normalizedPrice({ currency: 'divine', div: 0.5 }, 'exalted', 100), null, 'anúncio em divine fica como está');
  assert.equal(normalizedPrice({ currency: 'chaos', div: null }, 'exalted', 100), null, 'sem valor do poe.ninja');
  assert.equal(normalizedPrice({ currency: '', div: 0 }, 'exalted', 100), null, 'sem preço');
  assert.deepEqual(normalizedPrice({ currency: 'chaos', div: 0.1 }, 'exalted', undefined), { n: 0.1, id: 'divine' }, 'sem a cotação da moeda escolhida');
});

if (trade) {
  const data = await makePriceData(trade.en);
  test('pilha com separador de milhar (EE2): 1,234 e 1.234 viram 1234', () => {
    const f = fixtures.find((x) => /Stack Size: 134\/10/.test(x.text));
    for (const n of ['1,234', '1.234']) {
      const plan = buildPlan(parseItem(f.text.replace('Stack Size: 134/10', `Stack Size: ${n}/10`)), data, 10);
      assert.equal(plan.bulk?.stack, 1234, n);
    }
  });
  test('espaço de patuá buscado no valor exato (EE2), mesmo na busca ampla', () => {
    const plan = buildPlan(parseItem(byName('items/headhunter.txt')), data, 10);
    const slot = plan.stats.find((x) => /charm slot/i.test(x.text));
    assert.ok(slot, 'Headhunter tem o espaço de patuá');
    assert.equal(slot.min, slot.value);
  });
  test('armadilha (Traps): categoria weapon.trap e troca base/categoria', () => {
    const plan = buildPlan(parseItem(byName('items/snare-trap-cannot-use.txt')), data, 10);
    assert.deepEqual([plan.category, plan.canToggleBase, plan.filters.byBase, plan.baseType], ['weapon.trap', true, false, 'Snare Trap']);
    assert.deepEqual(buildSearchQuery(plan, 'online').query.filters.type_filters.filters.category, { option: 'weapon.trap' });
    assert.equal(buildSearchQuery({ ...plan, filters: { ...plan.filters, byBase: true } }, 'online').query.type, 'Snare Trap');
  });
  test('moeda de Prospero mágica: busca pelo tipo "Prospero\'s Coin" com os mods ligados', () => {
    for (const f of ['items/prosperos-coin-price-of-power.txt', 'items/prosperos-coin-azmeri-brew.txt']) {
      const plan = buildPlan(parseItem(byName(f)), data, 10);
      assert.equal(buildSearchQuery(plan, 'online').query.type, "Prospero's Coin", f);
      assert.ok(plan.stats.filter((s) => s.kind === 'stat').every((s) => s.enabled), f);
    }
  });
  test('"Ambushing Hits with this weapon inflict Bleeding" = implícito com 100%', () => {
    const plan = buildPlan(parseItem(byName('items/obsidian-dagger-ambush-bleed.txt')), data, 10);
    assert.deepEqual(plan.unmatched, []);
    const s = plan.stats.find((x) => x.tradeId === 'implicit.stat_1811733220');
    assert.equal(s?.value, 100);
  });
}

done();
