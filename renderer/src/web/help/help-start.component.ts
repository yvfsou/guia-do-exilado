import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal } from '@angular/core';
import { ConfigService, defaultHotkeys } from '../background/config.service';
import { LogWatcherService } from '../background/log-watcher.service';
import { TPipe } from '../i18n/i18n';
import { HotkeyFieldComponent } from '../ui/hotkey-field.component';
import { assignHotkey } from '../ui/hotkey-swap';
import { hotkeyState, type HotkeyId } from '../ui/hotkey-state';
import { IconComponent } from '../ui/icon.component';
import { HOTKEY_MOMENTS, TOP_HOTKEYS, hasConflict } from './help-hotkeys';

const RESET_CONFIRM_MS = 4000;

@Component({
  selector: 'app-help-start',
  imports: [TPipe, IconComponent, HotkeyFieldComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './help-start.component.html',
  styleUrl: './help-start.component.scss',
})
export class HelpStartComponent {
  private cfg = inject(ConfigService);
  private log = inject(LogWatcherService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly top = TOP_HOTKEYS;
  protected readonly moments = HOTKEY_MOMENTS;
  protected readonly activeMoment = signal(HOTKEY_MOMENTS[0].id);
  protected readonly confirmReset = signal(false);
  private readonly defaults = defaultHotkeys();
  private resetTimer = 0;

  protected readonly conflicts = computed(() => this.log.env().hotkeyConflicts ?? []);

  protected state(id: HotkeyId): 'on' | 'off' | 'unset' {
    return hotkeyState(this.cfg.config(), id).state;
  }

  protected refused(id: HotkeyId): boolean {
    return hasConflict(this.cfg.config().hotkeys[id] ?? '', this.conflicts());
  }

  protected changed(id: HotkeyId): boolean {
    return (this.cfg.config().hotkeys[id] ?? '').toLowerCase() !== (this.defaults[id] ?? '').toLowerCase();
  }

  protected omnikeyOn(): boolean {
    return this.cfg.config().itemInfo.omnikey;
  }

  protected toggleOmnikey(ev: Event): void {
    this.cfg.patch('itemInfo', { omnikey: (ev.target as HTMLInputElement).checked });
  }

  protected restore(id: HotkeyId): void {
    const hotkeys = this.cfg.config().hotkeys as unknown as Record<string, string>;
    this.cfg.patch('hotkeys', assignHotkey(hotkeys, id, this.defaults[id] ?? '') as never);
  }

  // First click asks, a second click within a few seconds restores every key.
  protected restoreAll(): void {
    clearTimeout(this.resetTimer);
    if (!this.confirmReset()) {
      this.confirmReset.set(true);
      this.resetTimer = window.setTimeout(() => this.confirmReset.set(false), RESET_CONFIRM_MS);
      return;
    }
    this.confirmReset.set(false);
    this.cfg.patch('hotkeys', defaultHotkeys());
  }

  // Used by the status badge: shows the first key Windows refused.
  focusRefused(): void {
    const id = Object.keys(this.cfg.config().hotkeys).find((k) => this.refused(k as HotkeyId));
    if (id) this.focusKey(id as HotkeyId);
  }

  protected goMoment(id: string): void {
    this.activeMoment.set(id);
    this.host.nativeElement.querySelector(`#hk-group-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // Used by the Help search and the fix flows: shows the row and leaves it ready for a new key.
  focusKey(id: HotkeyId): void {
    const row = this.host.nativeElement.querySelector<HTMLElement>(`#hk-row-${id}`);
    if (!row) return;
    row.scrollIntoView({ behavior: 'smooth', block: 'center' });
    row.querySelector<HTMLInputElement>('input.hk')?.focus({ preventScroll: true });
  }
}
