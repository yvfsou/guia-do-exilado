// Translates item text copied on a Portuguese client into the English format the parsers read; untranslatable lines stay as they came.

export interface PtDicts {
  statPtToEn: StatMap;
  classes: Map<string, string>;
  bases: Map<string, string>;
  uniques: Map<string, string>;
  items: Map<string, string>;
  names: Map<string, string>;
  // Exact site name (with apostrophes), keyed by the name without apostrophes, lowercase.
  exact?: Map<string, string>;
  byId?: StatTexts;
}

export interface StatTexts {
  pt: Map<string, string>;
  en: Map<string, string>;
}

export function buildStatTexts(ptStats: { entries: { id: string; text: string }[] }[], enStats: { entries: { id: string; text: string }[] }[]): StatTexts {
  const read = (groups: { entries: { id: string; text: string }[] }[]) => {
    const m = new Map<string, string>();
    for (const g of groups) for (const e of g.entries) if (!m.has(e.id)) m.set(e.id, e.text);
    return m;
  };
  return { pt: read(ptStats), en: read(enStats) };
}

interface StatCand {
  pt: string;
  en: string;
  re?: RegExp;
}
export type StatMap = Map<string, StatCand[]>;

export function isPtItemText(text: string): boolean {
  return /^Classe do Item: /m.test(text);
}

export function statKey(text: string): string {
  return text
    .replace(/ㅤ/g, '')
    .replace(/\((-?\d+(?:\.\d+)?)[-–](-?\d+(?:\.\d+)?)\)/g, '')
    .replace(/#/g, '0')
    .replace(/[+-]?\d+(?:\.\d+)?/g, '#')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function buildStatMap(ptStats: { entries: { id: string; text: string }[] }[], enStats: { entries: { id: string; text: string }[] }[]): StatMap {
  const enById = new Map<string, string>();
  for (const g of enStats) for (const e of g.entries) enById.set(e.id, e.text);
  const out: StatMap = new Map();
  const add = (pt: string, en: string) => {
    const k = statKey(pt);
    const list = out.get(k) ?? [];
    if (!list.some((c) => c.pt === pt && c.en === en)) list.push({ pt, en });
    out.set(k, list);
  };
  for (const g of ptStats) {
    for (const e of g.entries) {
      const en = enById.get(e.id);
      if (!en) continue;
      add(e.text, en);
      const pl = e.text.split('\n');
      const el = en.split('\n');
      if (pl.length > 1 && pl.length === el.length) pl.forEach((l, i) => add(l, el[i]));
    }
  }
  return out;
}

// Item number with the optional range "45(40-49)"; group 1 is the whole number.
const NUM = '([+-]?\\d+(?:\\.\\d+)?(?:\\([^)]*\\))?)';
const ESCAPE = /[.*+?^${}()|[\]\\]/g;

function candRegex(c: StatCand): RegExp {
  return (c.re ??= templateRegex(c.pt));
}

// Matches a trade text ("+#% to X") filled with the item numbers; one group per "#".
export function templateRegex(template: string): RegExp {
  const src = template
    .replace(/ㅤ/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .split('#')
    .map((p) => p.replace(ESCAPE, '\\$&'))
    // A sign glued to "#" is removed, except the "-" between two numbers ("#-#").
    .map((p, i, a) => (i < a.length - 1 && (i === 0 || p.length > 1) ? p.replace(/\\\+$|-$/, '') : p))
    .join(NUM)
    .replace(/ /g, '\\s+');
  return new RegExp('^' + src + '$', 'i');
}

type Entries = { id?: string; entries?: { id?: string; name?: string; type?: string; text?: string }[] }[];

// The site returns both languages in the same order, so the position links each name.
export function buildNameMap(enItems: Entries, ptItems: Entries, enStatic: Entries, ptStatic: Entries): Map<string, string> {
  const out = new Map<string, string>();
  type E = { name?: string; type?: string; text?: string };
  const label = (e: E) => e.name ?? e.type ?? e.text ?? '';
  const add = (e: E, pe: E) => {
    for (const k of ['name', 'type', 'text'] as const) {
      const a = e[k];
      const b = pe[k];
      if (a && b && !out.has(b)) out.set(b, a);
    }
  };
  // Portuguese may have a few entries more or less: aligned with banded Needleman-Wunsch on name trigrams (99.7% accurate).
  const trigrams = (s: string): Set<string> => {
    const t = '  ' + s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, '') + ' ';
    const set = new Set<string>();
    for (let i = 0; i + 3 <= t.length; i++) set.add(t.slice(i, i + 3));
    return set;
  };
  const similarity = (a: Set<string>, b: Set<string>): number => {
    let c = 0;
    for (const x of a) if (b.has(x)) c++;
    return c / (a.size + b.size - c || 1);
  };
  const align = (E: E[], P: E[]) => {
    const N = E.length;
    const M = P.length;
    const BAND = 12;
    const GAP = -0.4;
    const NEG = -1e9;
    const Et = E.map((e) => trigrams(label(e)));
    const Pt = P.map((e) => trigrams(label(e)));
    const score: Map<number, number>[] = Array.from({ length: N + 1 }, () => new Map());
    const move: Map<number, string>[] = Array.from({ length: N + 1 }, () => new Map());
    const at = (i: number, j: number) => score[i].get(j) ?? NEG;
    score[0].set(0, 0);
    for (let i = 0; i <= N; i++) {
      for (let j = Math.max(0, i - BAND); j <= Math.min(M, i + BAND); j++) {
        if (i === 0 && j === 0) continue;
        let best = NEG;
        let mv = '';
        if (i > 0 && j > 0) {
          const v = at(i - 1, j - 1) + similarity(Et[i - 1], Pt[j - 1]) - 0.1;
          if (v > best) (best = v), (mv = 'd');
        }
        if (i > 0 && at(i - 1, j) + GAP > best) (best = at(i - 1, j) + GAP), (mv = 'u');
        if (j > 0 && at(i, j - 1) + GAP > best) (best = at(i, j - 1) + GAP), (mv = 'l');
        score[i].set(j, best);
        move[i].set(j, mv);
      }
    }
    let i = N;
    let j = M;
    while (i > 0 || j > 0) {
      const mv = move[i].get(j);
      if (mv === 'd') {
        add(E[i - 1], P[j - 1]);
        i--;
        j--;
      } else if (mv === 'u') i--;
      else if (mv === 'l') j--;
      else break;
    }
  };
  // Groups by id: the two lists can be saved on different days and a new group would shift every one after it.
  const pair = (en: Entries, pt: Entries) => {
    for (const g of en) {
      const p = pt.find((x) => x.id === g.id);
      if (p) align(g.entries ?? [], p.entries ?? []);
    }
  };
  pair(enItems, ptItems);
  // Static entries have the same id in both languages: exact pairs first.
  for (const g of enStatic) {
    const p = new Map((ptStatic.find((x) => x.id === g.id)?.entries ?? []).map((e) => [e.id, e]));
    for (const e of g.entries ?? []) {
      const pe = e.id == null ? undefined : p.get(e.id);
      if (pe) add(e, pe);
    }
  }
  pair(enStatic, ptStatic);
  return out;
}

export function buildDicts(
  names: { classes?: Record<string, string>; bases?: Record<string, string>; uniques?: Record<string, string>; items?: Record<string, string> },
  statPtToEn: StatMap,
  tradeNames: Map<string, string> = new Map(),
): PtDicts {
  const rev = (o: Record<string, string> = {}) => new Map(Object.entries(o).map(([en, pt]) => [pt, en]));
  // The name lists drop apostrophes ("Alphas Howl"); the trade site requires the exact name.
  const exact = new Map<string, string>();
  for (const en of tradeNames.values()) exact.set(en.toLowerCase().replace(/[’']/g, ''), en);
  return { statPtToEn, classes: rev(names.classes), bases: rev(names.bases), uniques: rev(names.uniques), items: rev(names.items), names: tradeNames, exact };
}

export const LABELS: Record<string, string> = {
  'Classe do Item': 'Item Class',
  Raridade: 'Rarity',
  'Nível do Item': 'Item Level',
  'Nível da Pedra-guia': 'Waystone Tier',
  'Tamanho da Pilha': 'Stack Size',
  Encaixes: 'Sockets',
  Qualidade: 'Quality',
  'Dano Físico': 'Physical Damage',
  'Dano Elemental': 'Elemental Damage',
  'Dano Elétrico': 'Lightning Damage',
  'Dano de Frio': 'Cold Damage',
  'Dano de Fogo': 'Fire Damage',
  'Chance de Golpe Crítico': 'Critical Hit Chance',
  'Ataques por Segundo': 'Attacks per Second',
  Armadura: 'Armour',
  Evasão: 'Evasion',
  'Escudo de Energia': 'Energy Shield',
  'Chance de Bloqueio': 'Block chance',
  'Espaços de Patuás': 'Charm Slots',
  'Salvaguarda Rúnica': 'Runic Ward',
  Espírito: 'Spirit',
  'Tempo de Recarregamento': 'Reload Time',
  'Concede Habilidade': 'Grants Skill',
  Nota: 'Note',
  Nível: 'Level',
  'Renascimentos Disponíveis': 'Revives Available',
  'Tamanho de Grupos de Monstros': 'Monster Pack Size',
  'Monstros Mágicos': 'Magic Monsters',
  'Monstros Raros': 'Rare Monsters',
  'Chance de obtenção de Pedra-guia': 'Waystone Drop Chance',
  'Raridade de Itens': 'Item Rarity',
  'Raridade de Monstros': 'Monster Rarity',
  'Efetividade do Monstro': 'Monster Effectiveness',
};

const RARITY: Record<string, string> = { Normal: 'Normal', Mágico: 'Magic', Raro: 'Rare', Único: 'Unique', Gema: 'Gem', Moeda: 'Currency' };

const FLAGS: Record<string, string> = {
  Corrompido: 'Corrupted',
  Espelhado: 'Mirrored',
  'Não identificado': 'Unidentified',
  'Corrompido Duas Vezes': 'Twice Corrupted',
  'Sem Identificação': 'Unidentified',
  'Não Identificado': 'Unidentified',
  Santificado: 'Sanctified',
  'Item Rompido': 'Fractured Item',
};

const ATTR: Record<string, string> = { For: 'Str', Des: 'Dex', Int: 'Int', Força: 'Strength', Destreza: 'Dexterity', Inteligência: 'Intelligence' };

// The Portuguese client writes the suffix sometimes in Portuguese ((runa)), sometimes in English ((rune)).
const SUFFIX_KIND: Record<string, string> = {
  implícito: 'implicit',
  runa: 'rune',
  melhoria: 'enchant',
  profanado: 'desecrated',
  criado: 'crafted',
  rompido: 'fractured',
  implicit: 'implicit',
  rune: 'rune',
  enchant: 'enchant',
  desecrated: 'desecrated',
  crafted: 'crafted',
  fractured: 'fractured',
};

function translateHeader(line: string): string {
  // Without the word "Modificador" (Corruption Enhancement / Enhancement).
  const enh = /^\{\s*Melhoria(\s+de\s+Corrup[çc][ãa]o)?\s*(?:—\s*(.+?))?\s*\}$/i.exec(line);
  if (enh) return `{ ${enh[1] ? 'Corruption Enhancement' : 'Enhancement'}${enh[2] ? ` — ${enh[2]}` : ''} }`;
  const m = /^\{\s*(.*?)\s*(?:"([^"]+)")?\s*(?:\((?:Nível|Nivel|Categoria|Tier|Rank)\s*:\s*(\d+)\))?\s*(?:—\s*(.+?))?\s*\}$/i.exec(line);
  if (!m) return line;
  const words = m[1].toLowerCase();
  const origin = /profan/.test(words) ? 'Desecrated' : /rompid|fratur/.test(words) ? 'Fractured' : /cri(ou|ado)|mestre/.test(words) ? 'Crafted' : /ess[êe]ncia/.test(words) ? 'Essence' : /corromp/.test(words) ? 'Corrupted' : '';
  const kind = /prefixo/.test(words) ? 'Prefix Modifier' : /sufixo/.test(words) ? 'Suffix Modifier' : /impl[íi]cito/.test(words) ? 'Implicit Modifier' : /[úu]nico/.test(words) ? 'Unique Modifier' : /runa/.test(words) ? 'Rune Modifier' : /melhoria/.test(words) ? 'Enchant Modifier' : 'Modifier';
  const name = m[2] ? ` "${m[2]}"` : '';
  const tier = m[3] ? ` (Tier: ${m[3]})` : '';
  const tags = m[4] ? ` — ${m[4]}` : '';
  return `{ ${origin ? origin + ' ' : ''}${kind}${name}${tier}${tags} }`;
}

function translateModLine(line: string, d: PtDicts): string {
  const clean = line.replace(/ㅤ/g, '').trim();
  let body = clean;
  let suffix = '';
  const sm = /\s\((implícito|runa|melhoria|profanado|criado|rompido|implicit|rune|enchant|desecrated|crafted|fractured)\)$/i.exec(clean);
  if (sm) {
    body = clean.slice(0, sm.index);
    suffix = ` (${SUFFIX_KIND[sm[1].toLowerCase()]})`;
  }
  // The colour range is not part of the modifier text.
  body = body.replace(/\s*\((?:[^\d()\s]+)-(?:[^\d()\s]+)\)/, '');
  let unscal = '';
  const um = /\s+—\s+Valor não escalável$/.exec(body);
  if (um) {
    body = body.slice(0, um.index);
    unscal = ' — Unscalable Value';
  }
  const tryBody = (text: string): string => {
  const cands = d.statPtToEn.get(statKey(text));
  if (!cands) return '';
  let filled = '';
  for (const c of cands) {
    const m = candRegex(c).exec(text.trim());
    if (!m) continue;
    // "-#" in Portuguese has an inverted meaning ("-7% de dano" = "7% less Damage"): the number goes in without the sign.
    const inverted = /-#/.test(c.pt);
    let i = 1;
    filled = c.en.replace(/\+?#/g, () => {
      const t = m[i++];
      return t === undefined ? '#' : inverted ? t.replace(/^-/, '') : t;
    });
    break;
  }
  return filled;
  };
  // The site has some texts only in singular, and only "aumentado" (same id as "reduced").
  const reduced = /\breduzid([oa]s?)\b/.test(body) ? tryBody(body.replace(/\breduzid([oa]s?)\b/, 'aumentad$1')) : '';
  // The game writes 1 in singular ("1 flecha adicional"); the site only has the plural ("# flechas adicionais").
  const m1 = /(^|\s)1 (\p{L}+)(?: (\p{L}+))?$/u.exec(body);
  const words = m1 ? [m1[2], m1[3]].filter((w): w is string => !!w) : [];
  // Only the plain endings (-a, -o, -al); mirror of item-lang-game.ts.
  const plural = (w: string) => (w.endsWith('al') ? w.slice(0, -2) + 'ais' : w + 's');
  const one = m1 && words.every((w) => /(?:[ao]|al)$/.test(w)) ? body.slice(0, m1.index) + `${m1[1]}1 ${words.map(plural).join(' ')}` : '';
  const filled = tryBody(body) || tryBody(body.replace(/\b(\p{L}{3,})s\b/gu, '$1')) || (one && tryBody(one)) || reduced.replace(/\bincreased\b/, 'reduced');
  if (!filled) return line;
  return filled + unscal + suffix;
}

function translateProperty(line: string, d: PtDicts): string | null {
  const m = /^([^:{]+?):\s*(.*)$/.exec(line);
  if (!m) return null;
  const label = LABELS[m[1].trim()];
  if (!label) return null;
  let value = m[2].replace(/\(aumentado\)/gi, '(augmented)').replace(/\(n[ãa]o atendido\)/gi, '(unmet)');
  if (label === 'Rarity') value = RARITY[value.trim()] ?? value;
  if (label === 'Item Class') value = d.classes.get(value.trim()) ?? value;
  return `${label}: ${value}`;
}

function magicBasePt(line: string, d: PtDicts): string | null {
  let best = '';
  for (const pt of d.bases.keys()) {
    if (pt.length <= best.length) continue;
    const at = line.indexOf(pt);
    if (at < 0) continue;
    // Whole words only ("Anel" must not match inside "Anelado").
    const before = at === 0 || line[at - 1] === ' ';
    const after = at + pt.length === line.length || line[at + pt.length] === ' ';
    if (before && after) best = pt;
  }
  return best ? (d.bases.get(best) ?? null) : null;
}

export function translateItemText(raw: string, d: PtDicts): string {
  if (!isPtItemText(raw)) return raw;
  const lines = raw.replace(/\r/g, '').split('\n');
  const out: string[] = [];
  let section = 0;
  let rarity = '';
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (/^-{8}$/.test(line)) {
      section++;
      out.push(line);
      continue;
    }
    if (!line) {
      out.push(rawLine);
      continue;
    }
    if (section === 0) {
      const p = translateProperty(line, d);
      if (p) {
        if (p.startsWith('Rarity: ')) rarity = p.slice(8);
        out.push(p);
        continue;
      }
      const known = d.uniques.get(line) ?? d.bases.get(line) ?? d.items.get(line) ?? d.names.get(line);
      if (!known && rarity === 'Magic') {
        // Magic item: the line becomes the English base, or the base search would find nothing.
        const base = magicBasePt(line, d);
        if (base) {
          out.push(base);
          continue;
        }
      }
      out.push(known ? (d.exact?.get(known.toLowerCase().replace(/[’']/g, '')) ?? known) : line);
      continue;
    }
    if (FLAGS[line]) {
      out.push(FLAGS[line]);
      continue;
    }
    const unidTier = /^(?:Sem Identificação|Não [Ii]dentificado) \(Nível (\d+)\)$/.exec(line);
    if (unidTier) {
      out.push(`Unidentified (Tier ${unidTier[1]})`);
      continue;
    }
    if (line.startsWith('{')) {
      out.push(translateHeader(line));
      continue;
    }
    if (line === 'Requisitos:') {
      out.push('Requirements:');
      continue;
    }
    if (line.startsWith('Requer: ')) {
      out.push('Requires: ' + line.slice(8).replace(/Nível/g, 'Level').replace(/\b(For|Des|Int)\b/g, (a) => ATTR[a] ?? a));
      continue;
    }
    const req = /^(Nível|For|Des|Int|Força|Destreza|Inteligência):\s*(\d+)(.*)$/.exec(line);
    if (req && (out[out.length - 1] === 'Requirements:' || /^(Level|Str|Dex|Int|Strength|Dexterity|Intelligence): /.test(out[out.length - 1] ?? ''))) {
      out.push(`${req[1] === 'Nível' ? 'Level' : (ATTR[req[1]] ?? req[1])}: ${req[2]}${req[3]}`);
      continue;
    }
    // Like EE2, "Concede Habilidade" is a skill mod on the site ("Grants Skill: Level # X"), not a property.
    if (line.startsWith('Concede Habilidade: ')) {
      const skill = translateModLine(line, d);
      if (skill !== line) {
        out.push(skill);
        continue;
      }
    }
    const prop = translateProperty(line, d);
    if (prop) {
      out.push(prop);
      continue;
    }
    // The site only has uses left as a pseudo mod, so it is not in the modifier lists.
    const uses = /^Resta(?:m)? (\d+) utiliza[çc](?:ão|ões)$/.exec(line);
    if (uses) {
      out.push(`${uses[1]} ${uses[1] === '1' ? 'use' : 'uses'} remaining`);
      continue;
    }
    if (line.startsWith('Encaixes: ')) {
      out.push('Sockets: ' + line.slice(10));
      continue;
    }
    out.push(translateModLine(line, d));
  }
  return out.join('\n');
}

const TAGGED_MOD = /\s\((implícito|runa|melhoria|implicit|rune|enchant)\)$/i;

// Modifier lines (blocks with a "{ ... }" header, or tagged rune/implicit lines) that came out of translateItemText unchanged.
export function untranslatedMods(raw: string, translated: string): number {
  const pt = raw.replace(/\r/g, '').split('\n');
  const en = translated.replace(/\r/g, '').split('\n');
  if (pt.length !== en.length) return 0;
  let count = 0;
  let start = 0;
  for (let i = 0; i <= pt.length; i++) {
    if (i < pt.length && !/^-{8}$/.test(pt[i].trim())) continue;
    const hasHeader = pt.slice(start, i).some((l) => l.trim().startsWith('{'));
    for (let j = start; j < i; j++) {
      const line = pt[j].trim();
      if (!line || line.startsWith('{') || line !== en[j].trim() || !/\p{L}{3,}/u.test(line)) continue;
      if (hasHeader || TAGGED_MOD.test(line)) count++;
    }
    start = i + 1;
  }
  return count;
}
