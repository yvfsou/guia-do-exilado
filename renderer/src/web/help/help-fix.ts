// "Something is not working" on the Help page: yes/no questions that end in a fix. Texts are i18n keys (help.fix.*).

export interface FixGo {
  label: string;
  route?: string;
  // Opens another flow, the start page (hotkeys) or the contact tab.
  flow?: string;
  tab?: 'inicio' | 'contato';
}

export interface FixNode {
  // A question with answer buttons, or an answer (a) with an optional button.
  q?: string;
  opts?: { label: string; next: string }[];
  a?: string;
  go?: FixGo;
  // Lists the hotkeys; the answer comes from the player's own config.
  pickKey?: true;
}

export interface FixFlow {
  id: string;
  icon: string;
  title: string;
  start: string;
}

const YES = 'help.fix.yes';
const NO = 'help.fix.no';
const CONTACT: FixGo = { label: 'help.fix.goContact', tab: 'contato' };

export const FIX_FLOWS: FixFlow[] = [
  { id: 'keys', icon: 'keyboard', title: 'help.fix.keys', start: 'keys1' },
  { id: 'price', icon: 'diamond', title: 'help.fix.price', start: 'price1' },
  { id: 'campaign', icon: 'map', title: 'help.fix.campaign', start: 'camp1' },
  { id: 'overlay', icon: 'window', title: 'help.fix.overlay', start: 'over1' },
];

export const FIX_NODES: Record<string, FixNode> = {
  keys1: { q: 'help.fix.keys1', opts: [{ label: YES, next: 'keys2' }, { label: NO, next: 'keys1No' }] },
  keys1No: { a: 'help.fix.keys1No' },
  keys2: { q: 'help.fix.keys2', opts: [{ label: YES, next: 'keys2Yes' }, { label: NO, next: 'keys3' }, { label: 'help.fix.dunno', next: 'keys3' }] },
  keys2Yes: { a: 'help.fix.keys2Yes' },
  keys3: { q: 'help.fix.keys3', pickKey: true },

  price1: { q: 'help.fix.price1', opts: [{ label: YES, next: 'price2' }, { label: NO, next: 'price1No' }] },
  price1No: { a: 'help.fix.price1No' },
  price2: { q: 'help.fix.price2', opts: [{ label: YES, next: 'price3' }, { label: NO, next: 'price2No' }] },
  price2No: { a: 'help.fix.price2No', go: { label: 'help.fix.goKeys', flow: 'keys' } },
  price3: { q: 'help.fix.price3', opts: [{ label: YES, next: 'price3Yes' }, { label: NO, next: 'price3No' }] },
  price3Yes: { a: 'help.fix.price3Yes', go: { label: 'help.fix.goSettings', route: '/configuracoes?s=price' } },
  price3No: { a: 'help.fix.price3No', go: CONTACT },

  camp1: { q: 'help.fix.camp1', opts: [{ label: YES, next: 'camp2' }, { label: NO, next: 'camp1No' }] },
  camp1No: { a: 'help.fix.camp1No', go: { label: 'help.fix.goSettings', route: '/configuracoes?s=game' } },
  camp2: { q: 'help.fix.camp2', opts: [{ label: YES, next: 'camp2Yes' }, { label: NO, next: 'camp2No' }] },
  camp2Yes: { a: 'help.fix.camp2Yes', go: { label: 'help.fix.goCampaign', route: '/campanha' } },
  camp2No: { a: 'help.fix.camp2No' },

  over1: { q: 'help.fix.over1', opts: [{ label: YES, next: 'over1Yes' }, { label: NO, next: 'over2' }, { label: 'help.fix.dunno', next: 'over1Yes' }] },
  over1Yes: { a: 'help.fix.over1Yes' },
  over2: { q: 'help.fix.over2', opts: [{ label: YES, next: 'over2Yes' }, { label: NO, next: 'over2No' }] },
  over2Yes: { a: 'help.fix.over2Yes', go: { label: 'help.fix.goSettings', route: '/configuracoes?s=interface' } },
  over2No: { a: 'help.fix.over2No', go: CONTACT },
};
