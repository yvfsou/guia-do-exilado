import type { PricePlan, StatFilter } from '../interfaces';
import { PDPS_CLASSES } from '../item-classes';
import { avgRange, lineText, num, propRange, withRange } from '../util';
import type { ParsedItem } from '../../../../parser/item-parser';

export function propertyFilters(item: ParsedItem, range: number): StatFilter[] {
  const out: StatFilter[] = [];
  const prop = (re: RegExp) => item.properties.find((p) => re.test(p.label))?.value;
  const mk = (propKey: string, text: string, v: number, enabled: boolean): StatFilter => {
    const r = withRange(v, range);
    return { key: 'prop:' + propKey, kind: 'prop', tradeId: '', propKey, tag: 'property', text, value: v, orig: v, enabled, min: r.min, max: r.max };
  };
  const ar = num(prop(/^Armour$/));
  const ev = num(prop(/^Evasion( Rating)?$/));
  const es = num(prop(/^Energy Shield$/));
  const defences = [ar, ev, es].filter((x): x is number => !!x && x > 0);
  if (defences.length) {
    // Like EE2: every defence of the piece starts on, hybrid bases included.
    if (ar) out.push(mk('ar', `Armour: ${ar}`, ar, true));
    if (ev) out.push(mk('ev', `Evasion: ${ev}`, ev, true));
    if (es) out.push(mk('es', `Energy Shield: ${es}`, es, true));
  }
  const aps = num(prop(/^Attacks per Second$/));
  if (aps) {
    const phys = avgRange(prop(/^Physical Damage$/) ?? '');
    const ele = avgRange(prop(/^Elemental Damage$/) ?? '') || ['Fire', 'Cold', 'Lightning'].reduce((a, e) => a + avgRange(prop(new RegExp(`^${e} Damage$`)) ?? ''), 0);
    const pdps = phys * aps;
    const edps = ele * aps;
    const dps = pdps + edps;
    if (dps > 0) {
      // With elemental damage the total DPS comes checked; physical only on weapons where it matters.
      if (edps > 0) out.push(mk('dps', `Total DPS: ${dps.toFixed(1)}`, dps, true));
      if (edps > 0) out.push(mk('edps', `Elemental DPS: ${edps.toFixed(1)}`, edps, edps / dps >= 0.15));
      if (pdps > 0) out.push(mk('pdps', `Physical DPS: ${pdps.toFixed(1)}`, pdps, PDPS_CLASSES.has(item.itemClass) && pdps / dps >= 0.67));
    }
  }
  const spirit = num(prop(/^Spirit$/));
  if (spirit && spirit > 0) out.push(mk('spirit', `Spirit: ${spirit}`, spirit, true));
  // Block, runic ward, attacks per second, critical and reload come unchecked.
  const dec = (propKey: string, text: string, v: number): StatFilter => {
    const r = propRange(propKey, v, range);
    return { key: 'prop:' + propKey, kind: 'prop', tradeId: '', propKey, tag: 'property', text, value: v, orig: v, enabled: false, min: r.min, max: r.max };
  };
  const block = num(prop(/^Block chance$/));
  if (block && block > 0) out.push(mk('block', `Block: ${block}%`, block, false));
  const ward = num(prop(/^Runic Ward$/));
  if (ward && ward > 0) out.push(mk('ward', `Runic Ward: ${ward}`, ward, false));
  if (aps) out.push(dec('aps', `Attacks per Second: ${aps}`, aps));
  const crit = num(prop(/^Critical Hit Chance$/));
  if (crit && crit > 0) out.push(dec('crit', `Critical Hit Chance: ${crit}%`, crit));
  const reload = num(prop(/^Reload Time$/));
  if (reload && reload > 0) out.push(dec('reload_time', `Reload Time: ${reload}`, reload));
  return out;
}

function increasedFor(item: ParsedItem, kind: 'ar' | 'ev' | 'es' | 'pdps'): number {
  const names: Record<string, string[]> = {
    ar: ['armour', 'armour and evasion', 'armour and energy shield'],
    ev: ['evasion rating', 'evasion', 'armour and evasion', 'evasion and energy shield'],
    es: ['energy shield', 'armour and energy shield', 'evasion and energy shield'],
    pdps: ['physical damage'],
  };
  let sum = 0;
  for (const m of item.mods) {
    for (const parts of m.lines) {
      const mm = /^(\d+)% increased (.+)$/i.exec(lineText(parts).replace(/^\+/, '').trim());
      if (mm && names[kind].includes(mm[2].toLowerCase().trim())) sum += Number(mm[1]);
    }
  }
  return sum;
}

// base = total / (1 + (quality + % increased)); new = base * (1 + (new + % increased)).
export function applyQuality(plan: PricePlan, item: ParsedItem, quality: number | null, range: number): PricePlan {
  const oldQ = item.quality ?? 0;
  const newQ = quality ?? oldQ;
  const stats = plan.stats.map((s) => {
    if (s.kind !== 'prop' || !s.propKey || s.orig === undefined || !['ar', 'ev', 'es', 'pdps'].includes(s.propKey)) return s;
    const inc = increasedFor(item, s.propKey as 'ar' | 'ev' | 'es' | 'pdps');
    const v = s.orig * ((100 + newQ + inc) / (100 + oldQ + inc));
    const r = withRange(v, range);
    const label = s.text.split(':')[0];
    const shown = s.propKey === 'pdps' ? v.toFixed(1) : String(Math.round(v));
    return { ...s, value: v, text: `${label}: ${shown}`, min: r.min, max: r.max };
  });
  const pd = stats.find((s) => s.propKey === 'pdps');
  const ed = stats.find((s) => s.propKey === 'edps');
  const out = stats.map((s) => {
    if (s.propKey !== 'dps' || s.orig === undefined) return s;
    const v = (pd?.value ?? 0) + (ed?.value ?? 0);
    const r = withRange(v, range);
    return { ...s, value: v, text: `Total DPS: ${v.toFixed(1)}`, min: r.min, max: r.max };
  });
  return { ...plan, stats: out, simQuality: quality === null || newQ === oldQ ? null : newQ };
}
