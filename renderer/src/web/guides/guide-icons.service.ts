import { Injectable, inject, signal } from '@angular/core';
import { bridge } from '../background/bridge';
import { IconsService } from '../background/icons.service';

const CDN = 'https://web.poecdn.com';
// poe.ninja now sends full image links; older answers sent a path on the GGG CDN.
const imageUrl = (image: string): string => (!image ? '' : /^https?:\/\//.test(image) ? image : CDN + image);

@Injectable({ providedIn: 'root' })
export class GuideIconsService {
  private readonly map = signal<Record<string, string>>({});
  private started = false;
  private readonly local = inject(IconsService);

  icon(name: string): string {
    return this.local.get(name) || (this.map()[name.toLowerCase()] ?? '');
  }

  load(): void {
    if (this.started) return;
    this.started = true;
    void this.local.load();
    void this.fetch();
  }

  private async fetch(): Promise<void> {
    try {
      const l = await bridge.price.leagues();
      if (!l.ok) return;
      const league = l.data.suggested;
      const kinds = ['Currency', 'Essences', 'Runes'];
      const out: Record<string, string> = {};
      await Promise.all(
        kinds.map(async (k) => {
          const r = await bridge.price.ninja(league, k);
          if (!r.ok || !r.data) return;
          for (const line of Object.values(r.data.lines)) if (line.image) out[line.name.toLowerCase()] = imageUrl(line.image);
        }),
      );
      this.map.set(out);
    } catch {
      /* no icons */
    }
  }
}
