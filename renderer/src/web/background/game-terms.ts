// Interface sentences use `{g:key:forms}` (pl, f, l, u, o/um/do/no/ao/pelo) and `{n:English name}` markers.
export interface GameTerm {
  en: string;
  pt: string;
  enPl?: string;
  ptPl?: string;
  ptF?: string;
  ptFPl?: string;
  g?: 'm' | 'f';
  // Gender in a Portuguese sentence when the word shows in English (Waystone: feminine).
  ge?: 'm' | 'f';
}

export const GAME_TERMS: Record<string, GameTerm> = {
  'rarity.normal': { en: 'Normal', pt: 'Normal', ptF: 'Normal', ptPl: 'Normais', ptFPl: 'Normais', enPl: 'Normal' },
  'rarity.magic': { en: 'Magic', pt: 'Mágico', ptF: 'Mágica', ptPl: 'Mágicos', ptFPl: 'Mágicas', enPl: 'Magic' },
  'rarity.rare': { en: 'Rare', pt: 'Raro', ptF: 'Rara', ptPl: 'Raros', ptFPl: 'Raras', enPl: 'Rares' },
  'rarity.unique': { en: 'Unique', pt: 'Único', ptF: 'Única', ptPl: 'Únicos', ptFPl: 'Únicas', enPl: 'Uniques' },
  tablet: { en: 'Tablet', pt: 'Tábua', g: 'f' },
  relic: { en: 'Relic', pt: 'Relíquia', g: 'f' },
  'stat.rarity': { en: 'Rarity', pt: 'Raridade', g: 'f' },
  'stat.rares': { en: 'Rares', pt: 'Raros' },
  'stat.quantity': { en: 'Quantity', pt: 'Quantidade', g: 'f' },
  'stat.effect': { en: 'Monster Eff.', pt: 'Força mon.', g: 'f' },
  'stat.pack': { en: 'Pack Size', pt: 'Tam. grupo' },
  'stat.waystones': { en: 'Waystones', pt: 'Pedras-guia', g: 'f' },
  corrupted: { en: 'Corrupted', pt: 'Corrompido', ptF: 'Corrompida', ptPl: 'Corrompidos', ptFPl: 'Corrompidas', enPl: 'Corrupted' },
  unidentified: { en: 'Unidentified', pt: 'Não identificado', ptF: 'Não identificada', ptPl: 'Não identificados', ptFPl: 'Não identificadas', enPl: 'Unidentified' },
  mirrored: { en: 'Mirrored', pt: 'Espelhado', ptF: 'Espelhada', ptPl: 'Espelhados', ptFPl: 'Espelhadas', enPl: 'Mirrored' },
  sanctified: { en: 'Sanctified', pt: 'Santificado', ptF: 'Santificada', ptPl: 'Santificados', ptFPl: 'Santificadas', enPl: 'Sanctified' },
  desecrated: { en: 'Desecrated', pt: 'Profanado', ptF: 'Profanada', ptPl: 'Profanados', ptFPl: 'Profanadas', enPl: 'Desecrated' },
  twiceCorrupted: { en: 'Twice Corrupted', pt: 'Corrompido Duas Vezes' },
  fractured: { en: 'Fractured', pt: 'Fraturado', ptF: 'Fraturada', ptPl: 'Fraturados', ptFPl: 'Fraturadas', enPl: 'Fractured' },
  'kind.Currency': { en: 'Currency', pt: 'Moedas', g: 'f' },
  'kind.Fragments': { en: 'Fragments', pt: 'Fragmentos' },
  'kind.Runes': { en: 'Runes', pt: 'Runas', g: 'f' },
  'kind.SoulCores': { en: 'Soul Cores', pt: "Núcleos d'Alma" },
  'kind.Essences': { en: 'Essences', pt: 'Essências', g: 'f' },
  'kind.Idols': { en: 'Idols', pt: 'Ídolos' },
  'kind.UncutGems': { en: 'Uncut Gems', pt: 'Gemas Brutas', g: 'f' },
  'kind.LineageSupportGems': { en: 'Lineage Support Gems', pt: 'Gemas de Reforço de Linhagem', g: 'f' },
  'kind.Abyss': { en: 'Abyssal Bones', pt: 'Ossos Abissais' },
  'kind.Ritual': { en: 'Ritual', pt: 'Ritual' },
  'kind.Expedition': { en: 'Expedition', pt: 'Expedição', g: 'f' },
  'kind.Delirium': { en: 'Delirium', pt: 'Delírio' },
  'kind.Breach': { en: 'Breach', pt: 'Fenda', g: 'f' },
  'kind.Verisium': { en: 'Verisium', pt: 'Verisium' },
  waystone: { en: 'Waystone', pt: 'Pedra-guia', enPl: 'Waystones', ptPl: 'Pedras-guia', g: 'f' },
  currency: { en: 'Currency', pt: 'Moeda', enPl: 'Currencies', ptPl: 'Moedas', g: 'f', ge: 'f' },
  gem: { en: 'Gem', pt: 'Gema', g: 'f' },
  rune: { en: 'Rune', pt: 'Runa', g: 'f' },
  socket: { en: 'Socket', pt: 'Soquete' },
  essence: { en: 'Essence', pt: 'Essência', g: 'f' },
  omen: { en: 'Omen', pt: 'Presságio' },
  alloy: { en: 'Alloy', pt: 'Alloy', enPl: 'Alloys', ptPl: 'Alloys' },
  flux: { en: 'Flux', pt: 'Flux', enPl: 'Fluxes', ptPl: 'Fluxes' },
  desecrate: { en: 'Desecrate', pt: 'Profanar' },
  spirit: { en: 'Spirit', pt: 'Espírito' },
  'attr.strength': { en: 'Strength', pt: 'Força', g: 'f' },
  'attr.dexterity': { en: 'Dexterity', pt: 'Destreza', g: 'f' },
  'attr.intelligence': { en: 'Intelligence', pt: 'Inteligência', g: 'f' },
  charm: { en: 'Charm', pt: 'Patuá', enPl: 'Charms', ptPl: 'Patuás' },
  flask: { en: 'Flask', pt: 'Frasco', enPl: 'Flasks', ptPl: 'Frascos' },
  tattoo: { en: 'Tattoo', pt: 'Tatuagem', enPl: 'Tattoos', ptPl: 'Tatuagens', g: 'f' },
  resistance: { en: 'Resistance', pt: 'Resistência', g: 'f' },
  'elem.fire': { en: 'Fire', pt: 'Fogo' },
  'elem.cold': { en: 'Cold', pt: 'Gelo' },
  'elem.lightning': { en: 'Lightning', pt: 'Raio' },
  'elem.chaos': { en: 'Chaos', pt: 'Caos' },
  'res.fire': { en: 'Fire Resistance', pt: 'Resistência a Fogo', g: 'f' },
  'res.cold': { en: 'Cold Resistance', pt: 'Resistência a Gelo', g: 'f' },
  'res.lightning': { en: 'Lightning Resistance', pt: 'Resistência a Raio', g: 'f' },
  'res.chaos': { en: 'Chaos Resistance', pt: 'Resistência a Caos', g: 'f' },
  'craft.currencies': { en: 'Currencies', pt: 'Moedas' },
  'craft.essences': { en: 'Essences', pt: 'Essências' },
  'craft.desecrate': { en: 'Desecrate', pt: 'Profanar' },
  'craft.alloys': { en: 'Alloys', pt: 'Alloys' },
  'craft.fluxes': { en: 'Fluxes', pt: 'Fluxes' },
  'craft.augments': { en: 'Augments', pt: 'Sockets' },
  'craft.omens': { en: 'Omens', pt: 'Presságios' },
  'craft.sockets': { en: 'Sockets', pt: 'Soquetes' },
  'craft.essence': { en: 'Essence', pt: 'Essência' },
  'craft.desecrated': { en: 'Desecrated', pt: 'Profanado' },
  'craft.desecratedPl': { en: 'Desecrated', pt: 'Profanados' },
  'craft.otherworldly': { en: 'Otherworldly', pt: 'Otherworldly' },
  instill: { en: 'Instill', pt: 'Imbuir' },
  instilled: { en: 'Instilled Modifier', pt: 'Modificador Imbuído' },
};

const ARTICLES: Record<string, [string, string, string, string]> = {
  // [masc. singular, fem. singular, masc. plural, fem. plural]
  o: ['o', 'a', 'os', 'as'],
  um: ['um', 'uma', 'uns', 'umas'],
  do: ['do', 'da', 'dos', 'das'],
  no: ['no', 'na', 'nos', 'nas'],
  ao: ['ao', 'à', 'aos', 'às'],
  pelo: ['pelo', 'pela', 'pelos', 'pelas'],
};

const plural = (w: string) => (w.endsWith('s') ? w : w + 's');

function gameTermText(key: string, mode: 'en' | 'pt', uiLang: 'pt-BR' | 'en', forms: string[] = []): string {
  const t = GAME_TERMS[key];
  if (!t) return key;
  const pl = forms.includes('pl');
  const fem = forms.includes('f');
  let word: string;
  if (mode === 'pt') word = pl ? ((fem ? t.ptFPl : undefined) ?? t.ptPl ?? plural(t.pt)) : fem ? (t.ptF ?? t.pt) : t.pt;
  else word = pl ? (t.enPl ?? plural(t.en)) : t.en;
  // 'l': lowercase mid-sentence (in game Portuguese; in English only when the interface is in English too).
  if (forms.includes('l') && (mode === 'pt' || uiLang === 'en')) word = word.toLowerCase();
  const up = forms.includes('u');
  const cap = (w: string) => (up ? w.charAt(0).toUpperCase() + w.slice(1) : w);
  const art = uiLang === 'pt-BR' ? forms.find((f) => Object.hasOwn(ARTICLES, f)) : undefined;
  if (!art) return cap(word);
  const gender = mode === 'pt' ? (fem ? 'f' : (t.g ?? 'm')) : (t.ge ?? t.g ?? 'm');
  return `${cap(ARTICLES[art][(pl ? 2 : 0) + (gender === 'f' ? 1 : 0)])} ${word}`;
}

export function resolveGameMarkers(text: string, mode: 'en' | 'pt', uiLang: 'pt-BR' | 'en', itemName: (en: string) => string): string {
  if (!text.includes('{g:') && !text.includes('{n:')) return text;
  return text
    .replace(/\{g:([A-Za-z0-9_.]+)((?::[a-z]+)*)\}/g, (_m, key: string, f: string) => gameTermText(key, mode, uiLang, f ? f.slice(1).split(':') : []))
    .replace(/\{n:([^}]+)\}/g, (_m, name: string) => itemName(name));
}
