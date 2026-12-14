import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, computed, inject, output } from '@angular/core';
import { ConfigService } from '../background/config.service';
import { TPipe } from '../i18n/i18n';
import { hotkeyState } from '../ui/hotkey-state';

// First run only: three steps over the Help start page.
@Component({
  selector: 'app-help-welcome',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="back" role="presentation">
      <div class="box" role="dialog" aria-modal="true" [attr.aria-label]="'help.welcome' | t" (keydown.escape)="close.emit()">
        <h2>{{ 'help.welcome' | t }}</h2>
        <ol>
          <li><b>1</b><span>{{ 'help.welcome.1' | t }}</span></li>
          <li><b>2</b><span>{{ 'help.welcome.2' | t }}</span></li>
          <li>
            <b>3</b><span>{{ 'help.welcome.3' | t }} <kbd>{{ priceKey() }}</kbd></span>
          </li>
        </ol>
        <button type="button" class="go" (click)="close.emit()">{{ 'help.welcome.go' | t }}</button>
      </div>
    </div>
  `,
  styles: `
    .back {
      position: fixed;
      inset: 0;
      z-index: 50;
      display: grid;
      place-items: center;
      background: rgba(0, 0, 0, 0.6);
    }
    .box {
      display: grid;
      gap: var(--space-lg);
      width: min(540px, 92vw);
      padding: var(--space-xl);
      border: 1px solid var(--copper-dim);
      border-radius: 14px;
      background: var(--panel);
      box-shadow: var(--shadow);
    }
    h2 {
      margin: 0;
      font-family: var(--font-title);
      font-size: var(--fs-xl);
      color: var(--title);
    }
    ol {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: var(--space-sm);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: grid;
      justify-items: center;
      gap: 6px;
      padding: var(--space-md);
      border: 1px solid var(--line);
      border-radius: var(--radius);
      background: var(--bg-2);
      font-size: var(--fs-sm);
      color: var(--text-2);
      text-align: center;
      b {
        font-family: var(--font-title);
        font-size: var(--fs-lg);
        color: var(--copper-2);
      }
    }
    kbd {
      padding: 1px 6px;
      border: 1px solid var(--copper-dim);
      border-radius: 6px;
      background: #120f0c;
      color: var(--copper-2);
      font-size: var(--fs-xs);
    }
    .go {
      justify-self: end;
      padding: 8px 20px;
      border: 1px solid var(--copper);
      border-radius: 8px;
      background: rgba(201, 138, 82, 0.15);
      color: var(--copper-2);
      font-size: var(--fs-md);
      font-weight: 600;
      cursor: pointer;
      &:hover {
        background: rgba(201, 138, 82, 0.28);
      }
    }
  `,
})
export class HelpWelcomeComponent {
  private cfg = inject(ConfigService);
  readonly close = output<void>();

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef);
    afterNextRender(() => host.nativeElement.querySelector<HTMLButtonElement>('.go')?.focus());
  }
  protected readonly priceKey = computed(() => hotkeyState(this.cfg.config(), 'priceCheck').keys || '—');
}
