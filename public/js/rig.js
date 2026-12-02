// Humanoid rig: (1) statikus T-pose modellek automatikus csontozása, (2) az Aura valódi csontvázának hozzárendelése,
// (3) közös Pose-vezérlő: a végtagok szögeit a karakter saját terében adjuk meg (előre = +Z, fel = +Y, balra = +X).
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const NAMES = ['hips', 'spine', 'head', 'thighP', 'thighN', 'calfP', 'calfN', 'armP', 'armN', 'foreP', 'foreN'];
const PARENT = [-1, 0, 1, 0, 0, 3, 4, 1, 1, 7, 8];
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _qq = new THREE.Quaternion();

function segDist(x, y, z, a, b) {
  const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2], l2 = abx * abx + aby * aby + abz * abz || 1e-9;
  let t = ((x - a[0]) * abx + (y - a[1]) * aby + (z - a[2]) * abz) / l2; t = Math.max(0, Math.min(1, t));
  const dx = x - (a[0] + abx * t), dy = y - (a[1] + aby * t), dz = z - (a[2] + abz * t); return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

// proto: Group, +Z felé néz, talp y=0, T-pose (karok ±X), méterben
export function bakeStatic(proto) {
  proto.updateMatrixWorld(true);
  let mesh = null; proto.traverse(o => { if (o.isMesh && !mesh) mesh = o; });
  const g = mesh.geometry.clone(); g.applyMatrix4(mesh.matrixWorld);
  if (g.attributes.skinIndex) { g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight'); }
  g.computeBoundingBox(); const bb = g.boundingBox, h = bb.max.y - bb.min.y, base = bb.min.y;
  const pos = g.attributes.position, n = pos.count;
  let lx = 0, lc = 0, rx = 0, rc = 0, armY = 0, ac = 0, tip = 0;
  for (let i = 0; i < n; i++) { const x = pos.getX(i), y = pos.getY(i) - base; if (y < 0.08 * h) { if (x > 0) { lx += x; lc++; } else { rx += x; rc++; } } if (Math.abs(x) > 0.3 * h) { armY += y; ac++; } tip = Math.max(tip, Math.abs(x)); }
  const legX = Math.max(0.05, ((lc ? lx / lc : 0.1) - (rc ? rx / rc : -0.1)) / 2), aY = (ac ? armY / ac : 0.8 * h) + base;
  const hipY = base + 0.52 * h, kneeY = base + 0.285 * h, neckY = base + 0.8 * h, sx = 0.14 * h, ex = (sx + tip) / 2;
  const P = {
    hips: [0, hipY, 0], spine: [0, hipY, 0], head: [0, neckY, 0], thighP: [legX, hipY, 0], thighN: [-legX, hipY, 0], calfP: [legX, kneeY, 0], calfN: [-legX, kneeY, 0],
    armP: [sx, aY, 0], armN: [-sx, aY, 0], foreP: [ex, aY, 0], foreN: [-ex, aY, 0],
  };
  const SEG = [
    [1, P.hips, [0, neckY, 0]], [2, P.head, [0, bb.max.y, 0]],
    [3, P.thighP, P.calfP], [4, P.thighN, P.calfN], [5, P.calfP, [legX, bb.min.y, 0]], [6, P.calfN, [-legX, bb.min.y, 0]],
    [7, P.armP, P.foreP], [8, P.armN, P.foreN], [9, P.foreP, [tip, aY, 0]], [10, P.foreN, [-tip, aY, 0]],
  ];
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), blend = 0.035 * h;
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), c = [], yy = y - base;
    const add = k => { const s = SEG[k]; c.push([s[0], segDist(x, y, z, s[1], s[2])]); };
    if (yy > 0.46 * h) add(0);
    if (yy > 0.77 * h) add(1);
    if (yy < 0.56 * h) { const near = Math.abs(x) < legX * 0.5; if (x >= 0 || near) { add(2); add(4); } if (x < 0 || near) { add(3); add(5); } }
    if (Math.abs(x) > sx * 0.9 && yy > 0.58 * h) { if (x > 0) { add(6); add(8); } else { add(7); add(9); } }
    if (!c.length) add(0);
    c.sort((a, b) => a[1] - b[1]); const d0 = c[0][1]; let tw = 0; const use = c.slice(0, 4).map(e => { const w = Math.max(0, 1 - (e[1] - d0) / blend); tw += w; return [e[0], w]; });
    for (let k = 0; k < 4; k++) { si[i * 4 + k] = use[k] ? use[k][0] : 0; sw[i * 4 + k] = use[k] ? use[k][1] / tw : 0; }
  }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  const ends = { calfP: [legX, bb.min.y + 0.03, 0], calfN: [-legX, bb.min.y + 0.03, 0], foreP: [tip, aY, 0], foreN: [-tip, aY, 0] };
  return { geometry: g, P, material: mesh.material, height: h, ends };
}
export function rigFromBake(b) {
  const bones = NAMES.map((nm, i) => { const bo = new THREE.Bone(); bo.name = nm; const p = b.P[nm], pp = PARENT[i] >= 0 ? b.P[NAMES[PARENT[i]]] : [0, 0, 0]; bo.position.set(p[0] - pp[0], p[1] - pp[1], p[2] - pp[2]); return bo; });
  bones.forEach((bo, i) => { if (PARENT[i] >= 0) bones[PARENT[i]].add(bo); });
  const mesh = new THREE.SkinnedMesh(b.geometry, b.material); mesh.add(bones[0]); mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones)); mesh.frustumCulled = false; mesh.castShadow = true;
  const root = new THREE.Group(); root.add(mesh);
  const map = {}; NAMES.forEach((nm, i) => map[nm] = bones[i]);
  return { root, bones: map, ctrl: NAMES, ends: b.ends, armDown: 1.28 };
}
// Valódi UE-csontvázas karakterek (Aura, Mae, Raider, Stormtrooper)
export function rigFromAura(src) {
  const obj = SkeletonUtils.clone(src), holder = new THREE.Group(); holder.add(obj); holder.updateMatrixWorld(true);
  const all = {}; obj.traverse(o => {
    if (o.isBone) all[o.name.toLowerCase()] = o;
    if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; const mn = (Array.isArray(o.material) ? o.material.map(m => m.name).join(' ') : (o.material && o.material.name)) || ''; if (/outline|hand_cannon|cannon/i.test(mn)) o.visible = false; }
  });
  const find = re => { for (const k in all) if (re.test(k)) return all[k]; return null; };
  const wp = b => b.getWorldPosition(new THREE.Vector3());
  const footL = find(/^foot_l/), ballL = find(/^ball_l/), head = find(/^head(_|$)/) || find(/^neck_01/);
  if (footL && ballL) { const v = wp(ballL).sub(wp(footL)); const a = Math.atan2(v.x, v.z); holder.rotation.y = -a; holder.updateMatrixWorld(true); }
  const ballY = ballL ? wp(ballL).y : 0, headY = head ? wp(head).y : 1.6;
  const sc = 1.78 / Math.max(0.1, (headY - ballY) * 1.1); holder.scale.setScalar(sc); holder.updateMatrixWorld(true);
  holder.position.y = -(wp(ballL || footL).y - 0.02); holder.updateMatrixWorld(true);
  const pair = re => { const l = find(new RegExp('^' + re + '_l')), r = find(new RegExp('^' + re + '_r')); if (!l || !r) return [l, r]; return wp(l).x > wp(r).x ? [l, r] : [r, l]; };
  const [thP, thN] = pair('thigh'), [caP, caN] = pair('calf'), [ftP, ftN] = pair('foot'), [arP, arN] = pair('upperarm'), [foP, foN] = pair('lowerarm'), [hdP, hdN] = pair('hand'), [clP, clN] = pair('clavicle');
  const map = {};   // sorrend = hierarchia (szülő előbb)
  const put = (k, b) => { if (b) map[k] = b; };
  put('hips', find(/^pelvis/)); put('sp1', find(/^spine_01/)); put('spine', find(/^spine_02/)); put('sp3', find(/^spine_03/)); put('sp4', find(/^spine_04/));
  put('neck', find(/^neck_01/)); put('head', find(/^head(_|$)/)); put('clavP', clP); put('clavN', clN); put('armP', arP); put('armN', arN); put('foreP', foP); put('foreN', foN);
  put('handP', hdP); put('handN', hdN); put('thighP', thP); put('thighN', thN); put('calfP', caP); put('calfN', caN); put('footP', ftP); put('footN', ftN);
  const capes = Object.keys(all).filter(k => /^cape_\d/.test(k) && !/end/.test(k)).sort(); capes.forEach((k, i) => put('cape' + i, all[k]));
  const ctrl = ['hips', 'sp1', 'spine', 'sp3', 'sp4', 'neck', 'head', 'clavP', 'clavN', 'armP', 'armN', 'foreP', 'foreN', 'thighP', 'thighN', 'calfP', 'calfN', 'footP', 'footN'].concat(capes.map((k, i) => 'cape' + i));
  const clips = (src.userData && src.userData.clips) || []; let mixer = null;
  if (clips.length) { mixer = new THREE.AnimationMixer(obj); const act = mixer.clipAction(clips[0]); act.play(); }
  return { root: holder, bones: map, ctrl, ends: {}, armDown: 0, mixer, capes: capes.length };
}

const LOWER = { thighP: 'calfP', thighN: 'calfN', armP: 'foreP', armN: 'foreN' };
const CHILD = { thighP: 'calfP', thighN: 'calfN', calfP: 'footP', calfN: 'footN', armP: 'foreP', armN: 'foreN', foreP: 'handP', foreN: 'handN' };
const _a = new THREE.Quaternion(), _b = new THREE.Quaternion(), _c = new THREE.Quaternion(), _d = new THREE.Quaternion(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3();
export class Pose {
  constructor(refObj, bones, ctrl, ends = {}) {
    this.ref = refObj; this.j = {}; refObj.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(refObj.matrixWorld).invert(), rq = refObj.getWorldQuaternion(new THREE.Quaternion()).invert();
    const rp = b => b.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv);
    for (const nm in bones) {
      const b = bones[nm], pos = rp(b); let end = null; const cn = CHILD[nm];
      if (cn && bones[cn]) end = rp(bones[cn]); else if (ends[nm]) end = new THREE.Vector3(...ends[nm]);
      this.j[nm] = { bone: b, rest: rq.clone().multiply(b.getWorldQuaternion(new THREE.Quaternion())), pos, end, dir: end ? end.clone().sub(pos).normalize() : null, len: end ? end.distanceTo(pos) : 0, local: b.position.clone() };
    }
    this.order = (ctrl || Object.keys(bones)).filter(n => this.j[n]); this.inv = new THREE.Matrix4();
  }
  _set(j, q, k) { const pq = j.bone.parent.getWorldQuaternion(_c).invert(); pq.multiply(q); if (k >= 1) j.bone.quaternion.copy(pq); else j.bone.quaternion.slerp(pq, k); }
  _point(n, dir, rq, k) { const j = this.j[n]; _b.copy(rq).multiply(_d.setFromUnitVectors(j.dir, dir)).multiply(j.rest); this._set(j, _b, k); }
  // spec: { q:{név: Quaternion(abszolút, karakter-térben)}, ik:{thighP:{target,pole}, armP:{...}}, hips: Vector3 eltolás, k: simítás }
  apply(spec) {
    const ref = this.ref, k = spec.k === undefined ? 1 : spec.k; ref.updateMatrixWorld(true); const rq = ref.getWorldQuaternion(_a); this.inv.copy(ref.matrixWorld).invert(); const done = {};
    for (const n of this.order) {
      if (done[n]) continue; const j = this.j[n];
      if (n === 'hips' && spec.hips) { const p = j.bone.parent, pq = p.getWorldQuaternion(_c).invert(), sc = p.getWorldScale(_v2).y || 1; _v.copy(spec.hips).applyQuaternion(pq).divideScalar(sc); j.bone.position.copy(j.local).add(_v); }
      const ik = spec.ik && spec.ik[n], lo = LOWER[n];
      if (ik && lo && j.dir && this.j[lo] && this.j[lo].dir) {
        const jl = this.j[lo], S = j.bone.getWorldPosition(new THREE.Vector3()).applyMatrix4(this.inv), H = ik.target, L1 = j.len, L2 = jl.len;
        const d0 = new THREE.Vector3().subVectors(H, S), dist = Math.max(1e-4, d0.length()), dc = Math.min(Math.max(dist, Math.abs(L1 - L2) + 1e-3), L1 + L2 - 1e-3), dir = d0.divideScalar(dist);
        const a = (L1 * L1 - L2 * L2 + dc * dc) / (2 * dc), h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
        const pole = ik.pole.clone(); pole.addScaledVector(dir, -pole.dot(dir)); if (pole.lengthSq() < 1e-6) pole.set(0, 0, 1); pole.normalize();
        const E = S.clone().addScaledVector(dir, a).addScaledVector(pole, h), Hc = S.clone().addScaledVector(dir, dc);
        this._point(n, E.clone().sub(S).normalize(), rq, k);
        this._point(lo, Hc.clone().sub(E).normalize(), rq, k); done[lo] = true; continue;
      }
      const qa = spec.q && spec.q[n]; _b.copy(rq); if (qa) _b.multiply(qa); _b.multiply(j.rest); this._set(j, _b, k);
    }
  }
}
