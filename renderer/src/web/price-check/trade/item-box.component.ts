import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { TipItem } from './price-tip';

// Game-like item box: the price check eye, the Minha build tab and the Alt+B card draw items with it.
@Component({
  selector: 'app-item-box',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class]': "'r-' + tip().rarity" },
  template: `
    <div class="head">
      @for (line of tip().title; track $index) {
        <div>{{ line }}</div>
      }
    </div>
    <div class="main">
      @if (tip().icon) {
        <img class="icon" [src]="tip().icon" alt="" />
      }
      <div class="body">
        @for (sec of tip().sections; track $index; let last = $last) {
          <div class="sec">
            @for (l of sec; track $index) {
              <div class="ln" [class]="'k-' + l.kind">
                @if (l.label) {
                  <span class="lb">{{ l.label }}</span>
                }
                <span [class]="l.tone ? 'tone-' + l.tone : ''">{{ l.text }}</span>
                @if (l.tier) {
                  <span class="tier" [class.s]="l.tier.startsWith('S')">{{ l.tier }}</span>
                }
              </div>
            }
          </div>
          @if (!last) {
            <hr />
          }
        }
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
      background: #000;
      border: 1px solid #5c4a35;
      border-radius: 6px;
      color: #d6cdbf;
      font-family: var(--font-body);
      font-size: var(--fs-sm);
      overflow: hidden;
    }
    .head {
      padding: 6px 10px;
      text-align: center;
      font-family: var(--font-title);
      font-size: var(--fs-sm);
      letter-spacing: 0.04em;
      background: linear-gradient(180deg, #2a2118, #120e0a);
      border-bottom: 1px solid #3a2f23;
    }
    :host(.r-normal) .head {
      color: #e8e2d6;
    }
    :host(.r-magic) .head {
      color: #8888ff;
    }
    :host(.r-rare) .head {
      color: #ffff77;
    }
    :host(.r-unique) .head {
      color: #ff8a32;
    }
    :host(.r-gem) .head {
      color: #1ba29b;
    }
    :host(.r-currency) .head {
      color: #aa9e82;
    }
    .main {
      display: flex;
      align-items: flex-start;
    }
    .icon {
      flex: none;
      max-width: 96px;
      max-height: 190px;
      margin: 8px 0 8px 8px;
      object-fit: contain;
    }
    .body {
      flex: 1;
      min-width: 0;
      padding: 6px 8px;
      text-align: center;
    }
    .ln {
      line-height: 1.35;
    }
    .lb {
      color: #8a8275;
    }
    .k-implicit,
    .k-enchant,
    .k-rune {
      color: #8f8fff;
    }
    .k-enchant {
      color: #b8b8ff;
    }
    .k-rune {
      color: #d6cdbf;
    }
    .k-explicit,
    .k-crafted {
      color: #8f8fff;
    }
    .k-fractured {
      color: #b59a58;
    }
    .k-desecrated {
      color: #9fd3c2;
    }
    .k-desc,
    .k-flavour {
      color: #af6025;
      font-style: italic;
    }
    .k-req {
      color: #8a8275;
    }
    .k-state {
      color: #d20000;
    }
    .tone-1 {
      color: #8888ff;
    }
    .tone-4 {
      color: #e0643c;
    }
    .tone-5 {
      color: #6a9ee0;
    }
    .tone-6 {
      color: #f0d050;
    }
    .tone-7 {
      color: #d02090;
    }
    .tone-9 {
      color: #d20000;
    }
    .tier {
      margin-left: 6px;
      font-size: var(--fs-xs);
      color: #ff9a9a;
      &.s {
        color: #8fc4ff;
      }
    }
    hr {
      border: 0;
      height: 2px;
      margin: 5px 0;
      background: linear-gradient(90deg, transparent, #6b5d4a, transparent);
    }
  `,
})
export class ItemBoxComponent {
  readonly tip = input.required<TipItem>();
}
