import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { IconComponent } from '../ui/icon.component';
import { TPipe } from '../i18n/i18n';

// The keys are changed on the Help start page; this section only points there.
@Component({
  selector: 'app-settings-hotkeys',
  imports: [TPipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
  templateUrl: './settings-hotkeys.component.html',
  styleUrl: './settings-sections.scss',
})
export class SettingsHotkeysComponent {
  private router = inject(Router);

  protected open(): void {
    void this.router.navigateByUrl('/ajuda?tab=inicio');
  }
}
