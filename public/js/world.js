import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Water } from 'three/addons/objects/Water.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { models } from './assets.js';

const F = window.F2, W = window.F2W;
const srgb = (r, g, b) => { const c = new THREE.Color(); c.setRGB(r, g, b, THREE.SRGBColorSpace); return c; };
const hex = h => new THREE.Color(h);
let seedv = 1; const rr = () => { seedv = (seedv * 16807) % 2147483647; return seedv / 2147483647; };

export function buildWorld(scene, renderer, map) {
  const data = new Int16Array(Uint8Array.from(atob(map.b64), c => c.charCodeAt(0)).buffer);
  const terr = W.makeTerrain(map.size, map.res, data);
  const res = map.res, half = map.size / 2, cell = map.size / (res - 1);
  seedv = (map.seed % 2147483646) + 1;

  // ---------- ég, fény, köd ----------
  const sky = new Sky(); sky.scale.setScalar(5000); scene.add(sky);
  const su = sky.material.uniforms; su.turbidity.value = 3.5; su.rayleigh.value = 1.4; su.mieCoefficient.value = 0.004; su.mieDirectionalG.value = 0.85;
  const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(48), THREE.MathUtils.degToRad(140));
  su.sunPosition.value.copy(sunDir);
  scene.fog = new THREE.Fog(0xbfe3f7, 150, 640);
  scene.add(new THREE.HemisphereLight(0xd6ecff, 0x7a9a55, 1.15));
  const sun = new THREE.DirectionalLight(0xfff0d0, 2.7); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); const sc = sun.shadow.camera; sc.left = -50; sc.right = 50; sc.top = 50; sc.bottom = -50; sc.near = 1; sc.far = 260;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05; scene.add(sun, sun.target);

  // ---------- terep ----------
  const uv = new Float32Array(res * res * 2), pos = new Float32Array(res * res * 3), col = new Float32Array(res * res * 3), idx = new Uint32Array((res - 1) * (res - 1) * 6);
  const hh = (x, z) => terr.h(x, z);
  const c = new THREE.Color();
  for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) {
    const x = -half + i * cell, z = -half + j * cell, h = data[j * res + i] / 100, k = (j * res + i) * 3;
    pos[k] = x; pos[k + 1] = h; pos[k + 2] = z; uv[(j * res + i) * 2] = x / 7; uv[(j * res + i) * 2 + 1] = z / 7;
    const sl = (Math.abs(hh(x + cell, z) - h) + Math.abs(hh(x, z + cell) - h)) / cell;
    const n = 0.5 + 0.5 * Math.sin(x * 0.21 + Math.sin(z * 0.13) * 2) * Math.cos(z * 0.17), jit = (rr() - 0.5) * 0.05;
    let r, g, b;
    if (h < -1.8) { r = 0.30; g = 0.50; b = 0.58; }
    else if (h < 1.0) { r = 0.85; g = 0.77; b = 0.52; }
    else if (h > 13) { r = 0.30; g = 0.56; b = 0.20; }
    else { r = 0.36 + 0.14 * n; g = 0.70 + 0.08 * n; b = 0.19 + 0.05 * n; }
    const rock = THREE.MathUtils.smoothstep(sl, 0.45, 0.9); r += (0.55 - r) * rock; g += (0.5 - g) * rock; b += (0.44 - b) * rock;
    for (const p of map.pois || []) { if (p.lake) continue; const d = Math.hypot(x - p.x, z - p.z); const t = 1 - THREE.MathUtils.smoothstep(d, p.r * 0.45, p.r * 0.85); if (t > 0) { r += (0.66 - r) * t * 0.7; g += (0.64 - g) * t * 0.7; b += (0.58 - b) * t * 0.7; } }
    c.setRGB(r + jit, g + jit, b + jit, THREE.SRGBColorSpace); col[k] = c.r; col[k + 1] = c.g; col[k + 2] = c.b;
  }
  let q = 0; for (let j = 0; j < res - 1; j++) for (let i = 0; i < res - 1; i++) { const a = j * res + i, b2 = a + 1, c2 = a + res, d = c2 + 1; idx[q++] = a; idx[q++] = c2; idx[q++] = b2; idx[q++] = b2; idx[q++] = c2; idx[q++] = d; }
  const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); tg.setAttribute('color', new THREE.BufferAttribute(col, 3)); tg.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); tg.setIndex(new THREE.BufferAttribute(idx, 1)); tg.computeVertexNormals();
  const dc = document.createElement('canvas'); dc.width = dc.height = 256; const dx = dc.getContext('2d'); dx.fillStyle = '#e8e8e8'; dx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5000; i++) { const v = 150 + Math.random() * 105; dx.fillStyle = `rgba(${v},${v},${v},${0.25 + Math.random() * 0.4})`; const x = Math.random() * 256, y = Math.random() * 256, l = 2 + Math.random() * 6; for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) dx.fillRect(x + ox, y + oy, 1.2, l); }
  const dtex = new THREE.CanvasTexture(dc); dtex.wrapS = dtex.wrapT = THREE.RepeatWrapping; dtex.colorSpace = THREE.SRGBColorSpace; dtex.anisotropy = 8;
  const tmesh = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ vertexColors: true, map: dtex, roughness: 1, metalness: 0 })); tmesh.receiveShadow = true; scene.add(tmesh);

  // ---------- víz (valósághű: tükröződés + hullám-normálok) ----------
  const NC = 256, nc = document.createElement('canvas'); nc.width = nc.height = NC; const nx2 = nc.getContext('2d'), nimg = nx2.createImageData(NC, NC);
  const hf = (x, y) => { const u = x / NC * Math.PI * 2, v = y / NC * Math.PI * 2; return Math.sin(u * 3 + Math.sin(v * 2) * 1.5) * 0.5 + Math.sin(v * 4 + u) * 0.35 + Math.sin((u + v) * 5) * 0.2 + Math.sin(u * 9 - v * 7) * 0.1; };
  for (let y = 0; y < NC; y++) for (let x = 0; x < NC; x++) { const dxx = hf(x + 1, y) - hf(x - 1, y), dyy = hf(x, y + 1) - hf(x, y - 1); const nxv = -dxx * 0.9, nyv = -dyy * 0.9, nzv = 1, l = Math.hypot(nxv, nyv, nzv); const k = (y * NC + x) * 4; nimg.data[k] = (nxv / l * 0.5 + 0.5) * 255; nimg.data[k + 1] = (nyv / l * 0.5 + 0.5) * 255; nimg.data[k + 2] = (nzv / l * 0.5 + 0.5) * 255; nimg.data[k + 3] = 255; }
  nx2.putImageData(nimg, 0, 0);
  const wnorm = new THREE.CanvasTexture(nc); wnorm.wrapS = wnorm.wrapT = THREE.RepeatWrapping;
  const lowq = /[?&]low/.test(location.search);
  const water = new Water(new THREE.PlaneGeometry(2400, 2400), { textureWidth: lowq ? 256 : 768, textureHeight: lowq ? 256 : 768, waterNormals: wnorm, sunDirection: sunDir.clone(), sunColor: 0xfff4dd, waterColor: 0x0b6f96, distortionScale: 2.6, size: 0.09, alpha: 0.9, fog: true });
  water.rotation.x = -Math.PI / 2; water.position.y = 0; water.material.transparent = true; scene.add(water);
  const wtex = { offset: { x: 0, y: 0 } };

  // ---------- statikus ütközők (rács) ----------
  const GC = 16, grid = new Map(); const gk = (a, b) => a * 4096 + b;
  function addStatic(b, ref) {
    const e = { b, ref, dead: false };
    for (let ix = Math.floor(b[0] / GC); ix <= Math.floor(b[3] / GC); ix++) for (let iz = Math.floor(b[2] / GC); iz <= Math.floor(b[5] / GC); iz++) { const k = gk(ix, iz); (grid.get(k) || grid.set(k, []).get(k)).push(e); }
    return e;
  }
  let stamp = 0;
  function queryStatics(x, z, r) {
    const out = []; stamp++;
    for (let ix = Math.floor((x - r) / GC); ix <= Math.floor((x + r) / GC); ix++) for (let iz = Math.floor((z - r) / GC); iz <= Math.floor((z + r) / GC); iz++) { const l = grid.get(gk(ix, iz)); if (l) for (const e of l) if (!e.dead && e.s !== stamp) { e.s = stamp; out.push(e); } }
    return out;
  }
  const allStaticBoxes = []; // sugárteszthez (kamera)

  // ---------- házak (összefésülve) ----------
  const pal = map.palette; const geoms = [];
  const tagCol = { 1: 0xb08c5c, 2: 0xa84a3a, 3: 0x8e6b43 };
  for (const hs of map.houses) for (const b of hs.boxes) {
    const g = new THREE.BoxGeometry(b[3] - b[0], b[4] - b[1], b[5] - b[2]); g.translate((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2);
    const cc = hex(b[6] === 0 ? pal[hs.col] : tagCol[b[6]] || 0xaaaaaa); const n = g.attributes.position.count, ca = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { ca[i * 3] = cc.r; ca[i * 3 + 1] = cc.g; ca[i * 3 + 2] = cc.b; } g.setAttribute('color', new THREE.BufferAttribute(ca, 3)); g.deleteAttribute('uv');
    geoms.push(g); addStatic(b, null); allStaticBoxes.push(b);
  }
  if (geoms.length) { const hm = new THREE.Mesh(mergeGeometries(geoms, false), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })); hm.castShadow = true; hm.receiveShadow = true; scene.add(hm); }

  // ---------- fák ----------
  const trees = map.trees, N = trees.length;
  const trunkG = new THREE.CylinderGeometry(0.28, 0.42, 3.4, 7).translate(0, 1.7, 0);
  const coneG = new THREE.ConeGeometry(2.1, 3.4, 8).translate(0, 1.7, 0);
  const leafG = new THREE.IcosahedronGeometry(2.2, 1);
  const trunkM = new THREE.InstancedMesh(trunkG, new THREE.MeshStandardMaterial({ color: 0x7a5232, roughness: 1 }), N);
  const coneM = new THREE.InstancedMesh(coneG, new THREE.MeshStandardMaterial({ roughness: 0.9 }), N * 3);
  const leafM = new THREE.InstancedMesh(leafG, new THREE.MeshStandardMaterial({ roughness: 0.9 }), N * 3);
  [trunkM, coneM, leafM].forEach(m => { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; scene.add(m); });
  const zero = new THREE.Matrix4().makeScale(0, 0, 0), m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), e3 = new THREE.Euler();
  const treeEnt = new Map();
  trees.forEach((t, i) => {
    const s = t.s; e3.set(0, rr() * 6, 0); qq.setFromEuler(e3);
    m4.compose(new THREE.Vector3(t.x, t.y - 0.2, t.z), qq, new THREE.Vector3(s, s, s)); trunkM.setMatrixAt(i, m4);
    for (let k = 0; k < 3; k++) {
      const ci = i * 3 + k;
      if (t.kind === 0) { const sc2 = s * (1.15 - k * 0.28); m4.compose(new THREE.Vector3(t.x, t.y + (2.1 + k * 2.0) * s, t.z), qq, new THREE.Vector3(sc2, sc2 * 0.9, sc2)); coneM.setMatrixAt(ci, m4); leafM.setMatrixAt(ci, zero); coneM.setColorAt(ci, srgb(0.10 + rr() * 0.06, 0.40 + rr() * 0.12, 0.16 + rr() * 0.06)); leafM.setColorAt(ci, c.setRGB(0, 0, 0)); }
      else { const sc2 = s * (k === 0 ? 1.0 : 0.65); const off = k === 0 ? [0, 5.0, 0] : [(k === 1 ? 1.3 : -1.2) * s, 4.2 * s / s, (k === 1 ? -0.8 : 1) * s]; m4.compose(new THREE.Vector3(t.x + (k ? off[0] : 0), t.y + (k ? off[1] * s : 5.0 * s), t.z + (k ? off[2] : 0)), qq, new THREE.Vector3(sc2, sc2 * 0.9, sc2)); leafM.setMatrixAt(ci, m4); coneM.setMatrixAt(ci, zero); leafM.setColorAt(ci, srgb(0.24 + rr() * 0.12, 0.58 + rr() * 0.12, 0.14 + rr() * 0.06)); coneM.setColorAt(ci, c.setRGB(0, 0, 0)); }
    }
    treeEnt.set(t.id, { i, ref: addStatic([t.x - 0.5, t.y - 1, t.z - 0.5, t.x + 0.5, t.y + 7 * s, t.z + 0.5], t) });
  });
  [trunkM, coneM, leafM].forEach(m => { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; });
  function removeTree(id) { const e = treeEnt.get(id); if (!e) return; trunkM.setMatrixAt(e.i, zero); for (let k = 0; k < 3; k++) { coneM.setMatrixAt(e.i * 3 + k, zero); leafM.setMatrixAt(e.i * 3 + k, zero); } [trunkM, coneM, leafM].forEach(m => m.instanceMatrix.needsUpdate = true); e.ref.dead = true; treeEnt.delete(id); }

  // ---------- sziklák ----------
  const rocks = map.rocks, rockM = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), Math.max(1, rocks.length));
  rockM.castShadow = true; rockM.receiveShadow = true; rockM.frustumCulled = false; scene.add(rockM);
  const rockEnt = new Map();
  rocks.forEach((r, i) => { e3.set(rr() * 3, rr() * 6, rr() * 3); qq.setFromEuler(e3); m4.compose(new THREE.Vector3(r.x, r.y + r.s * 0.5, r.z), qq, new THREE.Vector3(r.s * 1.3, r.s, r.s * 1.1)); rockM.setMatrixAt(i, m4); const g = 0.45 + rr() * 0.2; rockM.setColorAt(i, srgb(g, g * 0.97, g * 0.92)); const s2 = r.s * 1.2; rockEnt.set(r.id, { i, ref: addStatic([r.x - s2, r.y - 0.5, r.z - s2, r.x + s2, r.y + s2 * 1.4, r.z + s2], r) }); });
  rockM.instanceMatrix.needsUpdate = true; if (rockM.instanceColor) rockM.instanceColor.needsUpdate = true;
  function removeRock(id) { const e = rockEnt.get(id); if (!e) return; rockM.setMatrixAt(e.i, zero); rockM.instanceMatrix.needsUpdate = true; e.ref.dead = true; rockEnt.delete(id); }

  // ---------- fű-tinták (szélben lengő) ----------
  const bl = []; for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3, c = Math.cos(a) * 0.22, sn = Math.sin(a) * 0.22; bl.push(-c, 0, -sn, c, 0, sn, 0, 0.6 + (k % 2) * 0.15, 0); }
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(bl, 3)); gg.computeVertexNormals();
  const grassMat = new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide }); grassMat.userData.t = { value: 0 };
  grassMat.onBeforeCompile = sh => { sh.uniforms.uT = grassMat.userData.t; sh.vertexShader = 'uniform float uT;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n float sw = position.y * position.y; vec4 ip = instanceMatrix * vec4(0.,0.,0.,1.); transformed.x += sin(uT * 1.8 + ip.x * 0.7 + ip.z * 0.5) * 0.18 * sw; transformed.z += cos(uT * 1.5 + ip.z * 0.6) * 0.12 * sw;'); };
  const GN = 16000, grass = new THREE.InstancedMesh(gg, grassMat, GN); let gi = 0;
  for (let tries = 0; tries < GN * 4 && gi < GN; tries++) {
    const x = (rr() - 0.5) * (map.size - 30), z = (rr() - 0.5) * (map.size - 30), y = hh(x, z); if (y < 1.4 || y > 13) continue;
    if (Math.abs(hh(x + 2, z) - y) + Math.abs(hh(x, z + 2) - y) > 1.1) continue;
    if (map.pois.some(p => !p.lake && Math.hypot(x - p.x, z - p.z) < p.r * 0.75)) continue;
    const sc2 = 0.7 + rr() * 0.9; e3.set(0, rr() * 6, 0); qq.setFromEuler(e3); m4.compose(new THREE.Vector3(x, y - 0.02, z), qq, new THREE.Vector3(sc2, sc2, sc2)); grass.setMatrixAt(gi, m4);
    grass.setColorAt(gi, srgb(0.28 + rr() * 0.2, 0.62 + rr() * 0.18, 0.14 + rr() * 0.1)); gi++;
  }
  grass.count = gi; grass.frustumCulled = false; grass.receiveShadow = true; scene.add(grass);

  // ---------- fény-oszlop (loot / láda) ----------
  const beamG = new THREE.CylinderGeometry(0.32, 0.32, 1, 12, 1, true).translate(0, 0.5, 0);
  const beamMat = {}; const beamFor = col => (col = col.isColor ? col : hex(col), beamMat[col.getHex()]) || (beamMat[col.getHex()] = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));

  // ---------- ládák ----------
  const chestMesh = new Map();
  for (const ch of map.chests) {
    const g = new THREE.Group(); g.position.set(ch.x, ch.y, ch.z); g.rotation.y = ch.rot || 0;
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.6, 0.75), new THREE.MeshStandardMaterial({ color: 0x8d5a2a, roughness: 0.6 })); base.position.y = 0.3;
    const trim = new THREE.MeshStandardMaterial({ color: 0xffc247, emissive: 0xff9a1a, emissiveIntensity: 0.55, metalness: 0.7, roughness: 0.3 });
    const lidPivot = new THREE.Group(); lidPivot.position.set(0, 0.6, -0.37);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.3, 0.75), new THREE.MeshStandardMaterial({ color: 0x9a6330, roughness: 0.6 })); lid.position.set(0, 0.15, 0.37); lidPivot.add(lid);
    const bar1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.64, 0.8), trim); bar1.position.set(-0.4, 0.31, 0); const bar2 = bar1.clone(); bar2.position.x = 0.4;
    const lock = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.08), trim); lock.position.set(0, 0.55, 0.4);
    g.add(base, lidPivot, bar1, bar2, lock); [base, lid, bar1, bar2, lock].forEach(m => { m.castShadow = true; });
    const beam = new THREE.Mesh(beamG, beamFor(0xffc247)); beam.scale.set(1.3, 9, 1.3); g.add(beam);
    scene.add(g); chestMesh.set(ch.id, { g, lidPivot, beam, open: false, t: 0 });
  }
  function openChest(id) { const c = chestMesh.get(id); if (c) { c.open = true; c.beam.visible = false; } }

  // ---------- loot ----------
  const lootMesh = new Map();
  const boxG = new THREE.BoxGeometry(1, 1, 1), sphG = new THREE.SphereGeometry(0.5, 14, 10);
  function lootObject(l) {
    const it = F.ITEMS[l.it]; const rar = F.RARITY[it.rarity || 0]; const rc = hex(rar.color);
    const g = new THREE.Group(); const inner = new THREE.Group(); g.add(inner);
    const mk = (geo, color, sx, sy, sz, px, py, pz, emis = 0.35) => { const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: emis, roughness: 0.4, metalness: 0.3 })); m.scale.set(sx, sy, sz); m.position.set(px, py, pz); inner.add(m); return m; };
    let bh = 5;
    if (it.cat === 'weapon') { const wt = F.WTYPES[it.wtype]; const L = wt.model === 'shotgun' ? 0.85 : 1.05; mk(boxG, rc, 0.12, 0.16, L * 0.6, 0, 0, 0); mk(boxG, 0x333333, 0.07, 0.07, L * 0.5, 0, 0.03, L * 0.5); mk(boxG, 0x222222, 0.1, 0.26, 0.1, 0, -0.16, -L * 0.1); mk(boxG, 0x222222, 0.1, 0.12, 0.3, 0, -0.03, -L * 0.45); inner.position.y = 0.6; inner.rotation.z = 0.0; }
    else if (it.cat === 'ammo') { mk(boxG, hex(F.AMMO[it.aid].color), 0.45, 0.28, 0.3, 0, 0.3, 0); mk(boxG, 0x222222, 0.47, 0.06, 0.32, 0, 0.3, 0); bh = 2.5; }
    else if (it.cat === 'material') { const cl = it.mid === 'wood' ? 0xc08a50 : it.mid === 'brick' ? 0xc0553c : 0xa0adb9; mk(boxG, cl, 0.55, 0.4, 0.4, 0, 0.35, 0, 0.15); bh = 2.5; }
    else if (it.cid === 'medkit' || it.cid === 'bandage') { const m = models.medW.clone(true); m.scale.multiplyScalar(it.cid === 'bandage' ? 0.55 : 1); m.position.y = 0.3; inner.add(m); }
    else if (it.cid === 'chug' || it.cid === 'slurp') { const m = SkeletonUtils.clone(models.chugW); m.scale.multiplyScalar(it.cid === 'slurp' ? 0.8 : 1.2); m.position.y = 0.35; inner.add(m); }
    else { const k = it.kind; const cl = k === 'hp' ? 0x4dd05a : k === 'sh' ? 0x3fa0ff : k === 'both' ? 0xc457ff : 0x44703a; if (k === 'nade') mk(sphG, cl, 0.38, 0.5, 0.38, 0, 0.4, 0); else { mk(sphG, cl, 0.38, 0.5, 0.38, 0, 0.4, 0); mk(boxG, 0xffffff, 0.14, 0.16, 0.14, 0, 0.72, 0); } }
    const beam = new THREE.Mesh(beamG, beamFor(rc)); beam.scale.set(1, bh, 1); g.add(beam);
    g.position.set(l.x, l.y - 0.2, l.z); scene.add(g); return g;
  }
  const lootAPI = {
    add(l) { if (lootMesh.has(l.id)) this.remove(l.id); lootMesh.set(l.id, { l, g: lootObject(l), ph: Math.random() * 6 }); },
    remove(id) { const e = lootMesh.get(id); if (e) { scene.remove(e.g); e.g.traverse(o => { if (o.isMesh && o.material && o.material.dispose && !Object.values(beamMat).includes(o.material)) o.material.dispose(); }); lootMesh.delete(id); } },
    all: lootMesh,
    update(t, cam) { for (const e of lootMesh.values()) { const d = Math.hypot(e.g.position.x - cam.x, e.g.position.z - cam.z); e.g.visible = d < 120; if (d < 120) { e.g.children[0].rotation.y = t * 1.6 + e.ph; e.g.children[0].position.y = Math.sin(t * 2 + e.ph) * 0.07; } } },
  };

  // ---------- vihar-fal ----------
  const stc = document.createElement('canvas'); stc.width = 64; stc.height = 256; const sx2 = stc.getContext('2d');
  const gr = sx2.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, 'rgba(160,80,255,0.0)'); gr.addColorStop(0.5, 'rgba(160,80,255,0.55)'); gr.addColorStop(1, 'rgba(120,40,220,0.8)'); sx2.fillStyle = gr; sx2.fillRect(0, 0, 64, 256);
  for (let i = 0; i < 6; i++) { sx2.fillStyle = 'rgba(255,255,255,0.12)'; sx2.fillRect(i * 11, 0, 3, 256); }
  const stex = new THREE.CanvasTexture(stc); stex.wrapS = THREE.RepeatWrapping; stex.repeat.set(40, 1);
  const stormWall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 500, 96, 1, true).translate(0, 120, 0), new THREE.MeshBasicMaterial({ map: stex, transparent: true, side: THREE.DoubleSide, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, color: 0xb070ff }));
  scene.add(stormWall); stormWall.frustumCulled = false;
  const nextRing = new THREE.Mesh(new THREE.RingGeometry(0.985, 1, 128).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.5, fog: false })); nextRing.position.y = 3; scene.add(nextRing);

  // ---------- minimap-kép (domborzat-árnyékolással, fákkal, házakkal) ----------
  const MM = 768, mm = document.createElement('canvas'); mm.width = mm.height = MM; const mx = mm.getContext('2d'); const img = mx.createImageData(MM, MM), kpx = MM / map.size;
  for (let y = 0; y < MM; y++) for (let x = 0; x < MM; x++) {
    const wx = -half + (x + .5) / MM * map.size, wz = -half + (y + .5) / MM * map.size, h = hh(wx, wz); let r, g, b;
    if (h < -0.3) { const d = Math.min(1, -h / 9); r = 52 - 22 * d; g = 150 - 50 * d; b = 205 - 40 * d; }
    else if (h < 1.3) { r = 224; g = 206; b = 146; }
    else { const t = Math.min(1, (h - 1.3) / 14); r = 128 - 40 * t; g = 196 - 46 * t; b = 78 - 14 * t; }
    const sh = THREE.MathUtils.clamp(1 + (hh(wx - 1.6, wz - 1.6) - hh(wx + 1.6, wz + 1.6)) * 0.16, 0.7, 1.25); const k = (y * MM + x) * 4;
    img.data[k] = Math.min(255, r * sh); img.data[k + 1] = Math.min(255, g * sh); img.data[k + 2] = Math.min(255, b * sh); img.data[k + 3] = 255;
  }
  mx.putImageData(img, 0, 0); const tp = (a, bz) => [(a + half) * kpx, (bz + half) * kpx];
  mx.strokeStyle = 'rgba(214,196,150,.95)'; mx.lineWidth = 3.2; mx.lineCap = 'round'; const pp = (map.pois || []); for (let i = 0; i < pp.length; i++) for (let j = i + 1; j < pp.length; j++) { if (Math.hypot(pp[i].x - pp[j].x, pp[i].z - pp[j].z) > 230) continue; const a = tp(pp[i].x, pp[i].z), c2 = tp(pp[j].x, pp[j].z); mx.beginPath(); mx.moveTo(a[0], a[1]); mx.quadraticCurveTo((a[0] + c2[0]) / 2 + 12, (a[1] + c2[1]) / 2 - 12, c2[0], c2[1]); mx.stroke(); }
  for (const t of map.trees) { const [a, bz] = tp(t.x, t.z); mx.fillStyle = t.kind ? 'rgba(52,128,48,.95)' : 'rgba(34,104,52,.95)'; mx.beginPath(); mx.arc(a, bz, 2.8, 0, 7); mx.fill(); }
  for (const r of map.rocks) { const [a, bz] = tp(r.x, r.z); mx.fillStyle = 'rgba(120,118,112,.95)'; mx.beginPath(); mx.arc(a, bz, 3.2, 0, 7); mx.fill(); }
  for (const hs of map.houses) { let x1 = 1e9, z1 = 1e9, x2 = -1e9, z2 = -1e9; for (const b of hs.boxes) { x1 = Math.min(x1, b[0]); z1 = Math.min(z1, b[2]); x2 = Math.max(x2, b[3]); z2 = Math.max(z2, b[5]); } const [a, bz] = tp(x1, z1); mx.fillStyle = '#d8d0c4'; mx.strokeStyle = '#6a625a'; mx.lineWidth = 1.6; mx.fillRect(a, bz, (x2 - x1) * kpx, (z2 - z1) * kpx); mx.strokeRect(a, bz, (x2 - x1) * kpx, (z2 - z1) * kpx); }

  // ---------- hegyek (távoli gyűrű, Chapter 1 hangulat) ----------
  const mtMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true, fog: true });
  for (let i = 0; i < 20; i++) {
    const a = i / 20 * Math.PI * 2 + rr() * 0.2, R = 560 + rr() * 170, rad = 70 + rr() * 110, h = 60 + rr() * 150, g = new THREE.ConeGeometry(rad, h, 6 + Math.floor(rr() * 3), 4); g.translate(0, h / 2, 0);
    const p2 = g.attributes.position, ca = new Float32Array(p2.count * 3); for (let k = 0; k < p2.count; k++) { const t = p2.getY(k) / h; p2.setX(k, p2.getX(k) + (rr() - .5) * rad * 0.12); const col = t < 0.35 ? srgb(0.36, 0.5, 0.3) : t < 0.8 ? srgb(0.5, 0.52, 0.55) : srgb(0.92, 0.94, 0.97); ca[k * 3] = col.r; ca[k * 3 + 1] = col.g; ca[k * 3 + 2] = col.b; }
    g.setAttribute('color', new THREE.BufferAttribute(ca, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, mtMat); m.position.set(Math.cos(a) * R, -6, Math.sin(a) * R); m.rotation.y = rr() * 6; scene.add(m);
  }
  // ---------- felhők ----------
  const cc = document.createElement('canvas'); cc.width = cc.height = 128; const cx2 = cc.getContext('2d'); const gr2 = cx2.createRadialGradient(64, 64, 4, 64, 64, 62); gr2.addColorStop(0, 'rgba(255,255,255,.95)'); gr2.addColorStop(0.55, 'rgba(255,255,255,.55)'); gr2.addColorStop(1, 'rgba(255,255,255,0)'); cx2.fillStyle = gr2; cx2.fillRect(0, 0, 128, 128);
  const ctex = new THREE.CanvasTexture(cc), clouds = [];
  for (let i = 0; i < 30; i++) {
    const g = new THREE.Group(), n = 5 + Math.floor(rr() * 4), bw = 40 + rr() * 50;
    for (let k = 0; k < n; k++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: ctex, transparent: true, depthWrite: false, fog: false, opacity: 0.7 + rr() * 0.25, color: 0xfffaf2 })); const s2 = bw * (0.7 + rr() * 0.7); sp.scale.set(s2, s2 * 0.5, 1); sp.position.set((k - n / 2) * bw * 0.45, rr() * 8, rr() * 14); g.add(sp); }
    g.position.set((rr() - 0.5) * 1400, 170 + rr() * 110, (rr() - 0.5) * 1400); scene.add(g); clouds.push(g);
  }

  return {
    terr, scene, sun, sunDir, water, wtex, minimap: mm, queryStatics, allStaticBoxes, removeTree, removeRock, openChest, chestMesh, loot: lootAPI,
    treeEnt, stormWall, nextRing, stex, clouds,
    update(dt, t, focus, storm) {
      for (const cl of clouds) { cl.position.x += dt * 2.5; if (cl.position.x > 750) cl.position.x = -750; }
      water.material.uniforms.time.value = t * 0.7; grassMat.userData.t && (grassMat.userData.t.value = t);
      sun.position.copy(focus).addScaledVector(sunDir, 120); sun.target.position.copy(focus); sun.target.updateMatrixWorld();
      for (const c of chestMesh.values()) if (c.open && c.t < 1) { c.t = Math.min(1, c.t + dt * 2.5); c.lidPivot.rotation.x = -c.t * 1.9; }
      if (storm) { stormWall.position.set(storm.cx, 0, storm.cz); stormWall.scale.set(storm.r, 1, storm.r); stex.offset.x = t * 0.02; nextRing.position.x = storm.tx; nextRing.position.z = storm.tz; nextRing.scale.set(storm.tr, 1, storm.tr); }
    },
  };
}
