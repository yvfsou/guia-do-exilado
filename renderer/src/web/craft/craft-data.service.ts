import { Injectable, inject, signal } from '@angular/core';
import { bridge } from '../background/bridge';
import { IconsService } from '../background/icons.service';
import { ConfigService } from '../background/config.service';
import type { CraftClassData, CraftIndex, CraftItem, Omen } from './craft-types';

const CDN = 'https://web.poecdn.com';
// poe.ninja now sends full image links; older answers sent a path on the GGG CDN.
const imageUrl = (image: string): string => (!image ? '' : /^https?:\/\//.test(image) ? image : CDN + image);
const CACHE_KEY = 'gde.craft.prices.v1';
const CACHE_MS = 6 * 60 * 60 * 1000;
const MAX_RETRY_S = 15;

// Kept here to survive tab switches (the component is recreated on each visit).
export interface CraftSession {
  slug: string;
  baseName: string;
  ilvl: number;
  item: CraftItem | null;
  history: { item: CraftItem; used: Record<string, number>; label: string }[];
  used: Record<string, number>;
  omens: Omen[];
  keepOmens: boolean;
  repeat: number;
}

export interface MaterialInfo {
  icon: string;
  // null = no quote.
  ex: number | null;
}

// Without network, craft works with no icons and no prices.
@Injectable({ providedIn: 'root' })
export class CraftDataService {
  readonly index = signal<CraftIndex | null>(null);
  readonly error = signal('');
  readonly info = signal<Record<string, MaterialInfo>>({});
  readonly pricesReady = signal(false);
  session: CraftSession | null = null;
  // Bumped when the local icon map arrives so the screen rereads the icons.
  readonly localReady = signal(0);
  private readonly classes = new Map<string, Promise<CraftClassData>>();
  private pricesLoading = false;
  readonly exPerDivine = signal(0);

  private readonly icons = inject(IconsService);
  private readonly cfg = inject(ConfigService);

  constructor() {
    void this.icons.load().then(() => this.localReady.update((n) => n + 1));
    // Icons and prices from last time: they show instantly (the update arrives right after).
    try {
      const c = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null') as { at: number; info: Record<string, MaterialInfo>; ex: number } | null;
      if (c && Date.now() - c.at < CACHE_MS) {
        this.info.set(c.info);
        this.exPerDivine.set(c.ex);
      }
    } catch {
      /* no cache */
    }
  }

  async loadIndex(): Promise<void> {
    if (this.index()) return;
    try {
      this.index.set(await fetch('data/craft/index.json').then((r) => r.json()));
    } catch {
      this.error.set('index');
    }
  }

  loadClass(slug: string): Promise<CraftClassData> {
    let p = this.classes.get(slug);
    if (!p) {
      p = fetch(`data/craft/${slug}.json`).then((r) => {
        if (!r.ok) throw new Error(slug);
        return r.json() as Promise<CraftClassData>;
      });
      this.classes.set(slug, p);
      p.catch(() => this.classes.delete(slug));
    }
    return p;
  }

  info1(name: string): MaterialInfo | undefined {
    return this.info()[name.toLowerCase()];
  }

  // First icon that exists among the names (not every tier is always listed).
  iconAny(names: string[]): string {
    for (const n of names) {
      const i = this.iconOf(n);
      if (i) return i;
    }
    return '';
  }

  // Alloys are not listed on poe.ninja: use the PoE2DB image.
  iconOf(name: string): string {
    this.localReady();
    const local = this.icons.get(name);
    if (local) return local;
    if (/Alloy$/.test(name)) return this.icons.get('Sovereign Alloy');
    return this.info1(name)?.icon ?? '';
  }

  // The main process answers from memory unless the quotes are old.
  loadPrices(): void {
    if (this.pricesLoading) return;
    this.pricesLoading = true;
    void this.fetchPrices().finally(() => (this.pricesLoading = false));
  }

  private async fetchPrices(): Promise<void> {
    try {
      const l = await bridge.price.leagues();
      if (!l.ok) return;
      // The league picked in Settings, like the price check and the runes overlay.
      const wanted = this.cfg.config().price.league;
      const league = wanted && l.data.list.some((x) => x.id === wanted) ? wanted : l.data.suggested;
      const out: Record<string, MaterialInfo> = { ...this.info() };
      const load = async (kind: string): Promise<number | null> => {
        try {
          const r = await bridge.price.ninja(league, kind);
          if (!r.ok || !r.data) return r.ok ? null : Math.min(MAX_RETRY_S, Math.max(1, r.retry ?? 0));
          const exRate = r.data.rates['exalted'] ?? 0;
          if (kind === 'Currency' && exRate) this.exPerDivine.set(exRate);
          for (const line of Object.values(r.data.lines)) out[line.name.toLowerCase()] = { icon: imageUrl(line.image), ex: exRate ? line.value * exRate : null };
          // Listed with no trades in this league: icon only, no quote.
          for (const it of Object.values(r.data.unpriced ?? {})) out[it.name.toLowerCase()] ??= { icon: imageUrl(it.image), ex: null };
          this.info.set({ ...out });
          return null;
        } catch {
          return 1;
        }
      };
      const kinds = ['Currency', 'Essences', 'Ritual', 'Abyss', 'Expedition', 'Runes', 'SoulCores', 'Idols'];
      const waits = await Promise.all(kinds.map(load));
      // Eight requests at once can hit the site's limit: a failed category used to stay without prices until the next visit.
      const failed = kinds.filter((_, i) => waits[i] !== null);
      let missing = false;
      if (failed.length) {
        await new Promise((r) => setTimeout(r, Math.max(...waits.filter((w): w is number => w !== null)) * 1000));
        for (const kind of failed) if ((await load(kind)) !== null) missing = true;
      }
      this.pricesReady.set(true);
      // With a category still missing, the cache is not saved: the next visit asks again instead of waiting 6 h.
      if (missing) return;
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), info: out, ex: this.exPerDivine() }));
      } catch {
        /* no space left */
      }
    } catch {
      /* no icons and prices */
    }
  }
}
