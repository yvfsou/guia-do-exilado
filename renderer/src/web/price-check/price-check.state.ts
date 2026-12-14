import { Injectable, computed, inject, signal } from '@angular/core';
import { parseItem, type ParsedItem } from '../../parser/item-parser';
import { bridge } from '../background/bridge';
import { ConfigService } from '../background/config.service';
import { IconsService } from '../background/icons.service';
import { I18n } from '../i18n/i18n';
import { ItemLangService } from '../item-check/item-lang.service';
import { buildPlan } from './filters/create-plan';
import { GameTextService } from './game-text.service';
import type { ItemFilterState, Listing, PricePlan } from './filters/interfaces';
import { CATALYSTS, applyCatalyst, catalystAmounts, type CatalystType } from './item-editor/price-catalyst';
import { socketedAugments } from './item-editor/price-extraction';
import { PriceDataService, type AnointData, type Augment } from './trade/price-data.service';
import { PriceService } from './trade/price.service';

// 100% takes the minimum of its defense and damage down to 0.
const NORMAL_ITEM_RANGE_PCT = 100;

@Injectable()
export class PriceCheckState {
  // Each unrecognised line is logged once per session, so re-checking an item does not flood debug.log.
  private readonly loggedUnmatched = new Set<string>();
  private cfg = inject(ConfigService);
  private i18n = inject(I18n);
  private data = inject(PriceDataService);
  private svc = inject(PriceService);
  private itemLang = inject(ItemLangService);
  private game = inject(GameTextService);
  private readonly iconsReady = inject(IconsService).load();

  readonly item = signal<ParsedItem | null>(null);
  readonly plan = signal<PricePlan | null>(null);
  readonly listing = signal<Listing>('securable');
  readonly dirty = signal(false);
  readonly preparing = signal(false);
  readonly problem = signal<string | null>(null);
  readonly pinned = signal(false);
  readonly showHidden = signal(false);
  readonly collapsed = signal(false);
  readonly dd = signal<'' | 'listing' | 'listed' | 'currency' | 'rarity'>('');
  readonly totalCount = computed(() => this.plan()?.stats.length ?? 0);
  readonly anoints = signal<AnointData | null>(null);

  readonly catOpen = signal(false);
  readonly catSel = signal<{ id: string; amount: number } | null>(null);
  readonly catPrices = signal<Map<string, number>>(new Map());
  readonly catAmounts = computed(() => catalystAmounts(this.item()?.itemClass ?? ''));

  async loadCatPrices(): Promise<void> {
    const league = this.svc.league();
    const prices = await this.svc.loadCatalystPrices();
    if (league === this.svc.league()) this.catPrices.set(prices);
  }

  private withCatalyst(it: ParsedItem): ParsedItem {
    const sel = this.catSel();
    const type: CatalystType | undefined = sel ? CATALYSTS.find((c) => c.id === sel.id) : undefined;
    return type && sel ? applyCatalyst(it, type, sel.amount) : it;
  }

  pickCatalyst(id: string | null, amount?: number): void {
    const cur = this.catSel();
    const amounts = this.catAmounts();
    let next: { id: string; amount: number } | null;
    if (id === null) next = cur && amount !== undefined ? { id: cur.id, amount } : cur;
    else if (cur?.id === id && amount === undefined) next = null;
    else next = { id, amount: amount ?? cur?.amount ?? amounts.find((a) => a > 0) ?? 20 };
    if (next && next.amount === 0) next = null;
    this.catSel.set(next);
    const p = this.plan();
    if (!this.item() || !p) return;
    this.rebuild(p.preset === 'base' ? 'base' : 'pseudo');
    this.dirty.set(true);
  }

  readonly augOpen = signal(false);
  readonly augAll = signal<Augment[]>([]);
  readonly augPicked = signal('');
  readonly augQuery = signal('');

  private readonly augPrices = signal<Map<string, number>>(new Map());

  // Worth buying just for the runes? Socketed rune prices minus the Orb of Extraction vs the cheapest listing; only shown with profit.
  readonly extraction = computed(() => {
    const it = this.item();
    const first = this.svc.listings()[0]?.div;
    if (!it || first == null) return null;
    const runes = socketedAugments(it, this.augAll()).filter((r) => this.augPrices().has(r.name.toLowerCase()));
    if (!runes.length) return null;
    const total = runes.reduce((sum, r) => sum + r.count * (this.augPrices().get(r.name.toLowerCase()) ?? 0), 0);
    const orb = this.svc.toDiv('orb-of-extraction', 1);
    if (orb === null) return null;
    const profit = total - orb;
    if (profit <= 0 || first >= profit) return null;
    return { total, orb, profit, names: runes.map((r) => (r.count > 1 ? `${r.count}× ${this.game.name(r.name)}` : this.game.name(r.name))).join(', ') };
  });

  private async loadExtraction(it: ParsedItem): Promise<void> {
    if (!it.mods.some((m) => m.kind === 'rune')) return;
    if (!this.augAll().length) this.augAll.set(await this.data.augments());
    const league = this.svc.league();
    const prices = await this.svc.loadAugmentPrices();
    if (league === this.svc.league()) this.augPrices.set(prices);
  }

  readonly broadPct = computed(() => 10);
  readonly isExact = computed(() => !!this.cfg.config().price.exact);
  rangePct(): number {
    // Normal item: the price is the base, so defense and damage start at 0 instead of narrowing the search.
    if (this.item()?.rarity === 'Normal') return NORMAL_ITEM_RANGE_PCT;
    return this.isExact() ? 0 : this.broadPct();
  }

  // When a newer check starts, older ones give up after each wait.
  private checkNo = 0;

  async start(text: string): Promise<void> {
    const check = ++this.checkNo;
    try {
      await this.startCheck(text, check);
    } catch {
      // An unexpected error must not leave the window stuck on "preparing" with no message.
      if (check !== this.checkNo) return;
      this.preparing.set(false);
      this.problem.set(this.i18n.t('price.unexpected'));
    }
  }

  private async startCheck(text: string, check: number): Promise<void> {
    this.preparing.set(false);
    this.pinned.set(false);
    this.problem.set(null);
    this.showHidden.set(false);
    this.collapsed.set(false);
    this.dirty.set(false);
    this.plan.set(null);
    this.augOpen.set(false);
    this.augPicked.set('');
    this.augQuery.set('');
    this.catOpen.set(false);
    this.catSel.set(null);
    bridge.price.tip(null, 0);
    this.svc.reset();
    this.game.prepare();
    // Portuguese client: translate the item text into the English format before reading.
    if (this.itemLang.isPt(text)) {
      this.preparing.set(true); // the first time downloads the Portuguese lists (a few seconds)
      const lerr = await this.itemLang.load();
      if (check !== this.checkNo) return;
      this.preparing.set(false);
      if (lerr) {
        this.problem.set(lerr);
        return;
      }
    }
    const parsed = parseItem(this.itemLang.translate(text));
    this.item.set(parsed);
    this.rarityPicked.set(false);
    if (!parsed) {
      this.problem.set(this.i18n.t('price.notItem'));
      return;
    }
    this.listing.set(this.cfg.config().price.listing);
    this.svc.syncLeague();
    this.preparing.set(true);
    const err = await this.svc.prepare();
    if (check !== this.checkNo) return;
    this.preparing.set(false);
    if (err) {
      this.problem.set(err);
      return;
    }
    const plan = this.withDefaults(buildPlan(parsed, this.data, this.rangePct()));
    this.plan.set(plan);
    // Lines the site did not recognise go to debug.log, so a player's report shows which mod failed.
    const fresh = plan.unmatched.filter((text) => !this.loggedUnmatched.has(text));
    fresh.forEach((text) => this.loggedUnmatched.add(text));
    if (fresh.length) bridge.price.logUnmatched(fresh.map((text) => ({ id: parsed.itemClass, text })));
    void this.loadExtraction(parsed);
    if (plan.stats.some((s) => s.tag === 'enchant')) {
      void this.data.anoints().then((a) => this.anoints.set(a));
      void this.svc.loadOils();
    }
    if (plan.mode === 'unsupported') {
      this.problem.set(plan.reason ? this.i18n.t(plan.reason, { cls: plan.reasonArg ?? '?' }) : this.i18n.t('price.unsupported'));
      return;
    }
    await this.search();
  }

  private withDefaults(plan: PricePlan): PricePlan {
    if (!this.cfg.config().price.defaultAll || plan.mode !== 'search' || plan.statsIgnored) return plan;
    return { ...plan, stats: plan.stats.map((s) => (s.kind === 'stat' && !s.hidden && s.tradeId ? { ...s, enabled: true } : s)) };
  }

  // The chosen rune is dropped; the rarity, currency and date the player picked stay.
  rebuild(preset: 'pseudo' | 'base'): void {
    const it = this.item();
    if (!it) return;
    this.augPicked.set('');
    const prev = this.plan()?.filters;
    const next = this.withDefaults(buildPlan(this.withCatalyst(it), this.data, this.rangePct(), preset));
    const picked = prev && this.rarityPicked() ? { rarity: prev.rarity } : {};
    this.plan.set(prev ? { ...next, filters: { ...next.filters, ...picked, currency: prev.currency, listed: prev.listed } } : next);
  }

  // Set by the rarity selector, cleared for each new item.
  readonly rarityPicked = signal(false);

  async search(): Promise<void> {
    const plan = this.plan();
    if (!plan) return;
    // A search is still running: what changed now is not in it, so the "search again" state stays on.
    if (this.svc.busy()) {
      this.dirty.set(true);
      return;
    }
    this.dirty.set(false);
    bridge.price.tip(null, 0);
    await this.svc.run(plan, this.listing());
  }

  touch(): void {
    this.plan.update((p) => (p ? { ...p, filters: { ...p.filters }, stats: [...p.stats] } : p));
    this.dirty.set(true);
  }

  setFilter<K extends keyof ItemFilterState>(key: K, patch: Partial<ItemFilterState[K]> | ItemFilterState[K]): void {
    this.plan.update((p) => {
      if (!p) return p;
      const cur = p.filters[key];
      const next = typeof patch === 'object' && patch !== null && typeof cur === 'object' ? { ...cur, ...patch } : patch;
      return { ...p, filters: { ...p.filters, [key]: next as ItemFilterState[K] } };
    });
    this.dirty.set(true);
  }

  setCurrency(v: string): void {
    this.setFilter('currency', v);
    this.dd.set('');
  }

  openTrade(): void {
    const url = this.svc.tradeUrl();
    if (url) void bridge.files.openExternal(url);
  }

  changeLeague(id: string): void {
    if (id === this.svc.league()) return;
    this.svc.pickLeague(id);
    this.catPrices.set(new Map());
    this.augPrices.set(new Map());
    if (this.catOpen() || this.catSel()) void this.loadCatPrices();
    const it = this.item();
    if (it) void this.loadExtraction(it);
    if (this.plan()?.stats.some((s) => s.tag === 'enchant')) void this.svc.loadOils();
    if (this.plan()) void this.search();
  }
}
