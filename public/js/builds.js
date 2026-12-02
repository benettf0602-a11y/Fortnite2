import * as THREE from 'three';
import { models } from './assets.js';
const F = window.F2, W = window.F2W; const { G, H, T } = W;

function makeTex(kind) {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d');
  const b = document.createElement('canvas'); b.width = b.height = N; const y = b.getContext('2d');
  x.fillStyle = '#e4e4e4'; x.fillRect(0, 0, N, N); y.fillStyle = '#808080'; y.fillRect(0, 0, N, N);
  const rnd = (a, z) => a + Math.random() * (z - a);
  if (kind === 'wood') {
    for (let i = 0; i < 4; i++) { const px = i * 64, tone = rnd(0.88, 1.0) * 255; x.fillStyle = `rgb(${tone},${tone * 0.97},${tone * 0.93})`; x.fillRect(px, 0, 64, N);
      for (let k = 0; k < 40; k++) { x.fillStyle = `rgba(90,60,30,${rnd(0.04, 0.14)})`; x.fillRect(px + rnd(2, 60), rnd(0, N), rnd(0.6, 1.6), rnd(30, 140)); y.fillStyle = `rgba(0,0,0,${rnd(0.05, 0.2)})`; y.fillRect(px + rnd(2, 60), rnd(0, N), 1, rnd(30, 120)); }
      x.fillStyle = 'rgba(40,25,10,.85)'; x.fillRect(px, 0, 3, N); y.fillStyle = '#000'; y.fillRect(px, 0, 4, N);
      for (const ny of [14, 242]) { x.fillStyle = '#4a4a50'; x.beginPath(); x.arc(px + 32, ny, 4.5, 0, 7); x.fill(); y.fillStyle = '#fff'; y.beginPath(); y.arc(px + 32, ny, 4.5, 0, 7); y.fill(); } }
  } else if (kind === 'brick') {
    x.fillStyle = '#9a948c'; x.fillRect(0, 0, N, N); y.fillStyle = '#000'; y.fillRect(0, 0, N, N);
    for (let r = 0; r < 8; r++) for (let q = -1; q < 4; q++) { const off = (r % 2) * 32, bx = q * 64 + off + 2, by = r * 32 + 2, tone = rnd(0.82, 1.0) * 255; x.fillStyle = `rgb(${tone},${tone * 0.9},${tone * 0.86})`; x.fillRect(bx, by, 60, 28); y.fillStyle = '#c8c8c8'; y.fillRect(bx, by, 60, 28); for (let k = 0; k < 12; k++) { x.fillStyle = `rgba(0,0,0,${rnd(0.03, 0.1)})`; x.fillRect(bx + rnd(0, 56), by + rnd(0, 24), rnd(2, 8), rnd(1, 4)); } }
  } else {
    for (let i = 0; i < 16; i++) { const px = i * 16, t = i % 2 ? 0.9 : 1.0; x.fillStyle = `rgb(${228 * t},${232 * t},${238 * t})`; x.fillRect(px, 0, 16, N); y.fillStyle = i % 2 ? '#404040' : '#d0d0d0'; y.fillRect(px, 0, 16, N); }
    x.fillStyle = 'rgba(0,0,0,.45)'; for (const sy of [0, 127]) x.fillRect(0, sy, N, 3); y.fillStyle = '#000'; for (const sy of [0, 127]) y.fillRect(0, sy, N, 4);
    for (let i = 0; i < 8; i++) for (const sy of [10, 138]) { x.fillStyle = '#6a7078'; x.beginPath(); x.arc(i * 32 + 16, sy, 3.5, 0, 7); x.fill(); y.fillStyle = '#fff'; y.beginPath(); y.arc(i * 32 + 16, sy, 3.5, 0, 7); y.fill(); }
  }
  const mk = cv => { const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
  const t1 = mk(c); t1.colorSpace = THREE.SRGBColorSpace; return { map: t1, bump: mk(b) };
}
const geoCache = new Map();
function boxGeo(w, h, d) {   // UV méterben (2 m / csempe), hogy ne nyúljon a textúra
  const key = [w, h, d].map(v => Math.round(v * 100)).join(','); let g = geoCache.get(key); if (g) return g;
  g = new THREE.BoxGeometry(w, h, d); const uv = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, uv.getX(k) * dims[f][0] / 2, uv.getY(k) * dims[f][1] / 2); }
  geoCache.set(key, g); return g;
}

export class Builds {
  constructor(scene, fx, terr) {
    this.scene = scene; this.fx = fx; this.terr = terr; this.pieces = new Map(); this.keys = new Map();
    this.mats = {}; for (const k in F.MATS) { const t = makeTex(k === 'wood' ? 'wood' : k === 'brick' ? 'brick' : 'metal'); this.mats[k] = new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: k === 'metal' ? 1.4 : 2.2, color: F.MATS[k].color, roughness: k === 'metal' ? 0.38 : 0.82, metalness: k === 'metal' ? 0.6 : 0 }); }
    this.boxG = new THREE.BoxGeometry(1, 1, 1);
    this.ghost = new THREE.Group(); this.ghostBoxes = []; this.ghost.visible = false; scene.add(this.ghost);
    this.gOk = new THREE.MeshBasicMaterial({ color: 0x5fb4ff, transparent: true, opacity: 0.4, depthWrite: false });
    this.gBad = new THREE.MeshBasicMaterial({ color: 0xff5a5a, transparent: true, opacity: 0.4, depthWrite: false });
    for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(this.boxG, this.gOk); m.visible = false; this.ghost.add(m); this.ghostBoxes.push(m); }
    this.blue = new THREE.MeshBasicMaterial({ color: 0x4aa8ff, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending });
  }
  mesh(d) {
    const g = new THREE.Group(), boxes = W.pieceBoxes(d);
    if (d.type === 'wall' && !(d.mask | 0)) {
      const w = models.wallVariants[d.mat].clone(true); const c = W.pieceCenter(d);
      w.position.set(c[0], W.baseY(d), c[2]); w.rotation.y = d.o === 0 ? Math.PI / 2 : 0; g.add(w);
    } else for (const b of boxes) {
      const m = new THREE.Mesh(boxGeo(b[3] - b[0], b[4] - b[1], b[5] - b[2]), this.mats[d.mat]); m.position.set((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2); m.castShadow = m.receiveShadow = true; g.add(m);
    }
    const c = W.pieceCenter(d), y0 = W.baseY(d), pivot = new THREE.Group(); pivot.position.set(c[0], y0, c[2]); g.position.set(-c[0], -y0, -c[2]); pivot.add(g);
    return { g: pivot, boxes };
  }
  union(boxes) { const u = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (const b of boxes) for (let i = 0; i < 3; i++) { u[i] = Math.min(u[i], b[i]); u[i + 3] = Math.max(u[i + 3], b[i + 3]); } return u; }
  add(d) {
    if (this.pieces.has(d.id)) this.remove(d.id, true);
    const { g, boxes } = this.mesh(d); this.scene.add(g);
    const u = this.union(boxes.length ? boxes : [[0, 0, 0, 0, 0, 0]]);
    const ov = new THREE.Mesh(this.boxG, this.blue.clone()); ov.scale.set(u[3] - u[0] + 0.05, u[4] - u[1] + 0.05, u[5] - u[2] + 0.05); ov.position.set((u[0] + u[3]) / 2, (u[1] + u[4]) / 2, (u[2] + u[5]) / 2); this.scene.add(ov);
    const p = { d, g, boxes, ov, age: 0, dur: F.MATS[d.mat].buildTime, u }; this.pieces.set(d.id, p); this.keys.set(W.pieceKey(d), d.id);
  }
  patch(m) {
    const p = this.pieces.get(m.id); if (!p) return;
    if (m.hp !== undefined && m.hp < p.d.hp) { const c = W.pieceCenter(p.d); this.fx.debris(new THREE.Vector3(c[0], c[1], c[2]), F.MATS[p.d.mat].color, 5); }
    if (m.hp !== undefined) p.d.hp = m.hp;
    if (m.mask !== undefined && m.mask !== p.d.mask) { p.d.mask = m.mask; this.scene.remove(p.g); const r = this.mesh(p.d); p.g = r.g; p.boxes = r.boxes; this.scene.add(p.g); }
  }
  remove(id, silent) {
    const p = this.pieces.get(id); if (!p) return;
    if (!silent) { const c = W.pieceCenter(p.d); this.fx.debris(new THREE.Vector3(c[0], c[1], c[2]), F.MATS[p.d.mat].color, 22); }
    this.scene.remove(p.g); if (p.ov) this.scene.remove(p.ov); this.pieces.delete(id); this.keys.delete(W.pieceKey(p.d));
  }
  update(dt) {
    for (const p of this.pieces.values()) if (p.ov) {
      p.age += dt; const k = Math.min(1, p.age / p.dur), e = 1 - Math.pow(1 - k, 3);
      if (p.d.type === 'floor') p.g.scale.set(0.9 + 0.1 * e, 1, 0.9 + 0.1 * e); else p.g.scale.set(1, 0.1 + 0.9 * e, 1);
      p.ov.material.opacity = 0.55 * (1 - k) + 0.12 * Math.sin(p.age * 30) * (1 - k);
      if (k >= 1) { p.g.scale.set(1, 1, 1); this.scene.remove(p.ov); p.ov.material.dispose(); p.ov = null; }
    }
  }
  // közeli ütköző dobozok
  collect(x, z, r, out) {
    for (const p of this.pieces.values()) { const c = p.u; if (c[3] < x - r || c[0] > x + r || c[5] < z - r || c[2] > z + r) continue; for (const b of p.boxes) out.push(b); }
    return out;
  }
  ray(o, d, maxT, owner) {
    let best = null, bt = maxT;
    for (const p of this.pieces.values()) { if (owner !== undefined && p.d.owner !== owner) continue; for (const b of p.boxes) { const t = W.rayBox(o, d, b, bt); if (t >= 0 && t < bt) { bt = t; best = p; } } }
    return best ? { piece: best, t: bt } : null;
  }
  // ---- tervezés (Fortnite-szerű rács-illesztés) ----
  plan(type, mat, feet, yaw) {
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const cx = Math.floor(feet.x / G), cz = Math.floor(feet.z / G);
    const d = { type, mat, mask: 0, o: 0, gx: cx, gz: cz, lvl: 0, by: 0 };
    if (type === 'wall') { if (Math.abs(fx) > Math.abs(fz)) { d.o = 1; d.gx = fx > 0 ? cx + 1 : cx; } else { d.o = 0; d.gz = fz > 0 ? cz + 1 : cz; } }
    else if (type === 'floor' || type === 'stair') { d.gx = Math.floor((feet.x + fx * 2.4) / G); d.gz = Math.floor((feet.z + fz * 2.4) / G); if (type === 'stair') d.o = Math.abs(fx) > Math.abs(fz) ? (fx > 0 ? 0 : 2) : (fz > 0 ? 1 : 3); }
    let anchor = null, bd = 99;
    for (const p of this.pieces.values()) { const q = p.d; if (Math.abs(q.gx - d.gx) > 1 || Math.abs(q.gz - d.gz) > 1) continue; const dy = Math.abs(W.baseY(q) + H / 2 - feet.y); if (dy < bd && dy < 8) { bd = dy; anchor = q; } }
    if (anchor) { d.by = anchor.by; const lf = Math.floor((feet.y - d.by) / H + 0.2); d.lvl = type === 'floor' ? lf + 1 : lf; d.anchored = true; }
    else {
      const x0 = d.gx * G, z0 = d.gz * G, h = this.terr.h; let s = (h(x0, z0) + h(x0 + G, z0) + h(x0, z0 + G) + h(x0 + G, z0 + G) + h(x0 + G / 2, z0 + G / 2) * 2) / 6;
      d.by = Math.round(Math.max(s, 0.2) * 20) / 20 + 0.02; d.lvl = 0;
    }
    d.valid = !this.keys.has(W.pieceKey(d)); return d;
  }
  showGhost(d) {
    if (!d) { this.ghost.visible = false; return; }
    this.ghost.visible = true; let boxes = W.pieceBoxes(Object.assign({}, d, { mask: 0 }));
    if (d.type !== 'stair') boxes = [this.union(boxes)];
    this.ghostBoxes.forEach((m, i) => { const b = boxes[i]; m.visible = !!b; if (b) { m.material = d.valid ? this.gOk : this.gBad; m.scale.set(b[3] - b[0] + 0.04, b[4] - b[1] + 0.04, b[5] - b[2] + 0.04); m.position.set((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2); } });
  }
}
