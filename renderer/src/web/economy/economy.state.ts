import { Injectable, computed, inject, signal } from '@angular/core';
import { bridge } from '../background/bridge';
import { ConfigService } from '../background/config.service';
import { DataService } from '../background/data.service';
import { IconsService } from '../background/icons.service';
import { I18n } from '../i18n/i18n';
import { SelectOption } from '../ui/select.component';

// slug = part of the site address.
export const KINDS: { id: string; label: string; slug: string; icon: string }[] = [
  { id: 'Currency', label: 'eco.kind.Currency', slug: 'currency', icon: 'coins' },
  { id: 'Fragments', label: 'eco.kind.Fragments', slug: 'fragments', icon: 'layers' },
  { id: 'Runes', label: 'eco.kind.Runes', slug: 'runes', icon: 'target' },
  { id: 'SoulCores', label: 'eco.kind.SoulCores', slug: 'soul-cores', icon: 'gem' },
  { id: 'Essences', label: 'eco.kind.Essences', slug: 'essences', icon: 'drop' },
  { id: 'Idols', label: 'eco.kind.Idols', slug: 'idols', icon: 'hood' },
  { id: 'UncutGems', label: 'eco.kind.UncutGems', slug: 'uncut-gems', icon: 'diamond' },
  { id: 'LineageSupportGems', label: 'eco.kind.LineageSupportGems', slug: 'lineage-support-gems', icon: 'branch' },
  { id: 'Abyss', label: 'eco.kind.Abyss', slug: 'abyssal-bones', icon: 'skull' },
  { id: 'Ritual', label: 'eco.kind.Ritual', slug: 'omens', icon: 'flame' },
  { id: 'Expedition', label: 'eco.kind.Expedition', slug: 'expedition', icon: 'compass' },
  { id: 'Delirium', label: 'eco.kind.Delirium', slug: 'liquid-emotions', icon: 'moon' },
  { id: 'Breach', label: 'eco.kind.Breach', slug: 'breach-catalyst', icon: 'spark' },
  { id: 'Verisium', label: 'eco.kind.Verisium', slug: 'verisium', icon: 'hammer' },
];

export interface Row {
  kind: string;
  id: string;
  name: string;
  icon: string;
  div: number;
  ex: number | null;
  change: number | null;
  // Derived from the daily change.
  series: number[];
  detailsId: string;
  noPrice?: boolean;
}

export type SortKey = 'name' | 'div' | 'ex' | 'change';

export interface Fav {
  k: string;
  id: string;
  // Kept so a favorite with no price can still be listed.
  n?: string;
}

export const FAV_KEY = 'gde.econ.fav.v1';

const CDN = 'https://web.poecdn.com';
// poe.ninja now sends full image links; older answers sent a path on the GGG CDN.
const imageUrl = (image: string): string => (!image ? '' : /^https?:\/\//.test(image) ? image : CDN + image);

@Injectable()
export class EconomyState {
  private cfg = inject(ConfigService);
  private game = inject(DataService);
  private i18n = inject(I18n);
  private icons = inject(IconsService);

  readonly league = signal('');
  readonly mode = signal<'currency' | 'converter'>('currency');
  readonly searching = computed(() => this.filter().trim().length > 0);
  readonly leagues = signal<{ id: string; text: string }[]>([]);

  readonly view = signal<string>(this.loadFavs().length ? 'fav' : 'Currency');

  readonly filter = signal('');
  readonly busy = signal(false);
  readonly error = signal('');
  readonly sortKey = signal<SortKey>('div');
  readonly sortDesc = signal(true);
  readonly selected = signal<{ kind: string; id: string } | null>(null);
  readonly favs = signal<Fav[]>(this.loadFavs());

  readonly data = signal<Record<string, Row[]>>({});

  private rates: Record<string, number> = {};

  readonly times = signal<Record<string, number>>({});
  readonly unpriced = signal<Record<string, Record<string, { name: string; image: string }>>>({});

  readonly currencyRows = computed(() => this.data()['Currency'] ?? []);

  readonly quotes = computed(() => {
    const cur = this.currencyRows();
    const find = (id: string) => cur.find((r) => r.id === id);
    const exRate = this.rates['exalted'] ?? 0;
    const out: { name: string; icon: string; text: string }[] = [];
    const div = find('divine');
    if (div && exRate) out.push({ name: this.game.gameName(div.name), icon: div.icon, text: `${this.fmt(exRate)} ex` });
    const chaos = find('chaos');
    if (chaos && exRate) out.push({ name: this.game.gameName(chaos.name), icon: chaos.icon, text: `${this.fmt(chaos.div * exRate)} ex` });
    const mirror = cur.find((r) => /^mirror/i.test(r.id));
    if (mirror) out.push({ name: this.game.gameName(mirror.name), icon: mirror.icon, text: `${this.fmt(mirror.div)} div` });
    return out;
  });

  readonly leagueOptions = computed<SelectOption[]>(() => this.leagues().map((l) => ({ value: l.id, label: l.text })));

  readonly detail = computed<Row | null>(() => {
    const s = this.selected();
    return s ? ((this.data()[s.kind] ?? []).find((r) => r.id === s.id) ?? null) : null;
  });

  readonly convFrom = signal('divine');
  readonly convTo = signal('exalted');
  readonly convAmount = signal(1);

  async start(): Promise<void> {
    this.busy.set(true);
    try {
      const l = await bridge.price.leagues();
      if (!l.ok) throw new Error(l.error);
      this.leagues.set(l.data.list);
      const wanted = this.cfg.config().price.league;
      this.league.set(wanted && l.data.list.some((x) => x.id === wanted) ? wanted : l.data.suggested);
      await this.loadView();
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : String(e));
    } finally {
      this.busy.set(false);
    }
  }

  // Currency is always loaded (cards and converter).
  private async loadView(force = false): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    try {
      const need = new Set<string>(['Currency']);
      if (this.view() === 'fav') this.favs().forEach((f) => need.add(f.k));
      else need.add(this.view());
      // The answer comes from memory unless the prices are old.
      await Promise.all([...need].map((k) => this.loadKind(k, force)));
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : String(e));
    } finally {
      this.busy.set(false);
    }
  }

  async loadKind(kind: string, force = false): Promise<void> {
    await this.icons.load();
    const league = this.league();
    const r = await bridge.price.ninja(league, kind, force);
    if (!r.ok) throw new Error(r.error);
    if (!r.data || league !== this.league()) return;
    const at = r.data.at;
    const exRate = r.data.rates['exalted'];
    if (kind === 'Currency' || !Object.keys(this.rates).length) this.rates = r.data.rates;
    const rows: Row[] = Object.entries(r.data.lines).map(([id, l]) => ({
      kind,
      id,
      name: l.name,
      icon: this.icons.get(l.name) || imageUrl(l.image),
      div: l.value,
      ex: exRate ? l.value * exRate : null,
      change: l.change,
      series: this.series(l.value, l.change, l.spark ?? []),
      detailsId: l.detailsId,
    }));
    this.data.update((d) => ({ ...d, [kind]: rows }));
    this.unpriced.update((u) => ({ ...u, [kind]: r.data!.unpriced ?? {} }));
    this.times.update((t) => ({ ...t, [kind]: at }));
  }

  // The source gives the accumulated change of each day; converted back into the price in Divine.
  private series(now: number, total: number | null, spark: number[]): number[] {
    if (!spark.length || total === null || total <= -100) return [];
    const base = now / (1 + total / 100);
    return spark.map((p) => base * (1 + p / 100));
  }

  // If it fails, the old prices stay.
  async refresh(): Promise<void> {
    if (!this.leagues().length) return this.start();
    this.busy.set(true);
    const l = await bridge.price.leagues(true);
    if (l.ok) this.leagues.set(l.data.list);
    const need = new Set<string>(['Currency', ...(this.view() === 'fav' ? this.favs().map((f) => f.k) : [this.view()])]);
    this.data.update((d) => Object.fromEntries(Object.entries(d).filter(([k]) => need.has(k))));
    this.times.update((t) => Object.fromEntries(Object.entries(t).filter(([k]) => need.has(k))));
    await this.loadView(true);
    await this.loadAllForSearch();
  }

  async setLeague(id: string): Promise<void> {
    this.league.set(id);
    this.data.set({});
    this.times.set({});
    this.selected.set(null);
    this.loadingAll = '';
    await this.loadView();
    await this.loadAllForSearch();
  }

  loadingAll = '';

  async loadAllForSearch(): Promise<void> {
    if (!this.filter().trim()) return;
    const league = this.league();
    const missing = KINDS.map((k) => k.id).filter((k) => !this.data()[k]);
    if (!missing.length || this.loadingAll === league) return;
    this.loadingAll = league;
    this.busy.set(true);
    try {
      await Promise.all(missing.map((k) => this.loadKind(k).catch(() => undefined)));
    } finally {
      if (this.loadingAll === league) this.loadingAll = '';
      this.busy.set(false);
    }
  }

  async setView(v: string): Promise<void> {
    this.view.set(v);
    this.selected.set(null);
    await this.loadView();
  }

  isFav(r: Row): boolean {
    return this.favs().some((f) => f.k === r.kind && f.id === r.id);
  }

  toggleFav(r: Row, ev?: Event): void {
    ev?.stopPropagation();
    this.favs.update((l) => (this.isFav(r) ? l.filter((f) => !(f.k === r.kind && f.id === r.id)) : [...l, { k: r.kind, id: r.id, n: r.name }]));
  }

  // A favorite with no price (unlisted, or its category failed) still gets a row, or it would count in the menu but never show.
  favRows(): Row[] {
    const all = this.data();
    const out: Row[] = [];
    for (const f of this.favs()) {
      const list = all[f.k];
      if (!list && this.busy()) continue;
      const row = list?.find((r) => r.id === f.id);
      if (row) {
        out.push(row);
        continue;
      }
      const u = this.unpriced()[f.k]?.[f.id];
      const name = u?.name || f.n || f.id;
      const icon = this.icons.get(name) || imageUrl(u?.image ?? '');
      out.push({ kind: f.k, id: f.id, name, icon, div: 0, ex: null, change: null, series: [], detailsId: '', noPrice: true });
    }
    return out;
  }

  orbIcon(name: string): string {
    return this.icons.get(name);
  }

  kindLabel(kind: string): string {
    return this.game.term('kind.' + kind);
  }

  nm(name: string): string {
    return this.game.gameName(name);
  }

  fmt(n: number): string {
    // Tiny prices keep two significant digits so they never show as 0.
    if (n > 0 && n < 0.01) return n.toLocaleString(this.i18n.locale(), { maximumSignificantDigits: 2 });
    const r = n >= 100 ? Math.round(n) : n >= 10 ? Math.round(n * 10) / 10 : Math.round(n * 100) / 100;
    return r.toLocaleString(this.i18n.locale());
  }

  private loadFavs(): Fav[] {
    try {
      // A damaged value must not stop the tab from opening.
      const raw: unknown = JSON.parse(localStorage.getItem(FAV_KEY) ?? '[]');
      return Array.isArray(raw) ? (raw.filter((f) => f && typeof f === 'object') as Fav[]) : [];
    } catch {
      return [];
    }
  }
}
