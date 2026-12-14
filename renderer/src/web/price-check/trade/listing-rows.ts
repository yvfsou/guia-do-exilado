import { cleanMarkup, toTip } from './price-tip';
import type { FetchedItem, ListingRow } from './price.models';

export interface ListingContext {
  accountName: string;
  league: string;
  lang: string;
  currency(id: string): { text: string; image: string } | undefined;
  toDiv(id: string, amount: number): number | null;
}

export function timeAgo(iso: string, lang: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  // A listing without a valid date must not throw and hide every other result.
  if (!Number.isFinite(ms)) return '';
  const rtf = new Intl.RelativeTimeFormat(lang === 'en' ? 'en' : 'pt-BR', { numeric: 'auto', style: 'short' });
  const min = Math.round(ms / 60000);
  if (min < 60) return rtf.format(-Math.max(min, 0), 'minute');
  if (min < 60 * 24) return rtf.format(-Math.round(min / 60), 'hour');
  const days = Math.round(min / 1440);
  if (days < 30) return rtf.format(-days, 'day');
  return rtf.format(-Math.floor(days / 30), 'month');
}

// Same as EE2: an invalid date shows nothing instead of "Invalid Date".
export function fullDate(iso: string, lang: string): string {
  const d = new Date(iso);
  return Number.isFinite(d.getTime()) ? d.toLocaleString(lang === 'en' ? 'en-US' : 'pt-BR') : '';
}

export function sellerStatus(a: { online?: { status?: string } | null }): 'online' | 'afk' | 'offline' {
  return a.online ? (a.online.status === 'afk' ? 'afk' : 'online') : 'offline';
}

// Used when the site does not send its own (same text the site uses).
function buildWhisper(r: FetchedItem, price: { amount: number; currency: string } | undefined, currencyText: string | undefined, league: string): string {
  const ign = r.listing.account.lastCharacterName;
  const name = r.item.name || r.item.typeLine || r.item.baseType;
  if (!ign || !name) return '';
  const cost = price ? ` listed for ${price.amount} ${currencyText ?? price.currency}` : '';
  return `@${ign} Hi, I would like to buy your ${name}${cost} in ${league}`;
}

export function toListingRows(items: FetchedItem[], ctx: ListingContext): ListingRow[] {
  const mine = ctx.accountName.trim().toLowerCase();
  return items.map((r) => {
    const price = r.listing.price;
    const cur = price ? ctx.currency(price.currency) : undefined;
    // PoE2 names some properties with markup ("[Quality]"), so compare the clean name.
    const prop = (name: string) => r.item.properties?.find((p) => cleanMarkup(p.name) === name)?.values?.[0]?.[0];
    const num = (v: string | undefined) => (v ? Number(/-?\d+/.exec(v)?.[0]) || null : null);
    return {
      id: r.id,
      amount: price?.amount ?? 0,
      currency: price?.currency ?? '',
      currencyText: cur?.text ?? price?.currency ?? '—',
      image: cur?.image ?? '',
      div: price ? ctx.toDiv(price.currency, price.amount) : null,
      ago: timeAgo(r.listing.indexed, ctx.lang),
      agoFull: fullDate(r.listing.indexed, ctx.lang),
      status: sellerStatus(r.listing.account),
      instant: r.listing.fee != null,
      account: r.listing.account.name,
      ign: r.listing.account.lastCharacterName ?? '',
      ilvl: r.item.ilvl ?? null,
      level: num(prop('Level')),
      quality: num(prop('Quality')),
      corrupted: !!r.item.corrupted,
      count: 1,
      dps: typeof r.item.extended?.dps === 'number' ? r.item.extended.dps : null,
      tip: toTip(r.item),
      mine: !!mine && r.listing.account.name.toLowerCase() === mine,
      gone: !!r.gone,
      demand: !!r.listing.in_demand,
      whisper: typeof r.listing.whisper === 'string' && r.listing.whisper ? r.listing.whisper : buildWhisper(r, price, cur?.text, ctx.league),
      hideoutToken: typeof r.listing.hideout_token === 'string' ? r.listing.hideout_token : '',
    };
  });
}

export function groupListings(rows: ListingRow[]): ListingRow[] {
  const out: ListingRow[] = [];
  for (const r of rows) {
    const same = out.find((o) => o.account === r.account && o.currency === r.currency && o.amount === r.amount);
    if (same) same.count++;
    else out.push({ ...r });
  }
  return out;
}

// Below this many divine the price shows in the chosen low-price currency.
export const DIV_FROM = 0.8;

// Like EE2's autoCurrency: the value in the low-price currency (or in divine when worth more); null when it would repeat the listing currency.
export function normalizedPrice(row: Pick<ListingRow, 'currency' | 'div'>, core: string, perDiv: number | undefined): { n: number; id: string } | null {
  if (row.div == null || !row.currency || row.currency === 'divine') return null;
  const target = row.div >= DIV_FROM || !perDiv ? { n: row.div, id: 'divine' } : { n: row.div * perDiv, id: core };
  return target.id === row.currency ? null : target;
}
