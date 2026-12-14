import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { TPipe } from '../i18n/i18n';
import { IconComponent } from '../ui/icon.component';
import { GuideTextComponent, RewardLineComponent } from '../ui/guide-text.component';
import type { HudSnapshot } from '../background/models';
import { HudBonusComponent } from './hud-bonus.component';
import { hudKindIcon, hudTitleParts } from './hud-text';

export type HudCommand = 'prev' | 'next' | 'openRoute' | 'close';

@Component({
  selector: 'app-hud-bar',
  imports: [TPipe, IconComponent, GuideTextComponent, RewardLineComponent, HudBonusComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './hud-bar.component.html',
  styleUrl: './hud-bar.component.scss',
})
export class HudBarComponent {
  readonly snap = input.required<HudSnapshot>();
  readonly cmd = output<HudCommand>();

  // Consecutive rewards from the same NPC share one line (saves a row in the short bar).
  protected readonly rewardLines = computed(() =>
    this.snap()
      .rewards.slice(0, 2)
      .reduce<HudSnapshot['rewards']>((acc, r) => {
        const last = acc[acc.length - 1];
        return last && r.from && last.from === r.from ? [...acc.slice(0, -1), { ...last, items: [...last.items, ...r.items] }] : [...acc, r];
      }, []),
  );

  protected readonly titleParts = hudTitleParts;
  protected readonly kindIcon = hudKindIcon;
}
