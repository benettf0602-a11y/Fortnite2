// Közös terep- és építés-geometria (szerver + kliens)
(function (root) {
  const G = 4, H = 4, T = 0.3;      // rács: 4m, szint-magasság: 4m, vastagság: 0.3m
  const WORLD = { size: 480, res: 241 };

  function makeTerrain(size, res, data) {
    const cell = size / (res - 1), half = size / 2;
    function h(x, z) {
      const fx = (x + half) / cell, fz = (z + half) / cell;
      if (fx < 0 || fz < 0 || fx >= res - 1 || fz >= res - 1) return -10;
      const ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz;
      const a = data[iz * res + ix], b = data[iz * res + ix + 1], c = data[(iz + 1) * res + ix], d = data[(iz + 1) * res + ix + 1];
      return ((a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz) / 100;
    }
    return { size, res, cell, half, data, h };
  }

  // ---- építőelemek -> AABB-k  [minx,miny,minz,maxx,maxy,maxz,cell] ----
  function baseY(p) { return p.by + p.lvl * H; }
  function bit(mask, i) { return (mask >> i) & 1; }
  function pieceBoxes(p) {
    const out = [], y0 = baseY(p), mask = p.mask | 0;
    if (p.type === 'wall') {
      const along = p.o === 0 ? 'x' : 'z';
      const s = G / 3, hh = H / 3;
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
        const i = r * 3 + c; if (bit(mask, i)) continue;
        if (along === 'x') { const x = p.gx * G + c * s, z = p.gz * G; out.push([x, y0 + r * hh, z - T / 2, x + s, y0 + (r + 1) * hh, z + T / 2, i]); }
        else { const z = p.gz * G + c * s, x = p.gx * G; out.push([x - T / 2, y0 + r * hh, z, x + T / 2, y0 + (r + 1) * hh, z + s, i]); }
      }
    } else if (p.type === 'floor') {
      const s = G / 3;
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
        const i = r * 3 + c; if (bit(mask, i)) continue;
        out.push([p.gx * G + c * s, y0 - T, p.gz * G + r * s, p.gx * G + (c + 1) * s, y0, p.gz * G + (r + 1) * s, i]);
      }
    } else if (p.type === 'roof') {
      const s = G / 3, base = y0 + H;
      const hs = [0.35, 0.8, 0.35, 0.8, 1.4, 0.8, 0.35, 0.8, 0.35];
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
        const i = r * 3 + c; if (bit(mask, i)) continue;
        out.push([p.gx * G + c * s, base - 0.2, p.gz * G + r * s, p.gx * G + (c + 1) * s, base - 0.2 + hs[i], p.gz * G + (r + 1) * s, i]);
      }
    } else if (p.type === 'stair') {
      const N = 8, sl = G / N, sh = H / N;
      for (let i = 0; i < N; i++) {
        const row = Math.floor(i * 3 / N);
        if (bit(mask, row * 3 + 1)) continue;
        const top = y0 + (i + 1) * sh;
        let a = i * sl, b = (i + 1) * sl, x1, x2, z1, z2;
        const X = p.gx * G, Z = p.gz * G;
        if (p.o === 0) { x1 = X + a; x2 = X + b; z1 = Z; z2 = Z + G; }
        else if (p.o === 1) { z1 = Z + a; z2 = Z + b; x1 = X; x2 = X + G; }
        else if (p.o === 2) { x1 = X + G - b; x2 = X + G - a; z1 = Z; z2 = Z + G; }
        else { z1 = Z + G - b; z2 = Z + G - a; x1 = X; x2 = X + G; }
        out.push([x1, y0, z1, x2, top, z2, row * 3 + 1]);
      }
    }
    return out;
  }
  function pieceKey(p) { return `${p.type},${p.gx},${p.gz},${p.lvl},${p.type === 'wall' || p.type === 'stair' ? p.o : 0}`; }
  function pieceCenter(p) {
    const y0 = baseY(p);
    if (p.type === 'wall') return p.o === 0 ? [(p.gx + .5) * G, y0 + H / 2, p.gz * G] : [p.gx * G, y0 + H / 2, (p.gz + .5) * G];
    return [(p.gx + .5) * G, y0 + (p.type === 'floor' ? 0 : H / 2), (p.gz + .5) * G];
  }

  // sugár - AABB (slab). return t vagy -1
  function rayBox(o, d, b, maxT) {
    let tmin = 0, tmax = maxT;
    for (let k = 0; k < 3; k++) {
      const lo = b[k], hi = b[k + 3];
      if (Math.abs(d[k]) < 1e-9) { if (o[k] < lo || o[k] > hi) return -1; }
      else {
        let t1 = (lo - o[k]) / d[k], t2 = (hi - o[k]) / d[k];
        if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
        if (t1 > tmin) tmin = t1; if (t2 < tmax) tmax = t2;
        if (tmin > tmax) return -1;
      }
    }
    return tmin;
  }
  function rayTerrain(terr, o, d, maxT) {
    const step = 1.2; let prev = 0;
    for (let t = 0; t <= maxT; t += step) {
      const x = o[0] + d[0] * t, y = o[1] + d[1] * t, z = o[2] + d[2] * t;
      if (y < Math.max(terr.h(x, z), -0.2)) {
        let lo = prev, hi = t;
        for (let i = 0; i < 6; i++) { const m = (lo + hi) / 2; const yy = o[1] + d[1] * m; if (yy < Math.max(terr.h(o[0] + d[0] * m, o[2] + d[2] * m), -0.2)) hi = m; else lo = m; }
        return hi;
      }
      prev = t;
    }
    return -1;
  }
  const api = { G, H, T, WORLD, makeTerrain, pieceBoxes, pieceKey, pieceCenter, baseY, rayBox, rayTerrain };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.F2W = api;
})(typeof window !== 'undefined' ? window : globalThis);
