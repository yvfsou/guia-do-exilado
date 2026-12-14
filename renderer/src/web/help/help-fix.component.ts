import { ChangeDetectionStrategy, Component, computed, inject, model, output, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ConfigService } from '../background/config.service';
import { LogWatcherService } from '../background/log-watcher.service';
import { TPipe } from '../i18n/i18n';
import { hotkeyState, type HotkeyId } from '../ui/hotkey-state';
import { IconComponent } from '../ui/icon.component';
import { FIX_FLOWS, FIX_NODES, type FixGo, type FixNode } from './help-fix';
import { HOTKEY_MOMENTS, hasConflict } from './help-hotkeys';

// Keys listed in "Which key?": everything but the ones read inside an overlay.
const PICK_KEYS: HotkeyId[] = HOTKEY_MOMENTS.filter((m) => !m.single).flatMap((m) => m.keys);

interface KeyAnswer {
  text: string;
  params?: Record<string, string>;
  go: FixGo;
  key?: HotkeyId;
}

@Component({
  selector: 'app-help-fix',
  imports: [TPipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flows">
      @for (f of flows; track f.id) {
        <button type="button" class="flow" [class.on]="flow() === f.id" (click)="start(f.id)">
          <app-icon [name]="f.icon" [size]="22" />
          <b>{{ f.title | t }}</b>
        </button>
      }
    </div>

    @if (flow()) {
      <div class="steps">
        @for (id of path(); track $index; let last = $last) {
          @let n = node(id);
          @if (n.q) {
            <div class="q" [class.done]="!last || picked()">
              <b>{{ n.q | t }}</b>
              @if (last && n.opts) {
                <div class="opts">
                  @for (o of n.opts; track o.label) {
                    <button type="button" class="btn" (click)="answer(o.next)">{{ o.label | t }}</button>
                  }
                </div>
              }
              @if (last && n.pickKey) {
                <div class="opts">
                  @for (k of pickKeys; track k) {
                    <button type="button" class="btn" [class.on]="picked() === k" (click)="picked.set(k)">{{ 'help.hk.' + k | t }}</button>
                  }
                </div>
              }
            </div>
          }
          @if (n.a) {
            <div class="ans">
              <span>✓ {{ n.a | t }}</span>
              @if (n.go) {
                <button type="button" class="btn go" (click)="follow(n.go)">{{ n.go.label | t }}</button>
              }
            </div>
          }
        }
        @if (keyAnswer(); as k) {
          <div class="ans">
            <span>✓ {{ k.text | t: k.params }}</span>
            <button type="button" class="btn go" (click)="follow(k.go, k.key)">{{ k.go.label | t }}</button>
          </div>
        }
        <button type="button" class="again" (click)="start(flow())">↺ {{ 'help.fix.again' | t }}</button>
      </div>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--space-lg);
    }
    .flows {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: var(--space-sm);
    }
    .flow {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 16px;
      border: 1px solid var(--line);
      border-radius: 12px;
      background: var(--panel);
      color: var(--copper-2);
      text-align: left;
      cursor: pointer;
      b {
        font-size: var(--fs-md);
        font-weight: 600;
        color: var(--title);
      }
      &:hover {
        border-color: var(--copper-dim);
      }
      &.on {
        border-color: var(--copper);
        background: var(--panel-2);
      }
    }
    .steps {
      display: grid;
      gap: var(--space-sm);
    }
    .q,
    .ans {
      padding: 14px 16px;
      border-radius: 12px;
      font-size: var(--fs-md);
    }
    .q {
      border: 1px solid var(--line);
      background: var(--panel);
      color: var(--title);
      &.done > b {
        opacity: 0.6;
      }
    }
    .ans {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: var(--space-md);
      border: 1px solid rgba(127, 209, 139, 0.35);
      background: rgba(127, 209, 139, 0.08);
      color: var(--text);
    }
    .opts {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-sm);
      margin-top: var(--space-sm);
    }
    .btn {
      padding: 6px 14px;
      border: 1px solid var(--line-2);
      border-radius: 8px;
      background: var(--panel-2);
      color: var(--text-2);
      font-size: var(--fs-sm);
      cursor: pointer;
      &:hover,
      &.on {
        border-color: var(--copper-dim);
        color: var(--title);
      }
      &.go {
        border-color: var(--copper);
        color: var(--copper-2);
      }
    }
    .again {
      justify-self: start;
      border: 0;
      background: none;
      color: var(--muted);
      font-size: var(--fs-xs);
      cursor: pointer;
      &:hover {
        color: var(--copper-2);
      }
    }
  `,
})
export class HelpFixComponent {
  private cfg = inject(ConfigService);
  private log = inject(LogWatcherService);
  private router = inject(Router);

  // Empty = only the list of problems.
  readonly flow = model('');
  // Asks the Help page to open a tab (and, from "Which key?", the row of that key).
  readonly openTab = output<{ tab: 'inicio' | 'contato'; key?: HotkeyId }>();

  protected readonly flows = FIX_FLOWS;
  protected readonly pickKeys = PICK_KEYS;
  private readonly answers = signal<string[]>([]);
  protected readonly picked = signal<HotkeyId | null>(null);

  protected readonly path = computed(() => {
    const f = FIX_FLOWS.find((x) => x.id === this.flow());
    return f ? [f.start, ...this.answers()] : [];
  });

  protected readonly keyAnswer = computed<KeyAnswer | null>(() => {
    const id = this.picked();
    if (!id) return null;
    const c = this.cfg.config();
    const { keys, state } = hotkeyState(c, id);
    const change: FixGo = { label: 'help.fix.goChange', tab: 'inicio' };
    if (state === 'off') return { text: 'help.fix.keyOff', go: { label: 'help.fix.goSettings', route: '/configuracoes' } };
    if (state === 'unset') return { text: 'help.fix.keyUnset', go: change, key: id };
    if (hasConflict(c.hotkeys[id] ?? '', this.log.env().hotkeyConflicts ?? [])) return { text: 'help.fix.keyRefused', params: { k: keys }, go: change, key: id };
    return { text: 'help.fix.keyOk', params: { k: keys }, go: { label: 'help.fix.goContact', tab: 'contato' } };
  });

  protected node(id: string): FixNode {
    return FIX_NODES[id];
  }

  start(id: string): void {
    this.answers.set([]);
    this.picked.set(null);
    this.flow.set(id);
  }

  protected answer(next: string): void {
    this.answers.update((a) => [...a, next]);
  }

  protected follow(go: FixGo, key?: HotkeyId): void {
    if (go.flow) this.start(go.flow);
    else if (go.route) void this.router.navigateByUrl(go.route);
    else if (go.tab) this.openTab.emit({ tab: go.tab, key });
  }
}
