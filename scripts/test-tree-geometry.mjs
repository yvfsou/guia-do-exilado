// Usage: npm run test:tree
import fs from 'node:fs';
import path from 'node:path';
import { createRequire, registerHooks } from 'node:module';

// The app imports TypeScript files without extension.
registerHooks({
  resolve: (spec, ctx, next) => (spec.startsWith('./') && !path.extname(spec) && ctx.parentURL?.endsWith('.ts') ? next(spec + '.ts', ctx) : next(spec, ctx)),
});
const geo = await import('../renderer/src/web/passive-tree/tree-geometry.ts');
const diffMod = await import('../renderer/src/web/passive-tree/tree-diff.ts');
const sceneMod = await import('../renderer/src/web/passive-tree/tree-scene.ts');

const root = path.resolve(import.meta.dirname, '..');
const require = createRequire(import.meta.url);
const buildData = require(path.join(root, 'main/src/pob/pob-build-data.cjs'));
const pob2 = require(path.join(root, 'main/src/pob/pob2-data.cjs'));

let errors = 0;
let checked = 0;
const ok = (cond, msg) => {
  checked++;
  if (!cond && ++errors <= 30) console.log('ERRO: ' + msg);
};
const same = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), `${msg}: ${JSON.stringify(a)} != ${JSON.stringify(b)}`);
const near = (a, b, msg, eps = 1e-6) => ok(Math.abs(a - b) <= eps, `${msg}: ${a} != ${b}`);

{
  const { PAN_IDLE, PAN_DEAD_ZONE, panStep } = require(path.join(root, 'main/src/windowing/tree-pan.cjs'));
  const run = (inputs) => {
    let st = PAN_IDLE;
    const out = [];
    for (const i of inputs) {
      const r = panStep(st, { active: true, canStart: true, ...i });
      st = r.state;
      out.push([r.dx, r.dy, r.end]);
    }
    return out;
  };
  same(run([{ down: true, x: 100, y: 100 }, { down: true, x: 110, y: 95 }, { down: true, x: 130, y: 95 }, { down: false, x: 130, y: 95 }]), [[0, 0, false], [10, -5, false], [20, 0, false], [0, 0, true]], 'arrastar no jogo move o desenho junto');
  same(run([{ down: true, x: 5, y: 5, canStart: false }, { down: true, x: 50, y: 50 }, { down: false, x: 50, y: 50 }]), [[0, 0, false], [0, 0, false], [0, 0, false]], 'clique que começou na barra não move');
  same(run([{ down: true, x: 5, y: 5, active: false }, { down: true, x: 50, y: 50 }]), [[0, 0, false], [0, 0, false]], 'cadeado aberto ou jogo sem foco: não move');
  same(run([{ down: true, x: 0, y: 0 }, { down: false, x: 0, y: 0 }]), [[0, 0, false], [0, 0, false]], 'clique parado não salva');
  same(run([{ down: true, x: 0, y: 0 }, { down: true, x: 4, y: 0 }, { down: true, x: 9, y: 0, active: false }, { down: true, x: 30, y: 0 }]), [[0, 0, false], [4, 0, false], [0, 0, true], [0, 0, false]], 'jogo perdeu o foco no meio: para e salva');
  same(run([{ down: false, x: 0, y: 0 }, { down: true, x: 3, y: 3 }, { down: true, x: 5, y: 8 }]), [[0, 0, false], [0, 0, false], [2, 5, false]], 'novo clique começa do ponto do clique');
  // Dead zone: a click that wobbles a pixel or two does not nudge the drawing.
  same(run([{ down: true, x: 50, y: 50 }, { down: true, x: 52, y: 51 }, { down: true, x: 49, y: 52 }, { down: false, x: 49, y: 52 }]), [[0, 0, false], [0, 0, false], [0, 0, false], [0, 0, false]], 'clique com tremida pequena não move nem salva');
  same(run([{ down: true, x: 50, y: 50 }, { down: true, x: 52, y: 50 }, { down: true, x: 56, y: 53 }, { down: true, x: 57, y: 53 }, { down: true, x: 57, y: 54 }, { down: false, x: 57, y: 54 }]), [[0, 0, false], [0, 0, false], [6, 3, false], [1, 0, false], [0, 1, false], [0, 0, true]], 'saiu da zona morta: move tudo desde o clique, depois cada pixel');
  same(PAN_DEAD_ZONE, 4, 'zona morta de 4 px');
  same(run([{ down: false, x: 0, y: 0 }, { down: false, x: 40, y: 40 }]), [[0, 0, false], [0, 0, false]], 'botão direito sozinho não move');
}

// spec 1 = 100,200,300; spec 2 = 100..500
const xml = fs.readFileSync(path.join(root, 'scripts/fixtures/pob2-build-sintetica.xml'), 'utf8');
const specs = buildData.parseTreeSpecs(xml);
same(specs.length, 2, 'duas árvores na build');
same(diffMod.diffSpecs(specs[1].nodes, specs[0].nodes), { added: [400, 500], kept: [100, 200, 300], removed: [] }, 'árvore 2 contra a 1');
same(diffMod.diffSpecs(specs[0].nodes, null), { added: [100, 200, 300], kept: [], removed: [] }, 'primeira árvore: tudo novo');
same(diffMod.diffSpecs(specs[0].nodes, specs[1].nodes), { added: [], kept: [100, 200, 300], removed: [400, 500] }, 'árvore 1 contra a 2');
same(diffMod.diffSpecs([1, 2, 2, 3], [3, 4]), { added: [1, 2], kept: [3], removed: [4] }, 'repetidos contam uma vez');
same(diffMod.startIndex(specs), 1, 'começa na árvore ativa');
same(diffMod.startIndex([{ title: '', active: false, nodes: [] }, { title: '', active: false, nodes: [] }]), 1, 'sem ativa: a última');
same([diffMod.stepIndex(0, -1, 2), diffMod.stepIndex(0, 1, 2), diffMod.stepIndex(1, 1, 2), diffMod.stepIndex(0, 1, 0)], [0, 1, 1, 0], 'Q/E param nas pontas');
same(['kept,kept', 'kept,added', 'added,added', 'kept,removed', 'removed,added'].map((p) => diffMod.edgeState(...p.split(','))), ['kept', 'added', 'added', 'removed', 'removed'], 'cor das linhas');
const cls = [{ id: 2, startNode: 50459, ascendancies: [{ id: 'Deadeye', name: 'Deadeye' }, { id: 'Pathfinder', name: 'Pathfinder' }] }];
same([diffMod.ascendancyOf(cls, 2, 2), diffMod.ascendancyOf(cls, 2, 0), diffMod.ascendancyOf(cls, 3, 1)], ['Pathfinder', null, null], 'ascensão da árvore');

// One group at (1000, 2000), orbit radii 0/100, 4 slots (0° up, 90° right...).
const toy = {
  constants: { orbitRadii: [0, 100, 200], skillsPerOrbit: [1, 4, 16] },
  groups: { 1: { x: 1000, y: 2000 }, 2: { x: 5000, y: 2000 } },
  nodes: {
    1: { id: 1, group: 1, orbit: 0, orbitIndex: 0, connections: [{ id: 2, orbit: 0 }], classesStart: ['Ranger'] },
    2: { id: 2, group: 1, orbit: 1, orbitIndex: 0, connections: [{ id: 3, orbit: 0 }] },
    3: { id: 3, group: 1, orbit: 1, orbitIndex: 1, connections: [{ id: 4, orbit: 0 }], notable: true },
    4: { id: 4, group: 2, orbit: 2, orbitIndex: 2, connections: [{ id: 5, orbit: 2 }] },
    5: { id: 5, group: 2, orbit: 2, orbitIndex: 8, connections: [] },
    6: { id: 6, group: 2, orbit: 0, orbitIndex: 0, connections: [], ascendancy: 'Pathfinder', ascendancyStart: true },
  },
};
const pos = (id) => geo.nodePosition(toy, toy.nodes[id]);
same(pos(1), { x: 1000, y: 2000 }, 'nó no centro do grupo');
near(pos(2).x, 1000, 'slot 0 em cima (x)');
near(pos(2).y, 1900, 'slot 0 em cima (y)');
near(pos(3).x, 1100, 'slot 1 à direita (x)');
near(pos(3).y, 2000, 'slot 1 à direita (y)');
near(pos(4).x, 5000 + 200 * Math.sin(Math.PI / 4), 'órbita de 16: 45° (x)');
near(pos(5).y, 2200, 'órbita de 16: 180° embaixo');
same(geo.nodePosition(toy, { id: 9, group: null, orbit: 0, orbitIndex: 0, connections: [] }), null, 'nó sem grupo');
const arc = geo.connector(toy, toy.nodes[2], toy.nodes[3], 0);
same(arc.kind, 'arc', 'mesmo grupo e órbita: arco');
near(arc.r, 100, 'arco no raio da órbita');
near(arc.end - arc.start, Math.PI / 2, 'arco curto, sentido horário');
same(arc.ccw, false, 'arco horário');
const back = geo.connector(toy, toy.nodes[3], toy.nodes[2], 0);
same(back.ccw, true, 'arco ao contrário: anti-horário');
same(geo.connector(toy, toy.nodes[3], toy.nodes[4], 0).kind, 'line', 'grupos diferentes: linha');
const oc = geo.connector(toy, toy.nodes[4], toy.nodes[5], 2);
same(oc.kind, 'arc', 'ligação com órbita: arco');
for (const [p, label] of [[pos(4), 'início'], [pos(5), 'fim']]) near(Math.hypot(p.x - oc.cx, p.y - oc.cy), 200, `arco da ligação passa no ${label}`);
near(oc.cx + 200 * Math.cos(oc.start), pos(4).x, 'arco começa no primeiro nó');
near(oc.cy + 200 * Math.sin(oc.end), pos(5).y, 'arco termina no segundo nó');
ok(Math.abs(oc.end - oc.start) <= Math.PI + 1e-9, 'arco da ligação pelo lado curto');

const sc = sceneMod.buildScene(toy, diffMod.diffSpecs([2, 3, 4], [2, 5, 6]), null, 1);
same(sc.nodes.map((n) => `${n.id}:${n.state}:${n.kind}`).sort(), ['1:kept:start', '2:kept:normal', '3:added:notable', '4:added:normal', '5:removed:normal'], 'nós da cena');
same(sc.edges.map((e) => e.state), ['removed', 'kept', 'added', 'added'], 'linhas da cena (removidas primeiro, com a saída do início)');
const noStart = sceneMod.buildScene(toy, diffMod.diffSpecs([2, 3, 4], [2, 5, 6]), null, null);
same(noStart.edges.length, 3, 'sem início desenhado, nenhuma linha sai dele');
same(sc.origin, { x: 1000, y: 2000 }, 'origem no início da classe');
const asc = sceneMod.buildScene(toy, diffMod.diffSpecs([2, 6], [2]), 'Pathfinder', sceneMod.ascendancyStartOf(toy, 'Pathfinder'));
same(asc.nodes.map((n) => `${n.id}:${n.state}`), ['6:added'], 'vista da ascensão só com a ascensão');
same(sceneMod.buildScene(toy, diffMod.diffSpecs([2, 6], []), null, null).nodes.map((n) => n.id), [2], 'ascensão fora da árvore principal');
const sets = sceneMod.buildScene(toy, diffMod.diffSpecs([2, 3, 4], [2, 5, 6]), null, 1, { set1: [3], set2: [4, 5] });
same(sets.nodes.map((n) => `${n.id}:${n.set}`).sort(), ['1:0', '2:0', '3:1', '4:2', '5:0'], 'conjuntos de arma: 3 no 1, 4 no 2, removido sem conjunto');
same(sets.edges.map((e) => `${e.state}:${e.set}`).sort(), ['added:1', 'added:1', 'kept:0', 'removed:0'], 'linhas de um ponto do conjunto levam a cor dele');

const real = pob2.treeJson('', '0_5');
if (!real.ok) {
  console.log(`(sem Path of Building 2 com a árvore 0_5 neste computador: ${real.code}; parte da árvore real pulada)`);
} else {
  const t = real.data;
  const progDir = (() => {
    const cands = [process.env.APPDATA && path.join(process.env.APPDATA, 'Path of Building Community (PoE2)')].filter(Boolean);
    return cands.find((d) => fs.existsSync(path.join(d, 'TreeData', '0_5', 'tree.json')));
  })();
  if (!progDir) console.log('(árvore real lida, mas o tree.json bruto não foi achado em %APPDATA%; comparação pulada)');
  else {
    const raw = JSON.parse(fs.readFileSync(path.join(progDir, 'TreeData', '0_5', 'tree.json'), 'utf8'));
    const k = raw.constants;
    // PoB2: angle = orbitAnglesByOrbit[o+1][oidx+1]; x = gx + sin(a)·r; y = gy − cos(a)·r.
    const pobPos = (n) => {
      const g = raw.groups[n.group - 1];
      const a = k.orbitAnglesByOrbit[n.orbit ?? 0][n.orbitIndex ?? 0];
      const r = k.orbitRadii[n.orbit ?? 0];
      return { x: g.x + Math.sin(a) * r, y: g.y - Math.cos(a) * r };
    };
    let worst = 0;
    let count = 0;
    for (const n of Object.values(raw.nodes)) {
      if (n.group == null) continue;
      const mine = geo.nodePosition(t, t.nodes[n.skill]);
      const theirs = pobPos(n);
      if (!mine) {
        ok(false, `nó ${n.skill} sem posição`);
        continue;
      }
      worst = Math.max(worst, Math.abs(mine.x - theirs.x), Math.abs(mine.y - theirs.y));
      count++;
    }
    ok(count > 4000, `árvore real com ${count} nós`);
    ok(worst < 1e-6, `posição igual à do PoB2 em todos os nós (maior diferença ${worst})`);
    const sample = [50459, ...Object.values(raw.nodes).filter((n) => n.group != null && n.orbit > 0).filter((_, i) => i % 997 === 0).map((n) => n.skill)];
    for (const id of sample) {
      const a = geo.nodePosition(t, t.nodes[id]);
      const b = pobPos(raw.nodes[id]);
      near(a.x, b.x, `nó ${id} x`);
      near(a.y, b.y, `nó ${id} y`);
    }
    let arcs = 0;
    let lines = 0;
    for (const n of Object.values(t.nodes)) {
      for (const c of n.connections) {
        const to = t.nodes[c.id];
        if (!to) continue;
        const s = geo.connector(t, n, to, c.orbit);
        if (!s) continue;
        if (s.kind === 'line') {
          lines++;
          continue;
        }
        arcs++;
        const p1 = geo.nodePosition(t, n);
        const p2 = geo.nodePosition(t, to);
        const e1 = Math.hypot(s.cx + s.r * Math.cos(s.start) - p1.x, s.cy + s.r * Math.sin(s.start) - p1.y);
        const e2 = Math.hypot(s.cx + s.r * Math.cos(s.end) - p2.x, s.cy + s.r * Math.sin(s.end) - p2.y);
        ok(e1 < 1e-6 && e2 < 1e-6, `arco ${n.id}→${c.id} não termina nos nós (${e1}, ${e2})`);
        ok(Math.abs(s.end - s.start) <= Math.PI + 1e-9, `arco ${n.id}→${c.id} pelo lado longo`);
      }
    }
    ok(arcs > 500 && lines > 500, `ligações da árvore real: ${arcs} arcos, ${lines} linhas`);
    for (const c of t.classes) {
      ok(c.startNode != null, `classe ${c.name} com início`);
      for (const a of c.ascendancies) {
        const has = Object.values(t.nodes).some((n) => n.ascendancy === a.id);
        if (has) ok(sceneMod.ascendancyStartOf(t, a.id) != null, `ascensão ${a.id} com início`);
      }
    }
    const lichNode = Object.values(t.nodes).find((n) => n.ascendancy === 'Lich' && !n.ascendancyStart);
    same(sceneMod.ascendancyInNodes(t, [lichNode.id, 50459], 'Abyssal Lich'), 'Lich', 'ascensão pelos nós da árvore');
    same(sceneMod.ascendancyInNodes(t, [50459], 'Deadeye'), 'Deadeye', 'sem nó de ascensão: a da classe');
    same(diffMod.ascendancyOf(t.classes, 2, 2), 'Pathfinder', 'Ranger 2 = Pathfinder na árvore real');
    console.log(`árvore real 0_5: ${count} nós iguais ao PoB2, ${arcs} arcos, ${lines} linhas`);
  }
}

// Newest tree (1_0 on: only tree.lua): every node where PoB2 puts it, and the Shadow class present.
const newest = pob2.treeJson('', '');
const newestDir = process.env.APPDATA && path.join(process.env.APPDATA, 'Path of Building Community (PoE2)', 'TreeData', newest.data?.version || '');
const newestLua = newestDir && path.join(newestDir, 'tree.lua');
if (!newest.ok || newest.data.version === '0_5' || !fs.existsSync(newestLua)) {
  console.log('(sem árvore mais nova que a 0_5 neste computador; parte da 1.0 pulada)');
} else {
  const t = newest.data;
  const { parseLuaTable } = require(path.join(root, 'main/src/pob/lua-table.cjs'));
  const raw = parseLuaTable(fs.readFileSync(newestLua, 'utf8'));
  const k = raw.constants;
  let worst = 0;
  let count = 0;
  for (const n of Object.values(raw.nodes)) {
    if (n.group == null) continue;
    const g = raw.groups[n.group - 1];
    const ang = k.orbitAnglesByOrbit[n.orbit ?? 0][n.orbitIndex ?? 0];
    const r = k.orbitRadii[n.orbit ?? 0];
    const mine = geo.nodePosition(t, t.nodes[n.skill]);
    if (!mine) {
      ok(false, `${t.version}: nó ${n.skill} sem posição`);
      continue;
    }
    worst = Math.max(worst, Math.abs(mine.x - (g.x + Math.sin(ang) * r)), Math.abs(mine.y - (g.y - Math.cos(ang) * r)));
    count++;
  }
  ok(count > 4000, `${t.version}: árvore com ${count} nós`);
  ok(worst < 1e-6, `${t.version}: posição igual à do PoB2 em todos os nós (maior diferença ${worst})`);
  const shadow = t.classes.find((c) => c.name === 'Shadow');
  ok(shadow && shadow.startNode && shadow.ascendancies.some((a) => a.name === 'Assassin'), `${t.version}: Shadow com início e Assassin`);
  console.log(`árvore real ${t.version}: ${count} nós iguais ao PoB2`);
}

console.log(errors ? `\n${errors} erro(s) em ${checked} checagens` : `ok: ${checked} checagens`);
process.exit(errors ? 1 : 0);
