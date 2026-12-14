import { Injectable, signal } from '@angular/core';
import { bridge } from '../../background/bridge';
import { type StatContext, type StatHit, type StatIndex, addStatEntry, lookupStat, matchLine, tradeKey } from './stat-match';

// Downloaded by the main process and kept on disk for 12 h.
interface RawStat {
  id: string;
  text: string;
  type: string;
  option?: { options?: { id: number | string; text: string }[] };
}

export interface AnointData {
  oils: { id: string; en: string; pt: string; icon: string }[];
  map: Record<string, number[]>;
}

export interface Augment {
  name: string;
  kind: 'rune' | 'soulcore' | 'idol' | 'other';
  tier: string;
  icon: string;
  effects: { cats: string[]; text: string; values: number[]; id: string }[];
}

interface OptionStat {
  id: string;
  type: string;
  pre: string;
  post: string;
  options: Map<string, number | string>;
}
interface RawStatGroup {
  id: string;
  entries: RawStat[];
}
interface RawItemGroup {
  entries: { name?: string; type?: string; flags?: { unique?: boolean } }[];
}
interface RawStaticGroup {
  id: string;
  label: string | null;
  entries: { id: string; text: string; image?: string }[];
}

export interface StaticEntry {
  id: string;
  text: string;
  image: string;
  // Also the poe.ninja type (Currency, Fragments...).
  group: string;
}

// Same for the item and the site.
export function normalizeStat(text: string): { key: string; values: number[] } {
  const values: number[] = [];
  const t = text.replace(/[+-]?\d+(?:\.\d+)?/g, (m) => {
    values.push(parseFloat(m));
    return '#';
  });
  return { key: tradeKey(t), values };
}

@Injectable({ providedIn: 'root' })
export class PriceDataService {
  readonly loaded = signal(false);
  private statByKey: StatIndex = new Map();
  private textById = new Map<string, string>();
  private staticByText = new Map<string, StaticEntry>();
  private localById = new Map<string, string>();
  private staticById = new Map<string, StaticEntry>();
  private optionStats: OptionStat[] = [];
  private uniqueByBase = new Map<string, string[]>();
  private baseTypes = new Set<string>();
  private augmentList: Promise<Augment[]> | null = null;
  private anointData: Promise<AnointData> | undefined;
  private loading: Promise<string | null> | null = null;

  load(): Promise<string | null> {
    if (this.loaded()) return Promise.resolve(null);
    this.loading ??= this.doLoad().finally(() => (this.loading = null));
    return this.loading;
  }

  private async doLoad(): Promise<string | null> {
    const r = await bridge.price.data();
    if (!r.ok) return r.error;
    const locals: { type: string; base: string; id: string }[] = [];
    for (const g of r.data.stats as RawStatGroup[]) {
      for (const e of g.entries) {
        const key = tradeKey(e.text);
        this.textById.set(e.id, e.text);
        let m = this.statByKey.get(key);
        if (!m) this.statByKey.set(key, (m = new Map()));
        addStatEntry(m, g.id, { id: e.id, text: e.text }, this.localById);
        // "#% increased Attack Speed (Local)": the version found on weapons (and armour for defences); the global one is on other items.
        const local = / \(local\)$/i.exec(e.text);
        if (local) locals.push({ type: g.id, base: tradeKey(e.text.slice(0, local.index)), id: e.id });
        if (e.option?.options?.length && e.text.includes('#')) {
          const [pre, post] = e.text.split('#');
          this.optionStats.push({ id: e.id, type: g.id, pre: pre.toLowerCase(), post: (post ?? '').toLowerCase(), options: new Map(e.option.options.map((o) => [o.text.toLowerCase().trim(), o.id])) });
        }
      }
    }
    for (const l of locals) {
      const global = this.statByKey.get(l.base)?.get(l.type);
      if (global) this.localById.set(global.id, l.id);
    }
    for (const g of r.data.items as RawItemGroup[]) {
      for (const e of g.entries ?? []) {
        if (e.type) this.baseTypes.add(e.type.toLowerCase());
        if (!e.flags?.unique || !e.name || !e.type) continue;
        const k = e.type.toLowerCase();
        const list = this.uniqueByBase.get(k) ?? [];
        if (!list.includes(e.name)) list.push(e.name);
        this.uniqueByBase.set(k, list);
      }
    }
    for (const g of r.data.static as RawStaticGroup[]) {
      for (const e of g.entries) {
        const entry: StaticEntry = { id: e.id, text: e.text, image: e.image ? 'https://web.poecdn.com' + e.image : '', group: g.id };
        this.staticByText.set(e.text.toLowerCase(), entry);
        this.staticById.set(e.id, entry);
      }
    }
    this.loaded.set(true);
    return null;
  }

  private readonly siteText = (id: string): string | undefined => this.textById.get(id);

  statId(key: string, types: string[], ctx?: StatContext): StatHit | null {
    return lookupStat(this.statByKey, this.siteText, key, types, ctx);
  }

  // The item line as the site knows it (see stat-match.ts).
  matchStat(text: string, types: string[], ctx?: StatContext): { hit: StatHit; key: string; values: number[] } | null {
    return matchLine(this.statByKey, this.siteText, text, types, ctx);
  }

  // The item text never says "Local".
  localOf(id: string): string | undefined {
    return this.localById.get(id);
  }

  optionStat(line: string, types: string[]): { id: string; type: string; option: number | string } | null {
    const t = line.toLowerCase().replace(/\s*\((?:passive|notable)[^)]*\)\s*$/, '').trim();
    for (const o of this.optionStats) {
      if (!types.includes(o.type) || !t.startsWith(o.pre) || !t.endsWith(o.post)) continue;
      const mid = t.slice(o.pre.length, t.length - o.post.length).trim();
      const hit = o.options.get(mid) ?? o.options.get(t);
      if (hit !== undefined) return { id: o.id, type: o.type, option: hit };
    }
    return null;
  }

  hasType(base: string): boolean {
    return this.baseTypes.has(base.toLowerCase());
  }

  uniquesOf(base: string): string[] {
    return this.uniqueByBase.get(base.toLowerCase()) ?? [];
  }

  augments(): Promise<Augment[]> {
    // A failed load is not kept: the next call tries again (otherwise runes stayed unknown until the app restarted).
    this.augmentList ??= fetch('data/augments.json')
      .then((r) => (r.ok ? (r.json() as Promise<Augment[]>) : Promise.reject(new Error(String(r.status)))))
      .catch(() => {
        this.augmentList = null;
        return [];
      });
    return this.augmentList;
  }

  anoints(): Promise<AnointData> {
    this.anointData ??= fetch('data/anoints.json')
      .then((r) => (r.ok ? (r.json() as Promise<AnointData>) : Promise.reject(new Error(String(r.status)))))
      .catch(() => {
        this.anointData = undefined;
        return { oils: [], map: {} };
      });
    return this.anointData;
  }

  currency(textOrId: string): StaticEntry | undefined {
    return this.staticByText.get(textOrId.toLowerCase()) ?? this.staticById.get(textOrId);
  }

}
