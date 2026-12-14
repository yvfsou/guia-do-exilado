import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TPipe } from '../../i18n/i18n';
import { CURRENCY_OPTIONS, LISTED_OPTIONS, RARITY_OPTIONS, type ListedOption, type Listing, type PricePlan, type RarityOption } from '../filters/interfaces';
import { PriceCheckState } from '../price-check.state';
import { impliedRarity } from '../trade/pathofexile-trade';

@Component({
  selector: 'app-result-options',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './result-options.component.html',
  styleUrl: './result-options.component.scss',
})
export class ResultOptionsComponent {
  protected state = inject(PriceCheckState);

  protected readonly listings: Listing[] = ['securable', 'available', 'online', 'any'];
  protected readonly listedOptions = LISTED_OPTIONS;
  protected readonly currencyOptions = CURRENCY_OPTIONS;

  protected readonly rarityOptions = RARITY_OPTIONS;

  // Shows exactly what the search sends.
  protected rarityShown(p: PricePlan): RarityOption {
    return p.filters.rarity.enabled ? p.filters.rarity.value : impliedRarity(p);
  }

  protected setRarity(v: RarityOption): void {
    this.state.setFilter('rarity', { enabled: true, value: v });
    this.state.rarityPicked.set(true);
    this.state.dd.set('');
  }

  protected toggleDd(which: 'listing' | 'listed' | 'currency' | 'rarity'): void {
    this.state.dd.set(this.state.dd() === which ? '' : which);
  }

  protected setListed(v: ListedOption): void {
    this.state.setFilter('listed', v);
    this.state.dd.set('');
  }

  protected setListing(l: Listing): void {
    this.state.listing.set(l);
    this.state.dirty.set(true);
    this.state.dd.set('');
  }
}
