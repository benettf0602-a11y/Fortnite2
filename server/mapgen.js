// A térkép a SZERVEREN generálódik, a kliensek megkapják és kirajzolják
const W = require('../shared/world.js');

function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function noise2(seed) {
  const r = rng(seed), P = new Float32Array(256 * 256); for (let i = 0; i < P.length; i++) P[i] = r();
  const sm = t => t * t * (3 - 2 * t);
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), tx = sm(x - xi), ty = sm(y - yi);
    const g = (a, b) => P[((b & 255) << 8) | (a & 255)];
    return (g(xi, yi) * (1 - tx) + g(xi + 1, yi) * tx) * (1 - ty) + (g(xi, yi + 1) * (1 - tx) + g(xi + 1, yi + 1) * tx) * ty;
  };
}
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const POIS = [
  { name: 'Tilted Tornyok', x: -105, z: -95, r: 42, towers: true,  n: 11 },
  { name: 'Kellemes Park',  x: 105,  z: -100, r: 40, towers: false, n: 9 },
  { name: 'Bolt Sor',       x: 100,  z: 105, r: 40, towers: false, n: 10 },
  { name: 'Sós Források',   x: -95,  z: 100, r: 38, towers: false, n: 8 },
  { name: 'Loot Tó',        x: 5,    z: 5,   r: 48, towers: false, n: 0, lake: true },
];

function generate(seed) {
  const R = rng(seed), n1 = noise2(seed), n2 = noise2(seed + 77);
  const { size, res } = W.WORLD, half = size / 2, cell = size / (res - 1);
  const data = new Int16Array(res * res);
  for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) {
    const x = -half + i * cell, z = -half + j * cell;
    const d = Math.hypot(x, z) / half;
    let hgt = 7 + (n1(x / 70, z / 70) - 0.5) * 18 + (n2(x / 28, z / 28) - 0.5) * 5 + (n1(x / 14 + 9, z / 14 + 4) - .5) * 1.4;
    hgt -= sstep(0.55, 1.0, d) * 26;
    for (const p of POIS) {
      const dd = Math.hypot(x - p.x, z - p.z);
      if (p.lake) hgt -= Math.exp(-(dd * dd) / (2 * 26 * 26)) * 24;
      else hgt = hgt * sstep(p.r - 8, p.r + 22, dd) + 7.2 * (1 - sstep(p.r - 8, p.r + 22, dd));
    }
    data[j * res + i] = Math.round(hgt * 100);
  }
  const terr = W.makeTerrain(size, res, data);

  const houses = [], trees = [], rocks = [], chests = [], loot = [];
  const palette = [0xf2e6c9, 0xe9a38c, 0xa8c8e8, 0xc9e0a0, 0xe8d28a, 0xd4b5e0, 0xf0f0f0, 0xe0907a];
  function house(cx, cz, w, d, floors, rot) {
    const gy = terr.h(cx, cz), y0 = Math.max(gy, 1.0) + 0.05;
    const boxes = [], wh = 3.4, t = 0.3, hw = w / 2, hd = d / 2;
    const col = Math.floor(R() * palette.length);
    const add = (x1, y1, z1, x2, y2, z2, tag) => boxes.push([x1, y1, z1, x2, y2, z2, tag]);
    // alap (pince / alapozás a lejtő miatt)
    add(-hw, y0 - 3, -hd, hw, y0 - 0.0, hd, 1);
    function wall(x1, z1, x2, z2, yb, ops) { // x vagy z mentén, nyílásokkal
      const alongX = Math.abs(z2 - z1) < 1e-6, a1 = alongX ? x1 : z1, a2 = alongX ? x2 : z2;
      const cuts = (ops || []).slice().sort((p, q) => p.c - q.c);
      let cur = a1;
      const seg = (s, e, b, tp) => { if (e - s < 0.01) return; if (alongX) add(s, b, z1 - t / 2, e, tp, z1 + t / 2, 0); else add(x1 - t / 2, b, s, x1 + t / 2, tp, e, 0); };
      for (const o of cuts) {
        const s = o.c - o.w / 2, e = o.c + o.w / 2;
        seg(cur, s, yb, yb + wh); seg(s, e, yb, yb + o.b); seg(s, e, yb + o.b + o.h, yb + wh); cur = e;
      }
      seg(cur, a2, yb, yb + wh);
    }
    for (let f = 0; f < floors; f++) {
      const yb = y0 + f * (wh + t);
      // padló (az emeleteken lyuk a lépcsőnek)
      if (f === 0) add(-hw, yb - t, -hd, hw, yb, hd, 1);
      else {
        const sx1 = -hw + 0.4, sx2 = -hw + 0.4 + 6.4, sz1 = hd - 3.0, sz2 = hd - 0.6;
        add(-hw, yb - t, -hd, hw, yb, sz1, 1); add(-hw, yb - t, sz2, hw, yb, hd, 1);
        add(-hw, yb - t, sz1, sx1, yb, sz2, 1); add(sx2, yb - t, sz1, hw, yb, sz2, 1);
      }
      const door = f === 0 ? [{ c: 0, w: 2.2, b: 0, h: 2.6 }] : [{ c: -hw + 2.6, w: 1.8, b: 0.9, h: 1.4 }];
      wall(-hw, hd, hw, hd, yb, door);                                      // elöl
      wall(-hw, -hd, hw, -hd, yb, [{ c: -hw / 2, w: 1.8, b: 0.9, h: 1.3 }, { c: hw / 2, w: 1.8, b: 0.9, h: 1.3 }]);       // hátul
      wall(-hw, -hd, -hw, hd, yb, [{ c: 0, w: 1.8, b: 0.9, h: 1.3 }]);                // bal
      wall(hw, -hd, hw, hd, yb, [{ c: 0, w: 1.8, b: 0.9, h: 1.3 }]);                  // jobb
      if (f < floors - 1) { // belső lépcső: +x irányba emelkedik, a hátsó fal mellett
        const N = 11, sx = -hw + 0.4, len = 6.4, rise = wh + t, szc = hd - 3.0, sze = hd - 0.6;
        for (let i = 0; i < N; i++) add(sx + i * len / N, yb - 0.05, szc, sx + (i + 1) * len / N, yb + (i + 1) * rise / N, sze, 3);
      }
    }
    const ytop = y0 + floors * (wh + t) - t;
    add(-hw, ytop, -hd, hw, ytop + t, hd, 1); // mennyezet / tető alap
    for (let k = 0; k < 4; k++) { const s = k * 0.55; add(-hw - 0.4 + s, ytop + t + k * 0.5, -hd - 0.4, hw + 0.4 - s, ytop + t + (k + 1) * 0.5, hd + 0.4, 2); }
    // forgatás a ház közepe körül
    const cs = Math.cos(rot), sn = Math.sin(rot);
    const rb = boxes.map(b => {
      const xs = [b[0], b[3]], zs = [b[2], b[5]], X = [], Z = [];
      for (const x of xs) for (const z of zs) { X.push(cx + x * cs - z * sn); Z.push(cz + x * sn + z * cs); }
      return [Math.min(...X), b[1], Math.min(...Z), Math.max(...X), b[4], Math.max(...Z), b[6]];
    });
    houses.push({ x: cx, z: cz, y: y0, w, d, floors, rot, col, boxes: rb });
    // zsákmány + láda
    const lx = (ox, oz) => [cx + ox * cs - oz * sn, cz + ox * sn + oz * cs];
    const [chx, chz] = lx(hw - 1.1, -hd + 1.1);
    chests.push({ id: 'c' + chests.length, x: chx, y: y0 + 0.02, z: chz, rot, open: false });
    for (let k = 0; k < 2 + floors; k++) {
      const f = Math.min(floors - 1, Math.floor(R() * floors));
      const [lx2, lz2] = lx((R() - .5) * (w - 3), -hd + 1 + R() * 2.5);
      loot.push({ x: lx2, y: y0 + f * (wh + t) + 0.3, z: lz2 });
    }
  }
  for (const p of POIS) {
    let placed = 0;
    for (let att = 0; att < p.n * 12 && placed < p.n; att++) {
      const a = R() * Math.PI * 2, rr = Math.sqrt(R()) * (p.r - 10);
      const cx = p.x + Math.cos(a) * rr, cz = p.z + Math.sin(a) * rr;
      if (houses.some(h => Math.hypot(h.x - cx, h.z - cz) < 17)) continue;
      const fl = p.towers ? 2 + Math.floor(R() * 3) : (R() < 0.3 ? 2 : 1);
      house(cx, cz, 10 + Math.floor(R() * 4), 9 + Math.floor(R() * 3), fl, Math.floor(R() * 4) * Math.PI / 2);
      placed++;
    }
  }
  for (let i = 0; i < 700 && trees.length < 300; i++) {
    const x = (R() - .5) * (size - 40), z = (R() - .5) * (size - 40), y = terr.h(x, z);
    if (y < 2.2 || POIS.some(p => !p.lake && Math.hypot(x - p.x, z - p.z) < p.r - 4) || Math.hypot(x - 5, z - 5) < 50) continue;
    if (houses.some(h => Math.hypot(h.x - x, h.z - z) < 10)) continue;
    trees.push({ id: trees.length, x, y, z, s: 0.8 + R() * 0.7, kind: R() < 0.55 ? 0 : 1, hp: 200 });
  }
  for (let i = 0; i < 300 && rocks.length < 55; i++) {
    const x = (R() - .5) * (size - 40), z = (R() - .5) * (size - 40), y = terr.h(x, z);
    if (y < 1.5 || houses.some(h => Math.hypot(h.x - x, h.z - z) < 10)) continue;
    rocks.push({ id: rocks.length, x, y, z, s: 1 + R() * 1.4, hp: 300 });
  }
  for (let i = 0; i < 400 && loot.length < 140; i++) {
    const x = (R() - .5) * (size - 60), z = (R() - .5) * (size - 60), y = terr.h(x, z);
    if (y < 1.8) continue; loot.push({ x, y: y + 0.3, z });
  }
  const cars = [[-70, -55], [78, -62], [68, 76], [-58, 66]].map((p, i) => ({ id: i, x: p[0], z: p[1], y: terr.h(p[0], p[1]) + 0.1, yaw: R() * 6.28, driver: null }));
  const b64 = Buffer.from(data.buffer, data.byteOffset, data.byteLength).toString('base64');
  return { seed, terr, size, res, b64, pois: POIS, houses, trees, rocks, chests, loot, cars, palette };
}
module.exports = { generate, rng, POIS };
