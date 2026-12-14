import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, effect, inject, signal, untracked } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { PobService } from '../background/pob.service';
import { FollowService } from '../builds/follow/follow.service';
import { I18n, TPipe } from '../i18n/i18n';
import { pobInstallState, pobInstallText } from '../background/pob-install';
import { IconComponent } from '../ui/icon.component';
import { SelectComponent, type SelectOption } from '../ui/select.component';
import { PobBuildBarComponent } from './pob-build-bar.component';
import { PobCompareComponent } from './pob-compare.component';
import { sheetResists, sheetStats } from './pob-sheet';
import { PobHelpComponent } from './pob-help.component';
import { PobUpgradeComponent } from './pob-upgrade.component';

type View = 'builds' | 'compare' | 'upgrade' | 'help';

const VIEWS: { id: View; icon: string }[] = [
  { id: 'builds', icon: 'library' },
  { id: 'compare', icon: 'swords' },
  { id: 'upgrade', icon: 'search' },
  { id: 'help', icon: 'help' },
];

@Component({
  selector: 'app-pob-builds',
  imports: [TPipe, IconComponent, FormsModule, NgTemplateOutlet, SelectComponent, PobBuildBarComponent, PobCompareComponent, PobUpgradeComponent, PobHelpComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './pob-builds.component.html',
  styleUrl: './pob-builds.component.scss',
})
export class PobBuildsComponent implements OnInit {
  protected pob = inject(PobService);
  protected follow = inject(FollowService);
  private router = inject(Router);
  private i18n = inject(I18n);
  protected readonly views = VIEWS;
  protected readonly view = signal<View>('builds');
  protected readonly importOpen = signal(false);
  protected readonly importName = signal('');
  protected readonly importCode = signal('');
  protected readonly editingId = signal('');
  protected readonly editingName = signal('');
  protected readonly incoming = signal<{ raw: string; at: number } | null>(null);
  protected readonly followFailed = signal(false);
  // Build picked while following one from a site: Minha build changes too, so it asks first.
  protected readonly swapAsk = signal<{ id: string; name: string; back: boolean } | null>(null);

  constructor() {
    inject(ActivatedRoute)
      .queryParamMap.pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe((p) => {
        const sub = p.get('sub');
        if (VIEWS.some((v) => v.id === sub)) this.view.set(sub as View);
      });
    effect(() => {
      if (this.pob.pendingTradeItem()) this.view.set('upgrade');
    });
    // The followed build changed some other way: the question no longer matches it.
    effect(() => {
      this.follow.build();
      untracked(() => this.swapAsk.set(null));
    });
  }

  protected readonly itemSetOptions = computed<SelectOption[]>(() => {
    const sets = this.pob.presets()?.item_sets?.item_sets ?? [];
    return sets.map((s) => ({ value: String(s.id), label: String(s.title || s.name || s.id) }));
  });

  protected readonly treeSetOptions = computed<SelectOption[]>(() => {
    const sets = this.pob.presets()?.tree_sets?.tree_sets ?? [];
    return sets.map((s) => ({ value: String(s.id), label: String(s.title || s.name || s.id) }));
  });

  protected readonly loadoutOptions = computed<SelectOption[]>(() => {
    const raw = this.pob.presets()?.loadouts?.loadouts ?? [];
    const out: SelectOption[] = [];
    for (const entry of raw) {
      if (typeof entry === 'string' && entry) {
        out.push({ value: entry, label: entry });
      } else if (entry && typeof entry === 'object') {
        const obj = entry as Record<string, unknown>;
        const val = String(obj['id'] ?? obj['name'] ?? obj['title'] ?? '');
        const label = String(obj['name'] ?? obj['title'] ?? val);
        if (val) out.push({ value: val, label });
      }
    }
    return out;
  });

  // PoB sends ids as numbers while the select works with strings.
  protected readonly itemSetValue = computed(() =>
    String(this.pob.activeProfile()?.itemSetId || this.pob.presets()?.item_sets?.active_id || this.itemSetOptions()[0]?.value || ''),
  );

  protected readonly treeSetValue = computed(() =>
    String(this.pob.activeProfile()?.treeSetId || this.pob.presets()?.tree_sets?.active_id || this.treeSetOptions()[0]?.value || ''),
  );

  protected readonly loadoutValue = computed(() =>
    String(this.pob.activeProfile()?.loadoutId || this.pob.presets()?.loadouts?.active || this.loadoutOptions()[0]?.value || ''),
  );

  protected readonly installState = computed(() => pobInstallState(this.pob));
  protected readonly installText = computed(() => pobInstallText(this.pob, this.i18n));

  protected readonly sheet = computed(() => sheetStats(this.pob.loadedBuild(), this.i18n));
  protected readonly resTiles = computed(() => sheetResists(this.pob.loadedBuild(), this.i18n));

  protected readonly buildLine = computed(() => {
    const prof = this.pob.activeProfile();
    const meta = prof?.meta;
    const cls = meta?.ascendClassName && meta.ascendClassName !== 'None' ? meta.ascendClassName : meta?.className;
    const level = meta?.level ? `${this.i18n.t('level.char')} ${meta.level}` : '';
    const ctx = prof ? `${this.i18n.t('pob.presets.context')}: ${this.i18n.t(prof.context === 'BOSS' ? 'pob.presets.boss' : 'pob.presets.map')}` : '';
    return [cls, level, ctx].filter(Boolean).join(' · ');
  });

  ngOnInit(): void {
    if (!this.pob.pobConfig().pobPath) {
      void this.pob.discover(true).then(() => {
        if (this.pob.activeProfile() && !this.pob.loadedBuild()) void this.pob.loadActiveProfile();
      });
      return;
    }
    if (!this.pob.validation()) void this.pob.validatePath();
    if (this.pob.activeProfile() && !this.pob.loadedBuild()) void this.pob.loadActiveProfile();
  }

  protected openSettings(): void {
    void this.router.navigateByUrl('/configuracoes?s=game');
  }

  protected async submitCode(): Promise<void> {
    const code = this.importCode().trim();
    if (!code) return;
    const prof = await this.pob.addProfileFromCode(code, this.importName().trim());
    if (prof) {
      this.importName.set('');
      this.importCode.set('');
      this.importOpen.set(false);
      await this.useProfile(prof.id);
    }
  }

  protected async addXml(): Promise<void> {
    const prof = await this.pob.addProfileFromXml();
    if (prof) await this.useProfile(prof.id);
  }

  // A build picked here is the followed build too (Minha build tab).
  protected async useProfile(id: string, confirmed = false): Promise<void> {
    if (this.pob.activeProfile()?.id === id) return;
    const b = this.follow.build();
    if (!confirmed && b && b.source.kind !== 'pob' && b.pob?.profileId !== id && b.stages.length > 1) {
      this.swapAsk.set({ id, name: this.pob.profiles().find((p) => p.id === id)?.name ?? '', back: !!b.pob });
      return;
    }
    this.swapAsk.set(null);
    this.followFailed.set(false);
    const r = await this.follow.followProfile(id);
    if (!r.ok) this.followFailed.set(true);
  }

  protected openFollowing(): void {
    void this.router.navigateByUrl('/minha-build');
  }

  protected startRename(id: string, currentName: string): void {
    this.editingId.set(id);
    this.editingName.set(currentName);
  }

  protected saveRename(id: string): void {
    this.pob.renameProfile(id, this.editingName());
    this.editingId.set('');
  }

  protected changePreset(patch: Parameters<PobService['updatePreset']>[0]): void {
    void this.pob.updatePreset(patch);
  }

  protected testFromTrade(raw: string): void {
    this.incoming.set({ raw, at: Date.now() });
    this.view.set('compare');
  }
}
