// Usage: npm run icons (already downloaded icons are not requested again)
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const outDir = path.join(root, 'renderer', 'public', 'icons', 'ninja');
const UA = 'Mozilla/5.0 (compatible; guia-do-exilado-import; +https://github.com/zahduk/guia-do-exilado)';
const KINDS = ['Currency', 'Fragments', 'Runes', 'SoulCores', 'Essences', 'Idols', 'UncutGems', 'LineageSupportGems', 'Abyss', 'Ritual', 'Expedition', 'Delirium', 'Breach', 'Verisium'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = async (url) => {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res;
};

fs.mkdirSync(outDir, { recursive: true });
const state = await (await get('https://poe.ninja/poe2/api/data/index-state')).json();
// No silent fallback: icons and names would come from the wrong league.
const league = process.argv.includes('--standard') ? 'Standard' : (state.economyLeagues ?? []).find((l) => !l.hardcore && l.name !== 'Standard')?.name;
if (!league) throw new Error('poe.ninja did not list the current league (index-state changed?). icons.json was not touched; use --standard to force Standard.');
console.log('liga:', league);

const iconsFile = path.join(root, 'renderer', 'public', 'data', 'icons.json');
// A category that fails this time keeps the previous run's entries.
let previous = {};
try {
  previous = JSON.parse(fs.readFileSync(iconsFile, 'utf8')).names ?? {};
} catch {
  /* first run */
}
const names = {};
const jobs = [];
const failedKinds = [];
for (const kind of KINDS) {
  try {
    const j = await (await get(`https://poe.ninja/poe2/api/economy/exchange/current/overview?league=${encodeURIComponent(league)}&type=${kind}`)).json();
    for (const it of j.items ?? []) {
      if (!it.image) continue;
      const file = `${kind.toLowerCase()}-${it.id}.png`.replace(/[^a-z0-9._-]/g, '_');
      names[it.name.toLowerCase()] = 'icons/ninja/' + file;
      jobs.push({ url: 'https://web.poecdn.com' + it.image, file });
    }
    console.log(kind, (j.items ?? []).length);
  } catch (e) {
    console.log('ERRO', kind, e.message);
    failedKinds.push(kind);
  }
  await sleep(400);
}

if (failedKinds.length === KINDS.length) throw new Error('poe.ninja: no category answered. icons.json was not touched.');

let done = 0;
let fresh = 0;
const queue = [...jobs];
await Promise.all(
  Array.from({ length: 6 }, async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      const dest = path.join(outDir, job.file);
      if (!fs.existsSync(dest) || fs.statSync(dest).size < 100) {
        try {
          fs.writeFileSync(dest, Buffer.from(await (await get(job.url)).arrayBuffer()));
          fresh++;
        } catch (e) {
          console.log('ERRO', job.file, e.message);
          for (const [n, f] of Object.entries(names)) if (f.endsWith(job.file)) delete names[n];
        }
      }
      done++;
    }
  }),
);

const miscDir = path.join(root, 'renderer', 'public', 'icons', 'misc');
fs.mkdirSync(miscDir, { recursive: true });
const ALLOY = { 'expansive alloy': 'StandardVerisium', 'cyclonic alloy': 'ImbuedVerisium', 'sovereign alloy': 'Alloy1' };
for (const [n, f] of Object.entries(ALLOY)) {
  const dest = path.join(miscDir, f + '.webp');
  if (!fs.existsSync(dest)) fs.writeFileSync(dest, Buffer.from(await (await get(`https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/${f}.webp`)).arrayBuffer()));
  names[n] = `icons/misc/${f}.webp`;
}

const merged = { ...previous, ...names };
fs.writeFileSync(iconsFile, JSON.stringify({ league, generated: new Date().toISOString().slice(0, 10), names: merged }));
if (failedKinds.length) {
  console.log('ATENÇÃO: categorias com erro (ficaram os ícones da execução anterior):', failedKinds.join(', '));
  process.exitCode = 1;
}
const total = fs.readdirSync(outDir).reduce((s, f) => s + fs.statSync(path.join(outDir, f)).size, 0);
console.log(`${Object.keys(merged).length} nomes, ${done} arquivos (${fresh} novos), ${(total / 1048576).toFixed(1)} MB em renderer/public/icons/ninja`);
