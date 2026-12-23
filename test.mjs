// Prüft den Kern der Seite: node test.mjs  (schreibt mit "node test.mjs datei.3mf" zusätzlich ein Beispiel)
import fs from 'node:fs'; import assert from 'node:assert/strict';
const src = process.env.CORE ? fs.readFileSync(process.env.CORE, 'utf8') : fs.readFileSync(new URL('./index.html', import.meta.url), 'utf8').match(/<script id="core">([\s\S]*?)<\/script>/)[1];
const C = new Function(src + ';return {FORMS,PATTERNS,SHAPES,DEFAULTS,build,vessel,volume,plates,to3mf,wallOf,process,estimate,room}')();

function check({ v, f }, what, buried = -1) {   // buried: Unterseite der Noppen steckt im Boden
  const e = new Map(), K = v.length;
  for (let i = 0; i < f.length; i += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const k = f[i + a] * K + f[i + b]; e.set(k, (e.get(k) || 0) + 1); }
  for (const [k, n] of e) { const a = Math.floor(k / K), b = k % K; assert.ok(n === 1 && e.get(b * K + a) === 1, what + ': Netz nicht dicht'); }
  assert.ok(C.volume({ v, f }) > 0, what + ': Volumen');
  for (let i = 0; i < f.length; i += 3) {   // stützfrei: höchstens 52° (gewollt sind 43°, starke Drehung schiebt es etwas höher), ausser auf dem Druckbett
    const p = [0, 1, 2].map(k => v.slice(f[i + k] * 3, f[i + k] * 3 + 3)), u = p[1].map((x, k) => x - p[0][k]), w = p[2].map((x, k) => x - p[0][k]);
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], a = Math.hypot(...n);
    if (a < .02 || Math.max(...p.map(q => q[2])) < .001 || p.every(q => Math.abs(q[2] - buried) < .002)) continue;
    assert.ok(n[2] / a > -.79, `${what}: Überhang ${(n[2] / a).toFixed(2)} bei ${JSON.stringify(p)}`);
  }
}
let seed = +(process.env.SEED || 1); const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const U = (a, b) => a + rnd() * (b - a), any = l => l[Math.floor(rnd() * l.length)];
let n = 0, worst = 9;
for (let i = 0; i < +(process.env.N || 60); i++) {
  const p = any(C.PATTERNS), S = { ...C.DEFAULTS, use: any(['deko', 'wasser', 'topf']), H: U(40, 300), d: [U(30, 200), U(30, 240), U(25, 200), U(25, 240)], zb: U(.12, .5), zn: U(.6, .92), shape: any(C.SHAPES)[0], corners: Math.round(U(3, 9)), pattern: p.id, count: Math.round(U(4, p.max || 20)), depth: U(.5, 8), twist: U(-240, 240), walls: Math.round(U(3, 7)), floor: Math.round(U(4, 20)) / 5, line: any([.42, .6, .8]), hole: any([0, 8, 20]) };
  const what = JSON.stringify(S), B = C.build(S), w = C.wallOf(S);
  for (const q of B.parts) { check(q.mesh, q.id + ' ' + what, q.id === 'saucer' ? Math.min(S.floor, 2) - .4 : -1); n++; }
  if (B.deko) check(C.plates(S, B)[0].items[0].p.mesh, 'voll ' + what);
  // Wandstärke: kleinster Abstand der Innen- zur Aussenkontur je Schicht
  const { v } = B.parts[0].mesh, N = B.F.N, by = new Map(); for (let k = 0; k < v.length; k += 3) { const z = v[k + 2]; if (!by.has(z)) by.set(z, []); by.get(z).push([v[k], v[k + 1]]); }
  for (const [z, P] of by) if (z > S.floor + .1 && P.length === 2 * N && rnd() < .06) for (let a = 0; a < N; a += 5) { const o = P[N + a]; let m = 1e9;
    for (let b = 0; b < N; b++) { const A = P[b], Q = P[(b + 1) % N], dx = Q[0] - A[0], dy = Q[1] - A[1], u = Math.max(0, Math.min(1, ((o[0] - A[0]) * dx + (o[1] - A[1]) * dy) / (dx * dx + dy * dy))); m = Math.min(m, Math.hypot(A[0] + dx * u - o[0], A[1] + dy * u - o[1])); } worst = Math.min(worst, m / w); }
  if (B.parts[1]) { const s = B.parts[1].mesh.v, inner = []; for (let k = 0; k < N; k++) inner.push(Math.hypot(s[(1 + N * 4 + k) * 3], s[(1 + N * 4 + k) * 3 + 1])); const need = Math.max(...B.F.R.filter((_, i) => B.F.Z[i] <= 2).map(r => r[0])); assert.ok(inner[0] > need + 1, 'Untersetzer zu eng ' + what); }
}
assert.ok(worst > .97, 'Wand zu dünn: ' + worst);
{ const S = { ...C.DEFAULTS }; const e = C.process(S); assert.equal(e.spiral_mode, '1'); assert.equal(C.process({ ...S, use: 'wasser' }).wall_loops, '5'); assert.equal(C.wallOf({ ...S, use: 'wasser' }), 2.19); }
if (process.argv[2]) { const S = { ...C.DEFAULTS, ...(JSON.parse(process.argv[3] || '{}')) }, B = C.build(S); fs.writeFileSync(process.argv[2], Buffer.from(await (await C.to3mf(C.plates(S, B), S, p => p.id, 'Vase')).arrayBuffer())); }
console.log(`ok: ${n} Teile dicht und stützfrei, dünnste Wand ${Math.round(worst * 100)} % vom Soll`);
