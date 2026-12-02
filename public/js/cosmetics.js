import * as THREE from 'three';
import { models, cloneTinted, makeRig, tintMats } from './assets.js';
import { Pose } from './rig.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
const F = window.F2;
const box = (w, h, d, color, emis = 0) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.2, emissive: color, emissiveIntensity: emis }));
const cyl = (rt, rb, h, color, seg = 10) => new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), new THREE.MeshStandardMaterial({ color, roughness: 0.6 }));

function makeHat(idx, tint) {
  const g = new THREE.Group(), c = tint || [0xd83a3a, 0x2d6cdf, 0x3fae43, 0x222226, 0x8a4ad8, 0xf2c230, 0x7b5230, 0xf2f2f2, 0xe0b332, 0xc3c8d0][idx % 10];
  switch (idx % 10) {
    case 0: return null;
    case 1: { const a = cyl(0.2, 0.22, 0.16, c); a.position.y = 0.08; const b = box(0.28, 0.03, 0.22, c); b.position.set(0, 0.02, 0.2); g.add(a, b); break; }
    case 2: { const a = new THREE.Mesh(new THREE.SphereGeometry(0.27, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: c, metalness: 0.6, roughness: 0.3 })); a.position.y = 0.02; g.add(a); break; }
    case 3: { const a = cyl(0.17, 0.2, 0.2, c); a.position.y = 0.12; const b = cyl(0.42, 0.42, 0.025, c, 18); g.add(a, b); break; }
    case 4: { for (let i = 0; i < 5; i++) { const s = cyl(0.0, 0.07, 0.22, c, 4); const a = i / 5 * Math.PI * 2; s.position.set(Math.cos(a) * 0.18, 0.13, Math.sin(a) * 0.18); g.add(s); } const r = cyl(0.2, 0.2, 0.06, c, 14); g.add(r); break; }
    case 5: { const a = cyl(0.21, 0.21, 0.07, c, 14); a.position.y = 0.08; g.add(a); break; }
    case 6: { const a = box(0.55, 0.14, 0.2, c); a.position.y = 0.1; const k = box(0.1, 0.1, 0.04, 0xffffff); k.position.set(0, 0.1, 0.11); g.add(a, k); break; }
    case 7: { const a = cyl(0.23, 0.23, 0.07, c, 14); a.position.y = 0.1; const t = box(0.05, 0.3, 0.05, c); t.position.set(-0.18, 0.0, -0.2); g.add(a, t); break; }
    case 8: { const a = cyl(0.0, 0.22, 0.6, c, 10); a.position.y = 0.3; const b = cyl(0.34, 0.34, 0.03, c, 16); g.add(a, b); break; }
    case 9: { const a = cyl(0.01, 0.01, 0.4, 0xcccccc, 5); a.position.set(0.1, 0.25, 0); const b = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1 })); b.position.set(0.1, 0.47, 0); g.add(a, b); break; }
  }
  return g;
}
function makeBack(shape, tint) {
  const g = new THREE.Group(), c = tint || 0x7a5a3a;
  switch (shape % 5) {
    case 0: { const a = box(0.4, 0.5, 0.2, c); a.position.set(0, 0, 0); const b = box(0.3, 0.2, 0.08, 0x333333); b.position.set(0, -0.05, -0.13); g.add(a, b); break; }
    case 1: { const a = cyl(0.3, 0.3, 0.05, c, 18); a.rotation.x = Math.PI / 2; g.add(a); break; }
    case 2: for (const s of [-1, 1]) { const w = box(0.6, 0.04, 0.35, c, 0.3); w.position.set(s * 0.4, 0.1, -0.05); w.rotation.z = s * -0.4; g.add(w); } break;
    case 3: { const a = cyl(0.08, 0.1, 0.7, c); const n = cyl(0, 0.08, 0.2, 0xffffff); n.position.y = 0.45; g.add(a, n); break; }
    case 4: { const a = box(0.06, 0.9, 0.04, 0xcccccc); a.rotation.z = 0.5; const h = box(0.25, 0.05, 0.05, c); h.position.set(-0.17, -0.34, 0); h.rotation.z = 0.5; g.add(a, h); break; }
  }
  return g;
}
function makePick(shape, tint) {
  const g = new THREE.Group(), c = tint || 0xbfc7d1;
  const handle = cyl(0.025, 0.03, 0.95, 0x6a4a2a, 8); handle.position.y = 0.3; g.add(handle);
  const mat = new THREE.MeshStandardMaterial({ color: c, metalness: 0.8, roughness: 0.3 });
  const add = (w, h, d, x, y, z, rz = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.rotation.z = rz; g.add(m); };
  switch (shape % 4) { case 0: add(0.5, 0.06, 0.07, 0, 0.78, 0); add(0.2, 0.06, 0.07, 0.3, 0.7, 0, -0.6); add(0.2, 0.06, 0.07, -0.3, 0.7, 0, 0.6); break; case 1: add(0.5, 0.05, 0.06, 0.15, 0.78, 0, -0.25); break; case 2: add(0.3, 0.2, 0.2, 0, 0.78, 0); break; case 3: add(0.25, 0.3, 0.05, 0.14, 0.72, 0); break; }
  return g;
}
function makeGlider(tint) {
  const g = new THREE.Group(), c = tint || 0xd83a3a;
  const cp = new THREE.Mesh(new THREE.SphereGeometry(2.4, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2.4), new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, side: THREE.DoubleSide })); cp.position.y = 3.0; cp.scale.set(1, 0.7, 1); g.add(cp);
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, l = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 3.0, 4), new THREE.MeshBasicMaterial({ color: 0xffffff })); l.position.set(Math.cos(a) * 1.15, 1.95, Math.sin(a) * 1.15); l.rotation.set(Math.sin(a) * -0.3, 0, Math.cos(a) * 0.3); g.add(l); }
  return g;
}
function nameSprite(name) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })); sp.scale.set(1.6, 0.4, 1); sp.renderOrder = 10;
  sp.userData.draw = (hp, sh) => { const x = cv.getContext('2d'); x.clearRect(0, 0, 256, 64); x.font = 'bold 26px Arial'; x.textAlign = 'center'; x.fillStyle = '#fff'; x.strokeStyle = '#000'; x.lineWidth = 5; x.strokeText(name, 128, 26); x.fillText(name, 128, 26); x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(28, 38, 200, 12); x.fillStyle = '#4cd24c'; x.fillRect(28, 38, 200 * Math.max(0, hp) / 100, 12); x.fillStyle = '#3fa0ff'; x.fillRect(28, 50, 200 * Math.max(0, sh) / 100, 5); tex.needsUpdate = true; };
  sp.userData.draw(100, 0); return sp;
}


const qx = a => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), a);
const qy = a => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a);
const qz = a => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), a);
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = x => Math.max(0, Math.min(1, x));

export class Avatar {
  constructor(lo, name, local) {
    lo = lo || {}; this.lo = lo; this.local = local;
    const it = id => lo[id] && F.ITEMS[lo[id]];
    const skin = it('skin'), wrap = it('wrap'), hat = it('hat'), back = it('backbling'), pick = it('pickaxe'), glid = it('glider'), chr = it('character');
    this.root = new THREE.Group(); this.pivot = new THREE.Group(); this.rig = new THREE.Group(); this.root.add(this.pivot); this.pivot.add(this.rig);
    const rd = makeRig(chr ? chr.which : 'renegade'); this.armDown = rd.armDown; this.body = rd.root; this.rig.add(this.body);
    if (skin) tintMats(this.body, m => { if (m.color) m.color.lerp(new THREE.Color(skin.tint), 0.5); return m; });
    this.pose = new Pose(this.rig, rd.bones, rd.ctrl, rd.ends); this.mixer = rd.mixer || null; this.ncape = rd.capes || 0; this.statikSpine = !this.pose.j.sp1;
    const hh = hat ? makeHat(hat.hat) : (skin && skin.hat ? makeHat(skin.hat, skin.tint) : null);
    const stat = rd.armDown > 0, jh = this.pose.j.head, js = this.pose.j.spine;
    this.headTop = hh; if (hh) { if (stat && jh) { jh.bone.add(hh); hh.position.set(0, 0.3, 0.02); } else { hh.position.set(0, 1.74, 0.02); this.rig.add(hh); } }
    if (back) { const b = makeBack(back.shape, back.tint); if (stat && js) { js.bone.add(b); b.position.set(0, 0.31, -0.22); } else { b.position.set(0, 1.25, -0.22); this.rig.add(b); } }
    this.glider = makeGlider(glid ? glid.tint : undefined); this.glider.visible = false; this.rig.add(this.glider);
    this.hand = new THREE.Group(); this.hand.position.set(-0.14, 1.25, 0.45); this.rig.add(this.hand);
    this.pick = cloneTinted(models.pickW, pick ? pick.tint : undefined, pick ? 0.55 : 0); this.pick.position.set(0, 0, 0.05); this.pick.rotation.set(Math.PI / 2 - 0.45, 0, 0); this.pick.visible = false; this.hand.add(this.pick);
    const wt = wrap ? wrap.tint : undefined;
    this.rifle = cloneTinted(models.rifleW, wt, wt ? 0.5 : 0); this.shotgun = cloneTinted(models.shotgunW, wt, wt ? 0.5 : 0);
    this.rifle.visible = this.shotgun.visible = false; this.hand.add(this.rifle, this.shotgun);
    this.medkit = models.medW.clone(true); this.medkit.visible = false; this.hand.add(this.medkit);
    this.chug = SkeletonUtils.clone(models.chugW); this.chug.visible = false; this.hand.add(this.chug);
    this.bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.25, 10), new THREE.MeshStandardMaterial({ color: 0x4dd05a, emissive: 0x4dd05a, emissiveIntensity: 0.4 })); this.bottle.visible = false; this.hand.add(this.bottle);
    this.muzzle = new THREE.Object3D(); this.hand.add(this.muzzle);
    this.flashMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.45), new THREE.MeshBasicMaterial({ color: 0xffd070, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); this.flashMesh.visible = false; this.muzzle.add(this.flashMesh);
    this.name = name; if (!local) { this.tag = nameSprite(name || '?'); this.tag.position.set(0, 2.3, 0); this.root.add(this.tag); }
    this.held = null; this.t = Math.random() * 10; this.kick = 0; this.swing = 0; this.flashT = 0; this.emote = -1; this.emT = 0; this.phase = 0; this.sp = 0; this.cK = 0; this.aK = 0; this.hK = 0; this.sw = 0; this.lastHp = -1; this.heldType = null; this.heldKind = 'none'; this.hip = 0;
    this.root.traverse(o => { if (o.isMesh) o.castShadow = true; });
  }
  setHeld(h) {
    if (h === this.held) return; this.held = h;
    this.pick.visible = this.rifle.visible = this.shotgun.visible = this.bottle.visible = this.medkit.visible = this.chug.visible = false; this.heldType = null; this.heldKind = 'none';
    if (h === 'pick') { this.pick.visible = true; this.heldKind = 'pick'; }
    else if (h && F.ITEMS[h]) {
      const it = F.ITEMS[h];
      if (it.cat === 'weapon') { const wt = F.WTYPES[it.wtype]; this.heldType = it.wtype; this.heldKind = 'gun'; const m = wt.model === 'shotgun' ? this.shotgun : this.rifle; m.visible = true; this.muzzle.position.set(0, 0.03, wt.model === 'shotgun' ? 0.5 : 0.55); }
      else if (it.cat === 'consumable') {
        this.heldKind = 'item';
        if (it.cid === 'medkit' || it.cid === 'bandage') this.medkit.visible = true; else if (it.cid === 'chug' || it.cid === 'slurp') this.chug.visible = true;
        else { this.bottle.visible = true; this.bottle.material.color.set(it.kind === 'sh' ? 0x3fa0ff : it.kind === 'both' ? 0xc457ff : it.kind === 'nade' ? 0x44703a : 0x4dd05a); this.bottle.material.emissive.copy(this.bottle.material.color); }
      }
    }
  }
  fire() { this.kick = 1; this.flashT = 0.05; this.flashMesh.visible = true; this.flashMesh.rotation.z = Math.random() * 6; }
  doSwing() { this.swing = 1; }
  muzzleWorld(v) { this.muzzle.getWorldPosition(v); return v; }
  setTag(hp, sh) { if (this.tag && (hp !== this.lastHp || sh !== this.lastSh)) { this.lastHp = hp; this.lastSh = sh; this.tag.userData.draw(hp, sh); } }
  update(dt, st) {
    this.t += dt; const t = this.t, V = THREE.Vector3, J = this.pose.j, gl = st.gl | 0; this.glider.visible = gl === 2;
    if (st.lobby && this.mixer && st.emote < 0) { this.mixer.update(dt); this.tick(dt); return; }
    const moving = st.speed > 0.4 && !gl, air = !gl && !!st.air; this.sp += (Math.min(st.speed, 10) - this.sp) * Math.min(1, dt * 8);
    this.cK += ((st.crouch ? 1 : 0) - this.cK) * Math.min(1, dt * 12);
    const gun = this.heldKind === 'gun', item = this.heldKind === 'item', pickH = this.heldKind === 'pick';
    this.aK += ((gun ? 1 : 0) - this.aK) * Math.min(1, dt * 12); this.hK += (((gun || item || pickH) ? 1 : 0) - this.hK) * Math.min(1, dt * 12);
    const amp = clamp01(this.sp / 7), sprint = clamp01((this.sp - 6.8) / 2.6), omega = 3.2 + this.sp * 1.15; this.phase += dt * omega; const ph = this.phase, pitch = st.pitch || 0;
    this.kick = Math.max(0, this.kick - dt * 9); this.swing = Math.max(0, this.swing - dt * 3.2);
    // ---- kéz-csoport (fegyver / csákány) a karakter terében ----
    const cr = this.cK * 0.3;
    if (this.heldKind === 'gun') { this.hand.position.set(st.ad ? -0.1 : -0.15, 1.3 - cr, 0.5 - this.kick * 0.07); this.hand.rotation.set(-pitch * 0.85 - this.kick * 0.06, 0, 0); }
    else if (this.heldKind === 'pick') { this.hand.position.set(-0.3, 1.1 - cr, 0.32); const sw = this.swing; this.hand.rotation.set(-0.7 - pitch * 0.2 + (sw > 0 ? Math.sin((1 - sw) * Math.PI) * 1.6 : 0), 0, 0); }
    else { this.hand.position.set(-0.04, 1.18 - cr, 0.4); this.hand.rotation.set(0, 0, 0); }
    this.hand.updateMatrix();
    const gripAt = (x, y, z) => new V(x, y, z).applyMatrix4(this.hand.matrix);
    // ---- emote állapot ----
    let em = -1, e = 0; if (st.emote >= 0) { if (this.emote !== st.emote) { this.emote = st.emote; this.emT = 0; } this.emT += dt; e = this.emT; em = st.emote % 10; } else this.emote = -1;
    // ---- lábak: IK, talajon maradó lábfej ----
    const stride = moving ? Math.min(0.6, st.speed / (omega * 0.62)) : 0, lift = 0.1 + 0.18 * amp, feet = {};
    for (const [k, off] of [['P', 0], ['N', Math.PI]]) {
      const en = J['calf' + k].end, z = stride * Math.sin(ph + off), y = moving ? lift * Math.max(0, Math.cos(ph + off)) : 0; let f = new V(en.x, en.y + y, en.z + z);
      if (air) f.add(new V(0, k === 'P' ? 0.38 : 0.14, k === 'P' ? 0.28 : -0.28)); else if (gl === 1) f.add(new V(k === 'P' ? 0.06 : -0.06, 0.12, -0.3)); else if (gl === 2) f.add(new V(0, 0.2, 0.02));
      if (em === 1) f.add(new V(0, 0.35 + 0.15 * Math.abs(Math.sin(e * 6)), 0.1)); else if (em === 6) f.add(new V(0, 0.2 * Math.max(0, Math.sin(e * 9 + off)), 0.45 * Math.sin(e * 9 + off))); else if (em === 4) f.add(new V(0, 0.12 * Math.max(0, Math.sin(e * 8 + off)), 0));
      feet[k] = f;
    }
    const sway = em === 2 ? Math.sin(e * 10) * 0.2 : em === 5 ? Math.sin(e * 5) * 0.25 : em === 4 ? Math.sin(e * 8) * 0.12 : em === 8 ? Math.sin(e * 30) * 0.05 : Math.sin(t * 0.9) * 0.012;
    const hipDy = -(moving ? Math.abs(Math.cos(ph)) * 0.04 * amp : 0) - 0.36 * this.cK - (air ? 0.04 : 0) + (gl ? 0.0 : Math.sin(t * 1.7) * 0.004);
    // ---- törzs: ívelt gerinc, fej szintben ----
    let Lt = 0.04 + 0.2 * sprint + 0.4 * this.cK + this.aK * 0.06 - pitch * 0.25; if (gl === 2) Lt = 0.05; if (em === 7) Lt = 0.3;
    const q = { hips: qz(sway * 0.4), sp1: qx(Lt * 0.15), spine: qx(this.statikSpine ? Lt * 0.8 : Lt * 0.42).multiply(qz(sway * 0.3)), sp3: qx(Lt * 0.72), sp4: qx(Lt * 0.95), neck: qx(Lt * 0.5 - pitch * 0.3), head: qx(Lt * 0.2 - pitch * 0.5) };
    const fl = Math.max(0, Math.sin(ph)), fr = Math.max(0, -Math.sin(ph));
    q.footP = qx(0.35 * fr * moving); q.footN = qx(0.35 * fl * moving);
    q.clavP = qz(0.04 + 0.1 * this.hK); q.clavN = qz(-0.04 - 0.1 * this.hK);
    for (let i = 0; i < this.ncape; i++) q['cape' + i] = qx(0.1 + i * 0.045 + Math.min(10, this.sp) * 0.05 + Math.sin(t * 3 + i * 0.7) * 0.05 + (gl === 1 ? 0.9 : 0));
    // ---- karok: IK a fegyver markolataira, szabadon lendülő kéz egyébként ----
    const ik = { thighP: { target: feet.P, pole: new V(0, 0.2, 1) }, thighN: { target: feet.N, pole: new V(0, 0.2, 1) } };
    for (const [k, sx] of [['P', 1], ['N', -1]]) {
      const S0 = J['arm' + k].pos, L = J['arm' + k].len + J['fore' + k].len, side = k === 'P' ? 0 : Math.PI;
      const swing = moving ? Math.sin(ph + (k === 'P' ? Math.PI : 0)) * (0.3 + 0.55 * amp) : Math.sin(t * 1.5 + side) * 0.03;
      let free = new V(S0.x + sx * 0.1, S0.y - L * 0.9 * Math.cos(swing), S0.z + L * 0.9 * Math.sin(swing) + (sprint > 0.3 ? 0.04 : 0));
      if (air) free = new V(S0.x + sx * 0.55 * L, S0.y + 0.05, S0.z + 0.12); else if (gl === 1) free = new V(S0.x + sx * 0.88 * L, S0.y + 0.1, S0.z); else if (gl === 2) free = new V(S0.x + sx * 0.12, S0.y + L * 0.92, S0.z + 0.08);
      if (em >= 0) {
        const o = Math.sin(e * 8);
        switch (em) {
          case 0: free = k === 'N' ? new V(S0.x - 0.12 + Math.sin(e * 9) * 0.15, S0.y + L * 0.9, S0.z + 0.1) : free; break;
          case 1: free = new V(S0.x + sx * 0.15, S0.y + L * 0.92, S0.z + 0.1); break;
          case 2: free = new V(S0.x + Math.sin(e * 10) * 0.42, S0.y - L * 0.5, S0.z + L * 0.5); break;
          case 3: free = new V(sx * (0.04 + 0.22 * (0.5 + 0.5 * Math.sin(e * 12))), S0.y - 0.15, S0.z + 0.38); break;
          case 4: free = new V(S0.x + sx * 0.15, S0.y + (sx * o > 0 ? L * 0.9 : -L * 0.5), S0.z + 0.15); break;
          case 5: free = new V(S0.x + sx * (0.5 * L + Math.sin(e * 5) * 0.12), S0.y + 0.1 + Math.sin(e * 5 + sx) * 0.1, S0.z); break;
          case 6: free = new V(S0.x + sx * 0.6 * L, S0.y + 0.15, S0.z + 0.05); break;
          case 7: free = new V(sx * 0.12, S0.y - 0.15, S0.z + 0.28); break;
          case 8: free = new V(sx * (0.05 + Math.sin(e * 28) * 0.07), S0.y - 0.2, S0.z + 0.34); break;
          case 9: free = new V(S0.x + sx * (0.6 * L + Math.sin(e * 2) * 0.1), S0.y + 0.05 + Math.sin(e * 2) * 0.12, S0.z); break;
        }
      }
      let target = free, w = 0;
      if (gun) { target = gripAt(...(k === 'N' ? [0.02, -0.1, -0.13] : [0, -0.03, 0.24])); w = this.aK; }
      else if (item) { target = gripAt(sx * -0.05, -0.06, 0.02); w = this.hK; }
      else if (pickH && k === 'N') { target = gripAt(0, 0, 0.0); w = this.hK; }
      if (w > 0 && em < 0) target = free.clone().lerp(target, w);
      if (pickH && k === 'N' && this.swing > 0) { const sp = 1 - this.swing, th = Math.PI * (0.88 - 0.5 * sp); target = new V(S0.x - 0.1, S0.y - L * 0.85 * Math.cos(th), S0.z + L * 0.85 * Math.sin(th)); }
      ik['arm' + k] = { target, pole: new V(sx * 0.8, -1, -0.4) };
    }
    this.pose.apply({ q, ik, hips: new V(sway * 0.5, hipDy, 0), k: 1 - Math.exp(-dt * 26) });
    // ---- teljes test (pivot) ----
    let rx = 0, ry = 0, rz = 0, py = 0, px = 0;
    if (gl === 1) rx = 1.35; else if (gl === 2) rx = 0.08; else py = 0;
    if (em >= 0) switch (em) { case 0: ry = e * 7; break; case 1: py += Math.abs(Math.sin(e * 6)) * 0.5; break; case 4: py += Math.abs(Math.sin(e * 8)) * 0.08; break; case 5: px = Math.sin(e * 5) * 0.3; break; case 6: ry = e * 5; py += Math.abs(Math.sin(e * 5)) * 0.35; break; case 7: rx = Math.min(1.2, e * 1.5) * -1; break; case 9: py += 0.3 + Math.sin(e * 2) * 0.2; ry = e * 2; break; }
    this.pivot.rotation.set(rx, ry, rz); this.pivot.position.set(px, 0.9 + py, 0); this.rig.position.y = -0.9;
    this.tick(dt);
  }
  tick(dt) { if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) this.flashMesh.visible = false; } }
}
