import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { bridge } from '../background/bridge';
import { DISCORD_URL, DOCS_URL } from '../background/channel.service';
import { ConfigService } from '../background/config.service';
import { LogWatcherService } from '../background/log-watcher.service';
import { UpdateService } from '../background/update.service';
import { I18n, TPipe } from '../i18n/i18n';
import { IconComponent } from '../ui/icon.component';
import { hotkeyState, type HotkeyId } from '../ui/hotkey-state';
import { HELP_EN } from './help-content.en';
import { HELP_PT } from './help-content.pt';
import { HelpDemoComponent } from './help-demo.component';
import { HelpFixComponent } from './help-fix.component';
import { HOTKEY_MOMENTS } from './help-hotkeys';
import { HelpStartComponent } from './help-start.component';
import { HelpStatusComponent, type StatusFix } from './help-status.component';
import { blockText, helpSegments, plain, type Seg } from './help-text';
import { HelpWelcomeComponent } from './help-welcome.component';

export type HelpTab = 'inicio' | 'telas' | 'problemas' | 'contato';
const TABS: HelpTab[] = ['inicio', 'telas', 'problemas', 'contato'];
// Answers the "Something is not working" tab shows under the questions (not a screen card).
const FAQ_ID = 'problemas';
const COPIED_MS = 2500;

interface Hit {
  icon: string;
  title: string;
  snippet: string;
  section?: string;
  key?: HotkeyId;
}

const fold = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

@Component({
  selector: 'app-help',
  imports: [NgTemplateOutlet, TPipe, IconComponent, HelpDemoComponent, HelpStartComponent, HelpStatusComponent, HelpFixComponent, HelpWelcomeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './help.component.html',
  styleUrl: './help.component.scss',
})
export class HelpComponent {
  private i18n = inject(I18n);
  private cfg = inject(ConfigService);
  private log = inject(LogWatcherService);
  private updates = inject(UpdateService);
  private router = inject(Router);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private injector = inject(Injector);
  private start = viewChild(HelpStartComponent);
  private copiedTimer = 0;

  protected readonly tabs = TABS;
  protected readonly tab = signal<HelpTab>('inicio');
  protected readonly sectionId = signal('');
  protected readonly fixFlow = signal('');
  protected readonly query = signal('');
  protected readonly copied = signal<'' | 'ok' | 'fail'>('');
  // Shorter queries match almost everything.
  protected readonly searching = computed(() => fold(this.query().trim()).length >= 2);
  protected readonly showWelcome = computed(() => this.cfg.loaded() && !this.cfg.config().ui.welcomed);

  private readonly sections = computed(() => (this.i18n.lang() === 'en' ? HELP_EN : HELP_PT));
  protected readonly screens = computed(() => this.sections().filter((s) => s.id !== FAQ_ID));
  protected readonly faq = computed(() => this.sections().find((s) => s.id === FAQ_ID));
  protected readonly section = computed(() => this.screens().find((s) => s.id === this.sectionId()));
  private readonly index = computed(() => this.screens().findIndex((s) => s.id === this.sectionId()));
  protected readonly prev = computed(() => this.screens()[this.index() - 1]);
  protected readonly next = computed(() => (this.index() < 0 ? undefined : this.screens()[this.index() + 1]));

  protected readonly hits = computed<Hit[]>(() => {
    if (!this.searching()) return [];
    const q = fold(this.query().trim());
    const out: Hit[] = [];
    for (const m of HOTKEY_MOMENTS)
      for (const id of m.keys) {
        const title = this.i18n.t('help.hk.' + id);
        const keys = this.cfg.config().hotkeys[id] ?? '';
        if (fold(title).includes(q) || fold(keys) === q) out.push({ icon: 'keyboard', title, snippet: keys || this.i18n.t('help.unset'), key: id });
      }
    for (const s of this.sections()) {
      const texts = [s.title, s.short, s.intro, ...s.blocks.map(blockText)].map((t) => plain(t, (id) => this.key(id).text)).filter(Boolean);
      const found = texts.find((t) => fold(t).includes(q));
      if (found) out.push({ icon: s.icon, title: s.title, snippet: found, section: s.id });
    }
    return out;
  });

  constructor() {
    inject(ActivatedRoute)
      .queryParamMap.pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe((p) => {
        const t = p.get('tab') as HelpTab | null;
        const s = p.get('s');
        // Our own URL updates come back here too: only act when the page shows something else.
        if (s && (s === FAQ_ID || this.screens().some((x) => x.id === s))) {
          if (s !== this.sectionId() || this.searching()) this.showSection(s);
        } else if (t && TABS.includes(t) && (t !== this.tab() || this.sectionId() || this.searching())) this.showTab(t);
      });
  }

  // The URL follows the tab, so the top alert (/ajuda?tab=inicio) still works with Help already open.
  protected setTab(t: HelpTab): void {
    this.showTab(t);
    void this.router.navigate([], { queryParams: { tab: t }, replaceUrl: true });
  }

  protected openSection(id: string): void {
    this.showSection(id);
    void this.router.navigate([], { queryParams: { s: id }, replaceUrl: true });
  }

  private showTab(t: HelpTab): void {
    this.tab.set(t);
    this.sectionId.set('');
    this.query.set('');
    if (t !== 'problemas') this.fixFlow.set('');
    this.scrollTop();
  }

  private showSection(id: string): void {
    this.showTab(id === FAQ_ID ? 'problemas' : 'telas');
    this.sectionId.set(id === FAQ_ID ? '' : id);
  }

  protected openHit(h: Hit): void {
    if (h.section) this.openSection(h.section);
    else if (h.key) this.showKey(h.key);
  }

  protected statusFix(f: StatusFix): void {
    if (f.route) void this.router.navigateByUrl(f.route);
    else if (f.flow) {
      this.setTab('problemas');
      this.fixFlow.set(f.flow);
    } else if (f.conflict) {
      this.setTab('inicio');
      afterNextRender(() => this.start()?.focusRefused(), { injector: this.injector });
    }
  }

  protected fromFix(ev: { tab: 'inicio' | 'contato'; key?: HotkeyId }): void {
    if (ev.key) this.showKey(ev.key);
    else this.setTab(ev.tab);
  }

  // After the start page renders, the row scrolls in and waits for the new key.
  private showKey(id: HotkeyId): void {
    this.setTab('inicio');
    afterNextRender(() => this.start()?.focusKey(id), { injector: this.injector });
  }

  protected closeWelcome(): void {
    this.cfg.patch('ui', { welcomed: true });
  }

  private scrollTop(): void {
    this.host.nativeElement.scrollTo({ top: 0 });
  }

  protected segs(text: string): Seg[] {
    return helpSegments(text);
  }

  protected key(id: string): { text: string; on: boolean } {
    const { keys, state } = hotkeyState(this.cfg.config(), id as HotkeyId);
    if (state === 'off') return { text: this.i18n.t('help.off'), on: false };
    if (state === 'unset') return { text: this.i18n.t('help.unset'), on: false };
    return { text: keys, on: true };
  }

  protected go(route: string): void {
    void this.router.navigateByUrl(route);
  }

  protected url(kind: 'discord' | 'docs'): void {
    void bridge.files.openExternal(kind === 'discord' ? DISCORD_URL : DOCS_URL);
  }

  // Only what helps support: version, languages and what the app sees of the game (no names, paths or accounts).
  protected async copyInfo(): Promise<void> {
    const t = (k: string) => this.i18n.t(k);
    const up = this.updates.status();
    const env = this.log.env();
    const c = this.cfg.config();
    const game = env.gameElevated ? t('help.st.admin') : env.gameMissing ? t('help.st.noGame') : t('help.st.game');
    const lines = [
      `Guia do Exilado ${up?.current ?? '?'} (${up?.kind ?? '?'})`,
      `${t('help.info.lang')}: ${c.ui.lang} / ${c.ui.gameNames}`,
      `${t('help.info.game')}: ${game}`,
      `${t('help.info.log')}: ${this.log.status()}`,
      `${t('help.info.refused')}: ${(env.hotkeyConflicts ?? []).join(', ') || '-'}`,
    ];
    const ok = await bridge.clipboard.write(lines.join('\n')).catch(() => false);
    this.copied.set(ok ? 'ok' : 'fail');
    clearTimeout(this.copiedTimer);
    this.copiedTimer = window.setTimeout(() => this.copied.set(''), COPIED_MS);
  }
}
