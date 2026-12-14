import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { IconsService } from '../../background/icons.service';
import { TPipe } from '../../i18n/i18n';
import { GamePipe } from '../game-text.service';
import { PriceCheckState } from '../price-check.state';
import { PriceService } from '../trade/price.service';
import type { ItemFilterState, NumFilter } from './interfaces';
import { NumFieldComponent } from './num-field.component';

type NumKey = 'ilvl' | 'quality' | 'gemLevel' | 'tier' | 'sockets' | 'gemSockets' | 'unidTier' | 'reqLevel';

interface NumChip {
  key: NumKey;
  label: string;
  max: boolean;
  maxOnly?: boolean;
}

@Component({
  selector: 'app-item-filters',
  imports: [NgTemplateOutlet, TPipe, GamePipe, NumFieldComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './item-filters.component.html',
  styleUrl: './item-filters.component.scss',
})
export class ItemFiltersComponent {
  protected state = inject(PriceCheckState);
  private svc = inject(PriceService);
  private icons = inject(IconsService);

  protected readonly enabledCount = computed(() => (this.state.plan()?.stats ?? []).filter((s) => s.enabled).length);

  protected readonly numChips = computed<NumChip[]>(() => {
    const p = this.state.plan();
    if (!p || p.mode !== 'search') return [];
    const f = p.filters;
    const out: NumChip[] = [];
    if (f.ilvl.min !== null && !p.unique && !p.gem && !p.isWaystone) out.push({ key: 'ilvl', label: 'price.ilvl', max: false });
    if (p.isWaystone && f.tier.min) out.push({ key: 'tier', label: 'price.tier', max: true });
    if (p.gem) out.push({ key: 'gemLevel', label: 'price.gemLevel', max: true });
    if (p.gem && f.gemSockets.min) out.push({ key: 'gemSockets', label: 'price.gemSockets', max: false });
    if (f.unidTier?.min) out.push({ key: 'unidTier', label: 'price.unidTier', max: false });
    if (f.quality.min) out.push({ key: 'quality', label: 'price.quality', max: false });
    if (!p.gem && f.sockets.min) out.push({ key: 'sockets', label: 'price.sockets', max: false });
    if (f.reqLevel.max && !p.gem && !p.unique && !p.isWaystone) out.push({ key: 'reqLevel', label: 'price.reqLevel', max: false, maxOnly: true });
    return out;
  });

  protected readonly showFlags = computed(() => {
    const p = this.state.plan();
    return !!p && p.mode === 'search' && !p.unique && !p.gem && !p.isWaystone;
  });

  // Waystones have none of the three, so no empty grid cell is left for them.
  protected readonly hasFlags = computed(() => {
    const p = this.state.plan();
    return !!p && (!!p.foilItem || !p.isWaystone || this.showFlags());
  });

  protected icon(name: string): string {
    return this.icons.get(name);
  }

  protected cycleCorrupted(): void {
    const order: ItemFilterState['corrupted'][] = ['any', 'yes', 'no'];
    const cur = this.state.plan()?.filters.corrupted ?? 'any';
    this.state.setFilter('corrupted', order[(order.indexOf(cur) + 1) % 3]);
  }

  protected cycleFlag(key: 'mirrored' | 'sanctified' | 'foil'): void {
    const order: ('any' | 'yes' | 'no')[] = key === 'foil' ? ['any', 'yes'] : ['any', 'yes', 'no'];
    const cur = this.state.plan()?.filters[key] ?? 'any';
    this.state.setFilter(key, order[(order.indexOf(cur) + 1) % order.length]);
  }

  // Touching the value turns the filter on.
  protected setNum(key: NumKey, patch: Partial<NumFilter>): void {
    this.state.setFilter(key, { ...patch, enabled: true } as Partial<ItemFilterState[NumKey]>);
  }

  protected toggleNum(key: NumKey): void {
    const cur = this.state.plan()?.filters[key];
    if (cur) this.state.setFilter(key, { enabled: !cur.enabled } as Partial<ItemFilterState[NumKey]>);
  }

  protected async togglePreset(): Promise<void> {
    const p = this.state.plan();
    if (!p || !this.state.item() || this.svc.busy()) return;
    this.state.rebuild(p.preset === 'base' ? 'pseudo' : 'base');
    await this.state.search();
  }

  protected pickUnique(name: string): void {
    const p = this.state.plan();
    if (!p) return;
    this.state.plan.set({ ...p, unique: { name, type: p.baseType ?? '' }, title: name, subtitle: p.baseType ?? '', candidates: [], reason: undefined, canToggleBase: false, fixedLabel: p.baseType ?? '', filters: { ...p.filters, byBase: false, mirrored: 'any', sanctified: 'any' } });
    void this.state.search();
  }
}
