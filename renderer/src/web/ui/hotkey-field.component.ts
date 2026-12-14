import { ChangeDetectionStrategy, Component, computed, inject, input, signal, type OnDestroy } from '@angular/core';
import { bridge } from '../background/bridge';
import { ConfigService } from '../background/config.service';
import { TPipe } from '../i18n/i18n';
import type { AppConfig } from '../background/models';
import { singleKeyName } from './key-label';
import { assignHotkey } from './hotkey-swap';

export type HotkeyName = keyof AppConfig['hotkeys'];

// `single`: a key read inside an open overlay (one key, no modifiers, saved as Windows names it; see singleKeyName).
const RESERVED = new Set(['Ctrl+Alt+C', 'Ctrl+C', 'Ctrl+V', 'Ctrl+F', 'Ctrl+A']);
// Key names Electron's globalShortcut understands; dead keys, Ç, AltGraph and the like would never register.
// Keys whose held state main can read (win32 vkOf): the Guide's hold key must be one of them.
const HOLD_KEY = /^([A-Z0-9]|F([1-9]|1\d|2[0-4])|Space|Tab|Enter|Backspace|Delete|Insert|Home|End|PageUp|PageDown|Up|Down|Left|Right|Capslock|Escape|=|-)$/;
const ELECTRON_KEY = /^([A-Z0-9]|F([1-9]|1\d|2[0-4])|Space|Tab|Capslock|NumLock|ScrollLock|Backspace|Delete|Insert|Enter|Up|Down|Left|Right|Home|End|PageUp|PageDown|Escape|PrintScreen|[)!@#$%^&*(:;+=<,_\->.?/~`{\][|\\}"'])$/;

@Component({
  selector: 'app-hotkey-field',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<input
    class="hk"
    [class.big]="big()"
    [class.empty]="!value()"
    readonly
    [value]="waiting() ? ('help.hk.press' | t) : value() || ('settings.hk.none' | t)"
    (focus)="setWaiting(true)"
    (blur)="setWaiting(false, $event)"
    (keydown)="capture($event)"
    [title]="'settings.hk.hint' | t"
    [attr.aria-label]="label() || null"
  />`,
  styles: `
    :host {
      display: inline-block;
    }
    .hk {
      width: 150px;
      text-align: center;
      cursor: pointer;
      padding: 7px 10px;
      border-radius: 8px;
      border: 1px solid var(--copper-dim);
      border-bottom-width: 3px;
      background: #120f0c;
      color: var(--copper-2);
      font-family: Consolas, 'Cascadia Mono', monospace;
      font-size: var(--fs-sm);
      transition: border-color 0.15s, box-shadow 0.15s;
    }
    .hk:hover {
      border-color: var(--copper);
    }
    .hk.big {
      font-size: var(--fs-lg);
      padding: 9px 10px;
    }
    .hk.empty {
      color: var(--muted);
      border-color: var(--line-2);
      font-family: var(--font-body);
    }
    .hk:focus {
      outline: none;
      border-color: var(--ember);
      color: var(--ember);
      font-family: var(--font-body);
      box-shadow: 0 0 0 4px rgba(255, 155, 74, 0.18);
    }
  `,
})
export class HotkeyFieldComponent implements OnDestroy {
  private cfg = inject(ConfigService);
  readonly name = input.required<HotkeyName>();
  readonly single = input(false);
  readonly big = input(false);
  readonly label = input('');
  protected readonly waiting = signal(false);

  // Leaving the page while the field waits fires no blur.
  ngOnDestroy(): void {
    if (this.waiting()) bridge.env.keyCapture(false);
  }

  protected setWaiting(on: boolean, ev?: FocusEvent): void {
    // The window lost focus (Guide hidden, alt-tab): drop the field so it does not refocus itself on return.
    if (!on && ev && !document.hasFocus()) (ev.target as HTMLElement | null)?.blur?.();
    this.waiting.set(on);
    bridge.env.keyCapture(on);
  }
  protected readonly value = computed(() => this.cfg.config().hotkeys[this.name()]);

  protected capture(ev: KeyboardEvent): void {
    if (ev.key === 'Tab') return; // Tab / Shift+Tab move between fields (never captured)
    // A held key repeats (ESC held to open the Guide would wipe the field).
    if (ev.repeat) {
      ev.preventDefault();
      return;
    }
    ev.preventDefault();
    const name = this.name();
    // The Guide's hold key may be ESC itself (its default); there only Backspace/Delete clear it.
    if (ev.key === 'Escape' && name === 'guideHold' && !ev.ctrlKey && !ev.altKey && !ev.shiftKey) {
      this.assign('Escape', ev);
      return;
    }
    if (ev.key === 'Escape' || ev.key === 'Backspace' || ev.key === 'Delete') {
      this.cfg.patch('hotkeys', { [name]: '' } as never);
      (ev.target as HTMLElement | null)?.blur?.();
      return;
    }
    if (['Control', 'Shift', 'Alt', 'Meta'].includes(ev.key)) return;
    if (this.single()) {
      const key = ev.ctrlKey || ev.altKey || ev.shiftKey ? '' : singleKeyName(ev);
      if (!key) return;
      this.assign(key, ev);
      return;
    }
    if (ev.key === 'CapsLock') {
      this.assign('Capslock', ev);
      return;
    }
    let key = ev.key.length === 1 ? ev.key.toUpperCase() : ev.key;
    if (/^Arrow/.test(key)) key = key.replace('Arrow', '');
    if (key === ' ') key = 'Space';
    if (!ELECTRON_KEY.test(key)) return;
    const mods = [ev.ctrlKey && 'Ctrl', ev.altKey && 'Alt', ev.shiftKey && 'Shift'].filter(Boolean);
    const isF = /^F\d{1,2}$/.test(key);
    if (!mods.length && !isF && !/^(PageUp|PageDown|Home|End|Insert)$/.test(key)) return; // requires a modifier for common keys
    const combo = [...mods, key].join('+');
    // Shift+letter would eat capitals in chat; the others are the keys the app itself sends to the game.
    if ((mods.length === 1 && mods[0] === 'Shift' && key.length === 1) || RESERVED.has(combo)) return;
    if (name === 'guideHold' && !HOLD_KEY.test(key)) return;
    this.assign(combo, ev);
  }

  private assign(key: string, ev: KeyboardEvent): void {
    const hotkeys = this.cfg.config().hotkeys as unknown as Record<string, string>;
    this.cfg.patch('hotkeys', assignHotkey(hotkeys, this.name(), key) as never);
    // Done: the field shows the new key instead of "press a key".
    (ev.target as HTMLElement | null)?.blur?.();
  }
}
