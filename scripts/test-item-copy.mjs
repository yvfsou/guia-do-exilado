// Usage: npm run test:copy
// Item copy keys against a fake Windows keyboard: what the game receives for each player press.
import assert from 'node:assert/strict';
if (process.platform === 'linux') {
  console.log('Linux usa x11.cjs: rode npm run test:copy-x11');
  process.exit(0);
}
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const kb = { down: new Set(), sent: [] };
const fakeKoffi = {
  load: () => ({
    func(sig) {
      const name = /\s(\w+)\(/.exec(sig)[1];
      if (name === 'GetAsyncKeyState') return (vk) => (kb.down.has(vk) ? -32768 : 0);
      if (name === 'keybd_event')
        return (vk, _scan, flags) => {
          const up = (flags & 2) !== 0;
          kb.sent.push(`${up ? '-' : '+'}${vk}`);
          if (up) kb.down.delete(vk);
          else kb.down.add(vk);
        };
      return () => 0;
    },
  }),
  struct: () => ({}),
  address: () => 0n,
};
const koffiPath = require.resolve('koffi');
require.cache[koffiPath] = { id: koffiPath, filename: koffiPath, loaded: true, exports: fakeKoffi };
const win32 = require('../main/src/app/win32.cjs');

const CTRL = 0x11;
const ALT = 0x12;
const SHIFT = 0x10;
const C = 0x43;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const copies = () => kb.sent.filter((e) => e === `+${C}`).length;

let passed = 0;
async function test(name, fn) {
  await sleep(300); // lets the previous copy's busy flag clear
  kb.down.clear();
  kb.sent.length = 0;
  await fn();
  passed++;
  console.log('ok -', name);
}

await test('compare: no copy while the letter is held, one clean Ctrl+Alt+C after release', async () => {
  for (const k of [CTRL, SHIFT, C]) kb.down.add(k);
  let sent = 0;
  win32.copyItemAfterRelease('Ctrl+Shift+C', () => sent++, () => true);
  await sleep(60);
  assert.equal(copies(), 0);
  kb.down.delete(C);
  await sleep(60);
  assert.equal(copies(), 1);
  assert.equal(sent, 1);
  assert.ok(kb.sent.indexOf(`-${SHIFT}`) < kb.sent.indexOf(`+${C}`), 'Shift lifted before the copy');
  await sleep(200);
  assert.ok(!kb.down.has(ALT), 'Alt not left down');
});

await test('compare: game lost focus before the release, nothing is sent', async () => {
  for (const k of [CTRL, SHIFT, C]) kb.down.add(k);
  let focused = true;
  let sent = 0;
  win32.copyItemAfterRelease('Ctrl+Shift+C', () => sent++, () => focused);
  await sleep(30);
  focused = false;
  kb.down.delete(C);
  await sleep(60);
  assert.equal(kb.sent.length, 0);
  assert.equal(sent, 0);
});

await test('compare: cancelled wait sends nothing on release', async () => {
  kb.down.add(C);
  win32.copyItemAfterRelease('Ctrl+Shift+C', () => {}, () => true);
  await sleep(30);
  win32.cancelCopyAfterRelease();
  kb.down.delete(C);
  await sleep(60);
  assert.equal(copies(), 0);
});

await test("price expiring does not cancel compare's wait", async () => {
  kb.down.add(C);
  const id = win32.copyItemAfterRelease('Ctrl+Shift+C', () => {}, () => true);
  win32.cancelCopyAfterRelease(id + 1);
  win32.cancelCopyAfterRelease(-1);
  kb.down.delete(C);
  await sleep(60);
  assert.equal(copies(), 1);
});

await test('compare right after another copy: still copies once the first one finishes', async () => {
  win32.sendAdvancedCopy();
  let sent = 0;
  win32.copyItemAfterRelease('Ctrl+Shift+C', () => sent++, () => true);
  await sleep(450);
  assert.equal(copies(), 2);
  assert.equal(sent, 1);
});

await test('price with Ctrl+Alt held: only C is tapped', async () => {
  kb.down.add(CTRL);
  kb.down.add(ALT);
  win32.copyItemForPrice('Ctrl+Alt+D');
  assert.deepEqual(kb.sent, ['-68', `+${C}`, `-${C}`]);
  await sleep(80);
  assert.ok(kb.down.has(CTRL) && kb.down.has(ALT), 'player keys untouched');
});

await test('price Ctrl+Alt+D held through the copy: nothing extra, log says held and none let go early', async () => {
  kb.down.add(CTRL);
  kb.down.add(ALT);
  let rep = null;
  win32.copyItemForPrice('Ctrl+Alt+D', (r) => (rep = r));
  await sleep(90);
  assert.deepEqual(kb.sent, ['-68', `+${C}`, `-${C}`]);
  assert.deepEqual(rep, { held: ['ctrl', 'alt'], early: [] });
});

await test('price Ctrl+Alt+D with Alt let go right away: Alt pressed again until the 50 ms end, then let go', async () => {
  kb.down.add(CTRL);
  kb.down.add(ALT);
  let rep = null;
  win32.copyItemForPrice('Ctrl+Alt+D', (r) => (rep = r));
  kb.down.delete(ALT);
  await sleep(20);
  assert.ok(kb.down.has(ALT), 'Alt held again for the game');
  await sleep(70);
  assert.ok(!kb.down.has(ALT), 'Alt let go at the end');
  assert.ok(kb.down.has(CTRL), 'Ctrl still held by the player is untouched');
  assert.equal(copies(), 1);
  assert.deepEqual(rep, { held: ['ctrl', 'alt'], early: ['alt'] });
});

await test('price with only Ctrl held: Alt pressed for the copy and let go', async () => {
  kb.down.add(CTRL);
  win32.copyItemForPrice('Ctrl+D');
  assert.ok(kb.down.has(ALT));
  await sleep(80);
  assert.ok(!kb.down.has(ALT));
  assert.equal(copies(), 1);
});

await test('price with a held Shift: Shift is lifted and never pressed back', async () => {
  for (const k of [CTRL, SHIFT]) kb.down.add(k);
  win32.copyItemForPrice('Ctrl+Shift+D');
  await sleep(80);
  assert.ok(kb.sent.indexOf(`-${SHIFT}`) < kb.sent.indexOf(`+${C}`), 'Shift lifted before the copy');
  assert.ok(!kb.sent.includes(`+${SHIFT}`));
  assert.equal(copies(), 1);
});

console.log(`\n${passed} testes ok`);
