import * as THREE from 'three';
const boxG = new THREE.BoxGeometry(1, 1, 1), sphG = new THREE.SphereGeometry(1, 10, 8);
export class FX {
  constructor(scene) {
    this.scene = scene; this.parts = []; this.tracers = []; this.rings = []; this.decals = [];
    this.pool = []; this.flash = new THREE.PointLight(0xffaa44, 0, 30, 2); scene.add(this.flash); this.flashT = 0;
  }
  _mesh(geo, color, additive) {
    let m = this.pool.pop();
    if (!m) { m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true })); }
    m.geometry = geo; m.material.color.set(color); m.material.opacity = 1; m.material.blending = additive ? THREE.AdditiveBlending : THREE.NormalBlending; m.material.depthWrite = !additive; m.material.fog = true;
    m.visible = true; this.scene.add(m); return m;
  }
  _free(m) { this.scene.remove(m); this.pool.push(m); }
  tracer(a, b, color = 0xfff2a0, w = 0.035) {
    const m = this._mesh(boxG, color, true), d = new THREE.Vector3().subVectors(b, a), len = d.length(); if (len < 0.1) { this._free(m); return; }
    m.position.copy(a).addScaledVector(d, 0.5); m.scale.set(w, w, len); m.lookAt(b); this.tracers.push({ m, t: 0, life: 0.09 });
  }
  burst(p, color, n = 8, speed = 4, size = 0.07, life = 0.45, grav = 9, additive = false) {
    for (let i = 0; i < n; i++) {
      const m = this._mesh(boxG, color, additive); m.position.copy(p); m.scale.setScalar(size * (0.6 + Math.random() * 0.8));
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.9 + 0.1, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.4 + Math.random()));
      this.parts.push({ m, v, t: 0, life: life * (0.6 + Math.random() * 0.6), grav, shrink: true });
    }
  }
  trail(p, color) { const m = this._mesh(sphG, color, true); m.position.copy(p); m.scale.setScalar(0.22); this.parts.push({ m, v: new THREE.Vector3(), t: 0, life: 0.7, grav: 0, shrink: true, fade: true }); }
  boom(p, r) {
    const m = this._mesh(sphG, 0xffa030, true); m.position.copy(p); m.scale.setScalar(0.5); this.rings.push({ m, t: 0, life: 0.45, r });
    this.burst(p, 0xff8a1a, 26, 12, 0.22, 0.8, 4, true); this.burst(p, 0x444444, 18, 6, 0.35, 1.2, -1);
    this.flash.position.copy(p); this.flash.intensity = 60; this.flashT = 0.25;
  }
  muzzleLight(p) { this.flash.position.copy(p); this.flash.intensity = 6; this.flashT = 0.05; }
  debris(p, color, n = 10) { this.burst(p, color, n, 5, 0.16, 0.9, 14); }
  leaves(p) { this.burst(p, 0x3fa62a, 8, 3.5, 0.12, 1.0, 5); }
  decal(pos, normal, canvas, size = 1.6) {
    const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
    m.position.copy(pos).addScaledVector(normal, 0.03); m.lookAt(pos.clone().add(normal)); this.scene.add(m); this.decals.push({ m, t: 0 });
  }
  update(dt) {
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i]; p.t += dt; if (p.t >= p.life) { this._free(p.m); this.parts.splice(i, 1); continue; }
      p.v.y -= p.grav * dt; p.m.position.addScaledVector(p.v, dt); const k = 1 - p.t / p.life;
      if (p.fade) p.m.material.opacity = k * 0.8; if (p.shrink) p.m.scale.multiplyScalar(1 - dt * 1.8 * (p.fade ? 1 : 0.4));
    }
    for (let i = this.tracers.length - 1; i >= 0; i--) { const t = this.tracers[i]; t.t += dt; t.m.material.opacity = 1 - t.t / t.life; if (t.t >= t.life) { this._free(t.m); this.tracers.splice(i, 1); } }
    for (let i = this.rings.length - 1; i >= 0; i--) { const t = this.rings[i]; t.t += dt; const k = t.t / t.life; t.m.scale.setScalar(0.5 + t.r * k); t.m.material.opacity = 1 - k; if (k >= 1) { this._free(t.m); this.rings.splice(i, 1); } }
    for (let i = this.decals.length - 1; i >= 0; i--) { const d = this.decals[i]; d.t += dt; if (d.t > 40) { d.m.material.opacity = Math.max(0, 1 - (d.t - 40) / 3); if (d.t > 43) { this.scene.remove(d.m); this.decals.splice(i, 1); } } }
    if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) this.flash.intensity = 0; else this.flash.intensity *= 0.86; }
  }
}
