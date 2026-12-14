import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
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
  template: `<input class="hk" readonly [value]="value() || ('settings.hk.none' | t)" (keydown)="capture($event)" [title]="'settings.hk.hint' | t" />`,
  styles: `
    :host {
      display: inline-block;
    }
    .hk {
      width: 150px;
      text-align: center;
      cursor: pointer;
      padding: 7px 12px;
      border-radius: 999px;
      border: 1px solid var(--line-2);
      background: #14110e;
      color: var(--text);
      font-size: var(--fs-md);
    }
    .hk:focus {
      outline: none;
      border-color: var(--copper-2);
    }
  `,
})
export class HotkeyFieldComponent {
  private cfg = inject(ConfigService);
  readonly name = input.required<HotkeyName>();
  readonly single = input(false);
  protected readonly value = computed(() => this.cfg.config().hotkeys[this.name()]);

  protected capture(ev: KeyboardEvent): void {
    if (ev.key === 'Tab') return; // Tab / Shift+Tab move between fields (never captured)
    ev.preventDefault();
    const name = this.name();
    // The Guide's hold key may be ESC itself (its default); there only Backspace/Delete clear it.
    if (ev.key === 'Escape' && name === 'guideHold' && !ev.ctrlKey && !ev.altKey && !ev.shiftKey) {
      this.assign('Escape');
      return;
    }
    if (ev.key === 'Escape' || ev.key === 'Backspace' || ev.key === 'Delete') {
      this.cfg.patch('hotkeys', { [name]: '' } as never);
      return;
    }
    if (['Control', 'Shift', 'Alt', 'Meta'].includes(ev.key)) return;
    if (this.single()) {
      const key = ev.ctrlKey || ev.altKey || ev.shiftKey ? '' : singleKeyName(ev);
      if (!key) return;
      this.assign(key);
      return;
    }
    if (ev.key === 'CapsLock') {
      this.assign('Capslock');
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
    this.assign(combo);
  }

  private assign(key: string): void {
    const hotkeys = this.cfg.config().hotkeys as unknown as Record<string, string>;
    this.cfg.patch('hotkeys', assignHotkey(hotkeys, this.name(), key) as never);
  }
}
