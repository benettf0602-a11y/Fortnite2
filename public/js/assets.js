import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { G, H, T } from './consts.js';
import { bakeStatic, rigFromBake, rigFromAura } from './rig.js';

// A modellek tájolása – ha valamelyik visszafelé néz, itt egy sort kell átállítani.
export const ORIENT = {
  rifle:   { upZ: true,  muzzle: '+x', len: 1.0 },   // puska: Z-up, cső +X felé
  shotgun: { upZ: false, muzzle: '-x', len: 0.9 },   // sörétes: Y-up, cső -X felé
  char:    { forward: '+x', height: 1.8 },           // karakter: T-pose, előre +X
  car:     { front: '+z', len: 4.6 },                // autó eleje +Z
  bus:     { front: '+z', len: 26 },                 // busz eleje +Z (a léggömbbel együtt ennyi hosszú)
};

export const models = {};
const loader = new GLTFLoader();
const FILES = [
  ['wall', 'models/wall.glb', 'Fal'], ['rifle', 'models/rifle.glb', 'Gépkarabély'], ['shotgun', 'models/shotgun.glb', 'Sörétes'],
  ['char', 'models/character.glb', 'Karakter (Renegade Raider)'], ['car', 'models/car.glb', 'Lexus LC 500'],
  ['aura', 'models/aura.glb', 'Aura (csontvázas)'], ['ruby', 'models/ruby.glb', 'Ruby'], ['pick', 'models/pickaxe.glb', 'Csákány'],
  ['mae', 'models/mae.glb', 'Mae'], ['raider2', 'models/raider2.glb', 'Renegade Raider (szezon)'], ['storm', 'models/stormtrooper.glb', 'Stormtrooper'],
  ['med', 'models/medkit.glb', 'Elsősegély doboz'], ['chug', 'models/chug.glb', 'Chug Jug'], ['bus', 'models/bus.glb', 'Csatabusz'],
];
const sizeOf = o => { o.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(o); return { b, s: b.getSize(new THREE.Vector3()), c: b.getCenter(new THREE.Vector3()) }; };

export function loadAssets(onProgress) {
  const prog = {}; let done = 0;
  const report = (label) => { const tot = FILES.reduce((a, f) => a + (prog[f[0]] || 0), 0) / FILES.length; onProgress && onProgress(tot, label); };
  return Promise.all(FILES.map(([key, url, label]) => new Promise((res, rej) => {
    loader.load(url, gltf => { prog[key] = 1; models[key] = gltf.scene; gltf.scene.userData.clips = gltf.animations || []; report(label); res(); },
      xhr => { if (xhr.total) { prog[key] = xhr.loaded / xhr.total; report(label); } }, err => { console.error('Modell hiba', url, err); rej(err); });
  }))).then(() => { prepare(); });
}

export function tintMats(root, fn) {
  root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.material = Array.isArray(o.material) ? o.material.map(m => fn(m.clone())) : fn(o.material.clone()); } });
  return root;
}
function prepare() {
  // ---- fal: vékony X, magas Y, széles Z -> G x H x T, o=0 esetén X mentén ----
  const w = models.wall; const inner = new THREE.Group(); inner.add(w);
  let { s, c, b } = sizeOf(inner);
  inner.scale.set(T / s.x, H / s.y, G / s.z); ({ b, c } = sizeOf(inner)); inner.position.set(-c.x, -b.min.y, -c.z);
  const protoWall = new THREE.Group(); protoWall.add(inner);
  const variants = {
    wood: root => root,
    brick: root => tintMats(root, m => { if (/^wood/.test(m.name)) m.color.multiply(new THREE.Color(1.0, 0.52, 0.42)); return m; }),
    metal: root => tintMats(root, m => { if (/^wood/.test(m.name)) { m.color.multiply(new THREE.Color(0.55, 0.62, 0.72)); m.metalness = 0.55; m.roughness = 0.45; } return m; }),
  };
  models.wallVariants = {};
  for (const k in variants) { const r = protoWall.clone(true); r.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); models.wallVariants[k] = variants[k](r); }

  // ---- fegyverek: cső +Z felé, fel +Y, középre igazítva ----
  function weapon(src, cfg) {
    const g1 = new THREE.Group(); g1.add(src); if (cfg.upZ) g1.rotation.x = -Math.PI / 2;
    const g2 = new THREE.Group(); g2.add(g1); g2.rotation.y = cfg.muzzle === '+x' ? -Math.PI / 2 : Math.PI / 2;
    const g3 = new THREE.Group(); g3.add(g2);
    let r = sizeOf(g3); g3.scale.setScalar(cfg.len / r.s.z); r = sizeOf(g3); g2.position.sub(r.c.clone().divideScalar(g3.scale.x));
    g3.traverse(o => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; } });
    return g3;
  }
  models.rifleW = weapon(models.rifle, ORIENT.rifle);
  models.shotgunW = weapon(models.shotgun, ORIENT.shotgun);
  // ---- karakter ----
  const ch = new THREE.Group(); ch.add(models.char);
  const co = new THREE.Group(); co.add(ch); ch.rotation.y = ORIENT.char.forward === '+x' ? -Math.PI / 2 : Math.PI / 2;
  let rc = sizeOf(co); co.scale.setScalar(ORIENT.char.height / rc.s.y); rc = sizeOf(co);
  ch.position.set(-rc.c.x / co.scale.x, -rc.b.min.y / co.scale.x, -rc.c.z / co.scale.x);
  co.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  models.charW = co;
  // ---- autó ----
  const cg = new THREE.Group(); cg.add(models.car); cg.rotation.y = ORIENT.car.front === '+z' ? 0 : Math.PI;
  const co2 = new THREE.Group(); co2.add(cg); let r2 = sizeOf(co2); co2.scale.setScalar(ORIENT.car.len / r2.s.z); r2 = sizeOf(co2);
  cg.position.set(-r2.c.x / co2.scale.x, -r2.b.min.y / co2.scale.x, -r2.c.z / co2.scale.x);
  co2.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
  models.carW = co2;
  // ---- Ruby: +Z felé néz, T-pose ----
  { const g = new THREE.Group(); g.add(models.ruby); const o = new THREE.Group(); o.add(g); let r = sizeOf(o); o.scale.setScalar(1.8 / r.s.y); r = sizeOf(o); g.position.set(-r.c.x / o.scale.x, -r.b.min.y / o.scale.x, -r.c.z / o.scale.x); o.traverse(m => { if (m.isMesh) m.castShadow = true; }); models.rubyW = o; }
  // ---- csákány: hosszú tengely -> +Y (a feje felül), 0.95 m ----
  models.pickW = alignLong(models.pick, 0.95);
  // ---- elsősegély, chug: kis tárgyak ----
  models.medW = fitBox(models.med, 0.34); models.chugW = fitBox(models.chug, 0.3);
  // ---- busz ----
  { const g = new THREE.Group(); g.add(models.bus); const o = new THREE.Group(); o.add(g); if (ORIENT.bus.front === '-z') g.rotation.y = Math.PI; let r = sizeOf(o); o.scale.setScalar(ORIENT.bus.len / r.s.z); r = sizeOf(o); g.position.set(-r.c.x / o.scale.x, -r.c.y / o.scale.x, -r.c.z / o.scale.x); o.traverse(m => { if (m.isMesh) m.castShadow = true; }); models.busW = o; }
  models.bake = {};
}
function fitBox(src, size) {
  const g = new THREE.Group(); g.add(src); const o = new THREE.Group(); o.add(g); let r = sizeOf(o); const m = Math.max(r.s.x, r.s.y, r.s.z); o.scale.setScalar(size / m); r = sizeOf(o);
  g.position.set(-r.c.x / o.scale.x, -r.b.min.y / o.scale.x, -r.c.z / o.scale.x); o.traverse(x => { if (x.isMesh) { x.castShadow = true; x.frustumCulled = false; } }); return o;
}
// főtengely (PCA) -> +Y, a vastagabb vég (fej) felül
function alignLong(src, len) {
  const g = new THREE.Group(); g.add(src); g.updateMatrixWorld(true); const pts = [];
  src.traverse(m => { if (m.isMesh) { const p = m.geometry.attributes.position, st = Math.max(1, Math.floor(p.count / 4000)); for (let i = 0; i < p.count; i += st) pts.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld)); } });
  const mean = pts.reduce((a, v) => a.add(v), new THREE.Vector3()).divideScalar(pts.length); let C = [0, 0, 0, 0, 0, 0];
  for (const v of pts) { const x = v.x - mean.x, y = v.y - mean.y, z = v.z - mean.z; C[0] += x * x; C[1] += x * y; C[2] += x * z; C[3] += y * y; C[4] += y * z; C[5] += z * z; }
  let a = new THREE.Vector3(1, 0.7, 0.3).normalize();
  for (let i = 0; i < 40; i++) a.set(C[0] * a.x + C[1] * a.y + C[2] * a.z, C[1] * a.x + C[3] * a.y + C[4] * a.z, C[2] * a.x + C[4] * a.y + C[5] * a.z).normalize();
  let lo = 1e9, hi = -1e9; for (const v of pts) { const t = v.clone().sub(mean).dot(a); lo = Math.min(lo, t); hi = Math.max(hi, t); }
  const spread = (from, to) => { let s = 0, c = 0; for (const v of pts) { const d = v.clone().sub(mean), t = d.dot(a); if (t >= from && t <= to) { s += d.addScaledVector(a, -t).length(); c++; } } return c ? s / c : 0; };
  const L = hi - lo; if (spread(hi - 0.25 * L, hi) < spread(lo, lo + 0.25 * L)) a.negate();
  const q = new THREE.Quaternion().setFromUnitVectors(a, new THREE.Vector3(0, 1, 0)); g.quaternion.copy(q);
  const o = new THREE.Group(); o.add(g); let r = sizeOf(o); o.scale.setScalar(len / r.s.y); r = sizeOf(o);
  g.position.set(-r.c.x / o.scale.x, (-r.b.min.y - 0.17) / o.scale.x, -r.c.z / o.scale.x); o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.frustumCulled = false; } }); return o;
}
// Karakter test (csontozott): 'renegade' | 'ruby' | 'aura'
export function makeRig(which) {
  if (['aura', 'mae', 'raider2', 'storm'].includes(which)) return rigFromAura(models[which]);
  const proto = which === 'ruby' ? models.rubyW : models.charW;
  const b = models.bake[which] || (models.bake[which] = bakeStatic(proto));
  return rigFromBake(b);
}
export function cloneTinted(root, tint, amount) {
  const c = root.clone(true);
  tintMats(c, m => { if (tint !== undefined && m.color) m.color.lerp(new THREE.Color(tint), amount); return m; });
  return c;
}
