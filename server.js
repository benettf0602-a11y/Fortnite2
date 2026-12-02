// Fortnite 2 – szerver (Express + WebSocket). 1v1 szobák, szerver-oldali térkép, szerver-oldali találat/építés/loot.
const express = require('express');
const http = require('http');
const path = require('path');
const os = require('os');
const { WebSocketServer } = require('ws');
const F = require('./shared/items.js');
const W = require('./shared/world.js');
const mapgen = require('./server/mapgen.js');

const PORT = process.env.PORT || 3000;
const app = express();
app.get('/healthz', (req, res) => res.status(200).json({ ok: true, service: 'fortnite-2' }));
app.use('/vendor/three', express.static(path.join(__dirname, 'node_modules/three')));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/shared', express.static(path.join(__dirname, 'shared')));
const server = http.createServer(app);
const wss = new WebSocketServer({ server, maxPayload: 1 << 20 });

const COUNTDOWN = 7;
const rooms = [];
let uid = 1;
const now = () => Date.now() / 1000;
const rnd = (a, b) => a + Math.random() * (b - a);
const send = (ws, o) => { if (ws.readyState === 1) ws.send(JSON.stringify(o)); };
const norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const num = (x, d = 0) => (typeof x === 'number' && isFinite(x) ? x : d);
const vec = (a) => Array.isArray(a) && a.length === 3 && a.every(x => typeof x === 'number' && isFinite(x)) ? a : null;

// ---------------- loot tábla ----------------
const RW = [40, 28, 16, 9, 5, 2];
const weaponItems = F.list.filter(i => i.cat === 'weapon');
const CW = { bandage: 20, medkit: 8, minishield: 14, bigshield: 8, slurp: 5, chug: 2, apple: 8, banana: 8, coconut: 6, mushroom: 6, grenade: 8 };
function wpick(obj) { let t = 0; for (const k in obj) t += obj[k]; let r = Math.random() * t; for (const k in obj) { r -= obj[k]; if (r <= 0) return k; } }
function rollLoot() {
  const r = Math.random();
  if (r < 0.34) {
    const ri = +wpick(Object.fromEntries(RW.map((w, i) => [i, w])));
    const pool = weaponItems.filter(w => w.rarity <= ri && w.rarity >= Math.max(0, ri - 1));
    const it = pool[Math.floor(Math.random() * pool.length)] || weaponItems[0];
    return { it: it.id, q: 1, mag: it.mag };
  }
  if (r < 0.58) { const cid = wpick(CW), c = F.CONSUMABLES[cid]; return { it: 'c_' + cid, q: Math.max(1, Math.ceil(c.stack / (c.stack > 3 ? 3 : 1))) }; }
  if (r < 0.84) { const a = wpick({ light: 4, medium: 4, heavy: 1, shells: 3, rockets: 0.4 }); return { it: 'a_' + a, q: F.AMMO[a].box }; }
  const m = wpick({ wood: 5, brick: 3, metal: 2 }); return { it: 'm_' + m, q: 30 + Math.floor(Math.random() * 3) * 10 };
}

// ---------------- szoba ----------------
function newRoom(code) {
  const room = { id: uid++, players: [], state: 'waiting', map: null, t0: 0, code: code || null };
  rooms.push(room); return room;
}
function setupMatch(room) {
  const seed = (Math.random() * 1e9) | 0;
  const map = mapgen.generate(seed);
  room.map = map; room.terr = map.terr; room.seed = seed;
  room.houseBoxes = []; map.houses.forEach(h => h.boxes.forEach(b => room.houseBoxes.push(b)));
  room.trees = new Map(map.trees.map(t => [t.id, Object.assign({}, t)]));
  room.rocks = new Map(map.rocks.map(t => [t.id, Object.assign({}, t)]));
  room.chests = new Map(map.chests.map(c => [c.id, Object.assign({}, c)]));
  room.cars = map.cars.map(c => Object.assign({}, c, { vx: 0 }));
  room.loot = new Map(); room.lootId = 1;
  for (const l of map.loot) { const r = rollLoot(); const id = room.lootId++; room.loot.set(id, { id, x: l.x, y: l.y, z: l.z, it: r.it, q: r.q, mag: r.mag }); }
  room.builds = new Map(); room.buildKeys = new Map(); room.buildId = 1;
  room.nades = [];
  room.state = 'countdown'; room.t0 = now() + COUNTDOWN;
  // vihar
  const ph = [{ wait: 45, shrink: 55, r: 140, dmg: 1 }, { wait: 30, shrink: 40, r: 75, dmg: 2 }, { wait: 25, shrink: 30, r: 32, dmg: 4 }, { wait: 20, shrink: 25, r: 6, dmg: 8 }];
  room.storm = { cur: { x: 0, z: 0, r: 340 }, tgt: null, i: -1, mode: 'wait', end: room.t0 + 35, phases: ph, from: null, shrinkStart: 0, dmg: 0 };
  nextStorm(room, true);
  const spawns = [[-260, -70, 1.2], [-258, -68, 1.2]];
  room.players.forEach((p, i) => {
    Object.assign(p, { x: spawns[i][0], y: 215, z: spawns[i][1], yaw: spawns[i][2], pitch: -0.2, hp: 100, sh: 0, alive: true,
      slots: [null, null, null, null, null], ammo: { light: 0, medium: 0, heavy: 0, shells: 0, rockets: 0 }, mats: { wood: 150, brick: 100, metal: 50 },
      sel: 0, rl: null, use: null, lastShot: 0, lastHarv: 0, em: -1, gl: 1, cr: 0, car: null, ad: 0, bm: null, kills: 0, lastRun: 0 });
  });
  const players = room.players.map(p => ({ id: p.id, name: p.name, lo: p.lo, x: p.x, y: p.y, z: p.z, yaw: p.yaw }));
  room.players.forEach(p => send(p.ws, {
    t: 'start', you: p.id, players, t0: COUNTDOWN, pois: map.pois,
    map: { seed, size: map.size, res: map.res, b64: map.b64, houses: map.houses.map(h => ({ x: h.x, z: h.z, y: h.y, col: h.col, boxes: h.boxes.map(b => b.map(v => Math.round(v * 100) / 100)) })), trees: map.trees, rocks: map.rocks, chests: map.chests, cars: map.cars, palette: map.palette },
    loot: [...room.loot.values()],
  }));
  room.players.forEach(p => sendMe(p));
}
function nextStorm(room, first) {
  const s = room.storm; s.i++;
  const ph = s.phases[s.i]; if (!ph) { s.tgt = null; return; }
  const maxOff = Math.max(0, s.cur.r - ph.r) * 0.8, a = Math.random() * 6.28, d = Math.random() * maxOff;
  s.tgt = { x: s.cur.x + Math.cos(a) * d, z: s.cur.z + Math.sin(a) * d, r: ph.r };
  s.mode = 'wait'; s.end = (first ? room.t0 + ph.wait : now() + ph.wait); s.from = null; s.dmg = Math.max(1, s.i === 0 ? 1 : s.phases[s.i - 1].dmg);
}
function stormTick(room, t) {
  const s = room.storm; if (!s.tgt) return;
  if (s.mode === 'wait' && t >= s.end) { s.mode = 'shrink'; s.from = Object.assign({}, s.cur); s.shrinkStart = t; s.end = t + s.phases[s.i].shrink; s.dmg = s.phases[s.i].dmg; }
  if (s.mode === 'shrink') {
    const k = Math.min(1, (t - s.shrinkStart) / s.phases[s.i].shrink);
    s.cur = { x: s.from.x + (s.tgt.x - s.from.x) * k, z: s.from.z + (s.tgt.z - s.from.z) * k, r: s.from.r + (s.tgt.r - s.from.r) * k };
    if (k >= 1) nextStorm(room);
  }
}

function broadcast(room, o, except) { const s = JSON.stringify(o); room.players.forEach(p => { if (p !== except && p.ws.readyState === 1) p.ws.send(s); }); }
function sendMe(p) {
  send(p.ws, { t: 'me', hp: Math.round(p.hp), sh: Math.round(p.sh), slots: p.slots, ammo: p.ammo, mats: p.mats, sel: p.sel,
    rl: p.rl ? { dur: p.rl.dur } : null, use: p.use ? { cid: p.use.cid, dur: p.use.dur } : null, kills: p.kills });
}
const slotItem = p => (p.sel > 0 && p.slots[p.sel - 1]) ? F.ITEMS[p.slots[p.sel - 1].it] : null;

// ---------------- sebzés / halál ----------------
function damagePlayer(room, v, amt, killer, how, dir) {
  if (!v.alive || room.state !== 'live') return false;
  amt = Math.max(0, amt);
  const toSh = Math.min(v.sh, amt); v.sh -= toSh; v.hp -= (amt - toSh);
  if (v.use && amt > 0) { /* sebzés nem szakítja meg */ }
  if (v.hp <= 0) { v.hp = 0; killPlayer(room, v, killer, how); sendMe(v); return true; }
  sendMe(v); if (dir) send(v.ws, { t: 'dmg', d: dir });
  return false;
}
function dropAt(room, x, y, z, entry) { const id = room.lootId++; const l = Object.assign({ id, x, y, z }, entry); room.loot.set(id, l); broadcast(room, { t: 'l+', l }); }
function killPlayer(room, v, killer, how) {
  v.alive = false;
  if (killer && killer !== v) killer.kills++;
  v.slots.forEach(s => { if (s) dropAt(room, v.x + rnd(-1, 1), v.y + 0.5, v.z + rnd(-1, 1), { it: s.it, q: s.q, mag: s.mag }); });
  for (const k in v.ammo) if (v.ammo[k] > 0) dropAt(room, v.x + rnd(-1.5, 1.5), v.y + 0.5, v.z + rnd(-1.5, 1.5), { it: 'a_' + k, q: v.ammo[k] });
  for (const k in v.mats) if (v.mats[k] > 0) dropAt(room, v.x + rnd(-1.5, 1.5), v.y + 0.5, v.z + rnd(-1.5, 1.5), { it: 'm_' + k, q: v.mats[k] });
  if (v.car !== null) { const c = room.cars[v.car]; if (c) c.driver = null; v.car = null; }
  broadcast(room, { t: 'kill', v: v.id, k: killer ? killer.id : null, how, vn: v.name, kn: killer ? killer.name : null });
  const alive = room.players.filter(p => p.alive);
  if (alive.length <= 1) endMatch(room, alive[0] || null);
}
function endMatch(room, winner) {
  if (room.state === 'over') return;
  room.state = 'over';
  broadcast(room, { t: 'end', w: winner ? winner.id : null, wn: winner ? winner.name : null, stats: room.players.map(q => ({ id: q.id, name: q.name, kills: q.kills | 0 })) });
  setTimeout(() => { const i = rooms.indexOf(room); if (i >= 0) rooms.splice(i, 1); room.players.forEach(p => { p.room = null; }); }, 1000);
}

// ---------------- építés: sérülés ----------------
function hurtPiece(room, pc, amt) {
  pc.hp -= amt;
  if (pc.hp <= 0) removePiece(room, pc); else broadcast(room, { t: 'b~', id: pc.id, hp: Math.round(pc.hp) });
}
function removePiece(room, pc) {
  room.builds.delete(pc.id); room.buildKeys.delete(W.pieceKey(pc)); broadcast(room, { t: 'b-', id: pc.id });
}

// ---------------- sugár-tesztek ----------------
function capsuleHit(o, d, p, maxT) {
  const h = p.cr ? 1.2 : 1.8, r = 0.42, x = p.x, z = p.z, y0 = p.y;
  // fej-gömb
  const hc = [x, y0 + h - 0.2, z], hr = 0.24;
  let head = -1, body = -1;
  { const oc = [o[0] - hc[0], o[1] - hc[1], o[2] - hc[2]]; const b = oc[0] * d[0] + oc[1] * d[1] + oc[2] * d[2]; const c = oc[0] ** 2 + oc[1] ** 2 + oc[2] ** 2 - hr * hr; const disc = b * b - c; if (disc >= 0) { const t = -b - Math.sqrt(disc); if (t >= 0 && t <= maxT) head = t; } }
  // test a törzsre: függőleges henger
  { const ox = o[0] - x, oz = o[2] - z, a = d[0] * d[0] + d[2] * d[2]; const b = ox * d[0] + oz * d[2], c = ox * ox + oz * oz - r * r; const disc = b * b - a * c;
    if (a > 1e-8 && disc >= 0) { const t = (-b - Math.sqrt(disc)) / a; const yy = o[1] + d[1] * t; if (t >= 0 && t <= maxT && yy >= y0 && yy <= y0 + h) body = t; } }
  if (head >= 0 && (body < 0 || head <= body + 0.3)) return { t: head, head: true };
  if (body >= 0) return { t: body, head: false };
  return null;
}
function castRay(room, shooter, o, d, maxT, opts) {
  let best = { t: maxT, kind: null };
  const tt = W.rayTerrain(room.terr, o, d, best.t); if (tt >= 0 && tt < best.t) best = { t: tt, kind: 'terrain' };
  for (const b of room.houseBoxes) { const t = W.rayBox(o, d, b, best.t); if (t >= 0 && t < best.t) best = { t, kind: 'house' }; }
  for (const pc of room.builds.values()) for (const b of W.pieceBoxes(pc)) { const t = W.rayBox(o, d, b, best.t); if (t >= 0 && t < best.t) best = { t, kind: 'build', pc }; }
  for (const tr of room.trees.values()) { const t = W.rayBox(o, d, [tr.x - 0.45, tr.y, tr.z - 0.45, tr.x + 0.45, tr.y + 7 * tr.s, tr.z + 0.45], best.t); if (t >= 0 && t < best.t) best = { t, kind: 'tree', tr }; }
  for (const rk of room.rocks.values()) { const s = rk.s * 1.2; const t = W.rayBox(o, d, [rk.x - s, rk.y, rk.z - s, rk.x + s, rk.y + s * 1.4, rk.z + s], best.t); if (t >= 0 && t < best.t) best = { t, kind: 'rock', rk }; }
  for (const p of room.players) { if (p === shooter || !p.alive || (opts && opts.skipPlayers)) continue; const h = capsuleHit(o, d, p, best.t); if (h && h.t < best.t) best = { t: h.t, kind: 'player', p, head: h.head }; }
  return best;
}
function explode(room, pos, radius, dmg, owner, pdmg) {
  broadcast(room, { t: 'boom', p: pos, r: radius });
  for (const p of room.players) {
    if (!p.alive) continue;
    const dd = Math.hypot(p.x - pos[0], p.y + 0.9 - pos[1], p.z - pos[2]); if (dd > radius) continue;
    let a = (pdmg || dmg) * (1 - dd / radius * 0.7); if (p === owner) a *= 0.5;
    damagePlayer(room, p, a, owner, 'explosion', null);
  }
  for (const pc of [...room.builds.values()]) {
    const c = W.pieceCenter(pc); const dd = Math.hypot(c[0] - pos[0], c[1] - pos[1], c[2] - pos[2]); if (dd > radius + 2) continue;
    hurtPiece(room, pc, dmg * 2.2 * (1 - Math.min(1, dd / (radius + 2)) * 0.6));
  }
}
function spreadDir(d, deg) {
  if (deg <= 0.001) return d;
  const up = Math.abs(d[1]) > 0.99 ? [1, 0, 0] : [0, 1, 0];
  let r = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]]; r = norm(r);
  const u = [r[1] * d[2] - r[2] * d[1], r[2] * d[0] - r[0] * d[2], r[0] * d[1] - r[1] * d[0]];
  const ang = Math.random() * 6.283, rad = Math.sqrt(Math.random()) * deg * Math.PI / 180;
  const a = Math.tan(rad) * Math.cos(ang), b = Math.tan(rad) * Math.sin(ang);
  return norm([d[0] + r[0] * a + u[0] * b, d[1] + r[1] * a + u[1] * b, d[2] + r[2] * a + u[2] * b]);
}

// ---------------- üzenetek ----------------
function addToInventory(room, p, l) {
  const it = F.ITEMS[l.it]; if (!it) return false;
  if (it.cat === 'ammo') { p.ammo[it.aid] = Math.min(999, p.ammo[it.aid] + l.q); return true; }
  if (it.cat === 'material') { p.mats[it.mid] = Math.min(999, p.mats[it.mid] + l.q); return true; }
  if (it.cat === 'consumable') {
    const st = F.CONSUMABLES[it.cid].stack;
    for (const s of p.slots) if (s && s.it === l.it && s.q < st) { const add = Math.min(st - s.q, l.q); s.q += add; l.q -= add; if (l.q <= 0) return true; }
    const ei = p.slots.indexOf(null); if (ei >= 0) { p.slots[ei] = { it: l.it, q: Math.min(l.q, st) }; return true; }
    return l.q <= 0;
  }
  const ei = p.slots.indexOf(null);
  if (ei >= 0) { p.slots[ei] = { it: l.it, q: 1, mag: l.mag != null ? l.mag : it.mag }; return true; }
  const si = p.sel > 0 ? p.sel - 1 : 0, old = p.slots[si];
  p.slots[si] = { it: l.it, q: 1, mag: l.mag != null ? l.mag : it.mag };
  if (old) dropAt(room, p.x, p.y + 0.4, p.z, { it: old.it, q: old.q, mag: old.mag });
  p.rl = null; return true;
}
function handle(p, m) {
  const room = p.room; if (!room) return;
  if (m.t === 'leave') { leave(p); return; }
  if (room.state !== 'live' && room.state !== 'countdown') return;
  if (!p.alive) return;
  const t = now();
  switch (m.t) {
    case 's': {
      if (room.state !== 'live') return;
      const pos = vec(m.p); if (!pos) return;
      const dx = pos[0] - p.x, dz = pos[2] - p.z, dy = pos[1] - p.y;
      const maxMove = 120 * 0.2; // védelem: túl nagy ugrás
      if (Math.hypot(dx, dz) > maxMove + 20 || Math.abs(dy) > 140) { send(p.ws, { t: 'tp', p: [p.x, p.y, p.z] }); return; }
      p.x = pos[0]; p.y = pos[1]; p.z = pos[2]; p.yaw = num(m.yaw); p.pitch = num(m.pitch);
      p.em = m.em | 0; p.gl = m.gl | 0; p.cr = m.cr ? 1 : 0; p.ad = m.ad ? 1 : 0; p.bm = typeof m.bm === 'string' ? m.bm.slice(0, 8) : null; p.mv = num(m.mv);
      if (m.car !== undefined && m.car !== null && room.cars[m.car] && room.cars[m.car].driver === p.id && m.cs) {
        const c = room.cars[m.car], cs = m.cs; if (vec(cs.slice(0, 3))) { const sp = Math.hypot(cs[0] - c.x, cs[2] - c.z) / 0.05; c.x = cs[0]; c.y = cs[1]; c.z = cs[2]; c.yaw = num(cs[3]); c.sp = sp; }
      }
      break;
    }
    case 'sel': {
      const i = m.i | 0; if (i < 0 || i > 5 || i === p.sel) return;
      p.sel = i; p.rl = null; p.use = null; sendMe(p); break;
    }
    case 'reload': {
      const s = slotItem(p); if (!s || s.cat !== 'weapon' || p.rl) return;
      const wt = F.WTYPES[s.wtype], sl = p.slots[p.sel - 1];
      if (sl.mag >= s.mag || p.ammo[wt.ammo] <= 0) return;
      p.use = null; const dur = s.reload; p.rl = { end: t + dur, dur, slot: p.sel - 1 }; sendMe(p); break;
    }
    case 'shoot': {
      const s = slotItem(p); if (!s || s.cat !== 'weapon' || p.rl) return;
      const wt = F.WTYPES[s.wtype], sl = p.slots[p.sel - 1];
      if (t - p.lastShot < 60 / s.rpm * 0.85) return;
      if (sl.mag <= 0) { send(p.ws, { t: 'empty' }); return; }
      const o = vec(m.o), d0 = vec(m.d); if (!o || !d0) return;
      if (Math.hypot(o[0] - p.x, o[1] - p.y - 1.5, o[2] - p.z) > 8) return;
      p.lastShot = t; sl.mag--; p.use = null;
      const sm = Math.max(0.3, Math.min(3, num(m.sm, 1)));
      const dir0 = norm(d0), pellets = wt.pellets, ends = [];
      let totalDmg = 0, headHit = false, hitP = null;
      for (let i = 0; i < pellets; i++) {
        const d = spreadDir(dir0, s.spread * sm);
        const hit = castRay(room, p, o, d, wt.range + 30);
        const end = [o[0] + d[0] * hit.t, o[1] + d[1] * hit.t, o[2] + d[2] * hit.t];
        ends.push(end);
        const fall = pellets > 1 ? Math.max(0.3, 1 - hit.t / wt.range) : (hit.t > wt.range ? 0.6 : 1);
        if (hit.kind === 'player') {
          const dm = s.dmg * fall * (hit.head ? wt.head : 1); totalDmg += dm; if (hit.head) headHit = true; hitP = hit.p;
        } else if (hit.kind === 'build') hurtPiece(room, hit.pc, s.dmg * (pellets > 1 ? 1.1 : 0.55) * fall);
        else if (wt.explosive && hit.kind) { /* robbanás lent */ }
      }
      if (wt.explosive) { const e = ends[0], hh = castRay(room, p, o, dir0, wt.range + 30); const pos = [o[0] + dir0[0] * hh.t, o[1] + dir0[1] * hh.t, o[2] + dir0[2] * hh.t]; explode(room, pos, wt.explosive, s.dmg, p, s.dmg); }
      else if (hitP) {
        const dead = damagePlayer(room, hitP, totalDmg, p, 'weapon', [dir0[0], dir0[2]]);
        send(p.ws, { t: 'hit', dmg: Math.round(totalDmg), head: headHit, kill: dead });
      }
      broadcast(room, { t: 'shot', p: p.id, o, e: ends.slice(0, 12), w: s.wtype, hit: !!hitP });
      sendMe(p); break;
    }
    case 'pickup': {
      const l = room.loot.get(m.id | 0); if (!l) return;
      if (Math.hypot(l.x - p.x, l.y - p.y - 0.5, l.z - p.z) > 4.5) return;
      const was = l.q; if (addToInventory(room, p, l)) { room.loot.delete(l.id); broadcast(room, { t: 'l-', id: l.id }); } else if (l.q !== was) broadcast(room, { t: 'lq', id: l.id, q: l.q });
      sendMe(p); break;
    }
    case 'drop': {
      const i = m.i | 0; const s = p.slots[i]; if (!s) return;
      const dir = [Math.sin(p.yaw), Math.cos(p.yaw)];
      dropAt(room, p.x - dir[0] * 1.2, p.y + 0.8, p.z - dir[1] * 1.2, { it: s.it, q: s.q, mag: s.mag }); p.slots[i] = null; if (p.sel === i + 1) { p.rl = null; p.use = null; } sendMe(p); break;
    }
    case 'use': {
      const s = slotItem(p); if (!s || s.cat !== 'consumable' || p.use) return;
      const c = F.CONSUMABLES[s.cid];
      if (c.kind === 'nade') return;
      if ((c.kind === 'hp' && p.hp >= c.max) || (c.kind === 'sh' && p.sh >= c.max) || (c.kind === 'both' && p.hp >= 100 && p.sh >= 100)) return;
      p.rl = null; p.use = { cid: s.cid, end: t + c.time, dur: c.time, slot: p.sel - 1 }; sendMe(p); break;
    }
    case 'cancel': { if (p.use || p.rl) { p.use = null; p.rl = null; sendMe(p); } break; }
    case 'throw': {
      const s = slotItem(p); if (!s || s.cid !== 'grenade') return;
      const o = vec(m.o), d = vec(m.d); if (!o || !d) return;
      const sl = p.slots[p.sel - 1]; sl.q--; if (sl.q <= 0) { p.slots[p.sel - 1] = null; p.sel = 0; }
      const dn = norm(d); room.nades.push({ x: o[0], y: o[1], z: o[2], vx: dn[0] * 20, vy: dn[1] * 20 + 4, vz: dn[2] * 20, t: 0, owner: p.id });
      sendMe(p); break;
    }
    case 'chest': {
      const c = room.chests.get(m.id); if (!c || c.open) return;
      if (Math.hypot(c.x - p.x, c.z - p.z) > 4 || Math.abs(c.y - p.y) > 3.5) return;
      c.open = true; broadcast(room, { t: 'ch', id: c.id });
      for (let i = 0; i < 3; i++) { const r = rollLoot(); dropAt(room, c.x + rnd(-1.2, 1.2), c.y + 0.6, c.z + rnd(-1.2, 1.2), r); }
      const r2 = rollLoot(); const a = wpick({ light: 3, medium: 3, shells: 2, heavy: 1 }); dropAt(room, c.x, c.y + 0.6, c.z, { it: 'a_' + a, q: F.AMMO[a].box * 2 });
      break;
    }
    case 'harvest': {
      if (p.sel !== 0 || t - p.lastHarv < 0.5) return; p.lastHarv = t;
      const o = vec(m.o), d = vec(m.d); if (!o || !d) return;
      const dn = norm(d), hit = castRay(room, p, o, dn, 4.2);
      if (hit.kind === 'player') { const dead = damagePlayer(room, hit.p, 20, p, 'pickaxe', [dn[0], dn[2]]); send(p.ws, { t: 'hit', dmg: 20, head: false, kill: dead }); }
      const crit = Math.random() < 0.45, amt = crit ? 20 : 9;
      if (hit.kind === 'tree') { p.mats.wood = Math.min(999, p.mats.wood + amt); hit.tr.hp -= 45; send(p.ws, { t: 'harv', k: 'tree', id: hit.tr.id, n: amt, crit }); if (hit.tr.hp <= 0) { room.trees.delete(hit.tr.id); broadcast(room, { t: 'tree-', id: hit.tr.id }); } else broadcast(room, { t: 'treehit', id: hit.tr.id }); }
      else if (hit.kind === 'rock') { p.mats.brick = Math.min(999, p.mats.brick + amt); hit.rk.hp -= 60; send(p.ws, { t: 'harv', k: 'rock', id: hit.rk.id, n: amt, crit }); if (hit.rk.hp <= 0) { room.rocks.delete(hit.rk.id); broadcast(room, { t: 'rock-', id: hit.rk.id }); } }
      else if (hit.kind === 'build') { const mt = hit.pc.mat; p.mats[mt] = Math.min(999, p.mats[mt] + (crit ? 12 : 6)); send(p.ws, { t: 'harv', k: mt, n: crit ? 12 : 6, crit }); hurtPiece(room, hit.pc, 50); }
      send(p.ws, { t: 'swing' }); sendMe(p); break;
    }
    case 'build': {
      const type = m.type; if (!['wall', 'floor', 'stair', 'roof'].includes(type)) return;
      const mat = F.MATS[m.mat] ? m.mat : 'wood'; if (p.mats[mat] < 10) return;
      const pc = { type, gx: m.gx | 0, gz: m.gz | 0, lvl: m.lvl | 0, o: (m.o | 0) & 3, by: Math.round(num(m.by) * 100) / 100 };
      if (type === 'wall') pc.o = pc.o & 1;
      if (Math.abs(pc.gx) > 70 || Math.abs(pc.gz) > 70 || Math.abs(pc.lvl) > 40 || pc.by < -30 || pc.by > 70) return;
      const c = W.pieceCenter(Object.assign({ mask: 0 }, pc));
      if (Math.hypot(c[0] - p.x, c[2] - p.z) > 16 || Math.abs(c[1] - p.y) > 22) return;
      const key = W.pieceKey(pc); if (room.buildKeys.has(key)) return;
      p.mats[mat] -= 10; p.use = null; p.rl = null;
      if (t - (p.lastBuildT || 0) < 0.05) return; p.lastBuildT = t;
      const mx = F.MATS[mat].hp; Object.assign(pc, { id: room.buildId++, mat, mask: 0, hpMax: mx, hp: mx * 0.33, born: t, owner: p.id });
      room.builds.set(pc.id, pc); room.buildKeys.set(key, pc.id);
      broadcast(room, { t: 'b+', p: pcOut(pc) }); sendMe(p); break;
    }
    case 'edit': {
      const pc = room.builds.get(m.id | 0); if (!pc || pc.owner !== p.id) return;
      const c = W.pieceCenter(pc); if (Math.hypot(c[0] - p.x, c[2] - p.z) > 18) return;
      const mask = (m.mask | 0) & 511;
      if (mask === 511) { removePiece(room, pc); return; }
      pc.mask = mask; broadcast(room, { t: 'b~', id: pc.id, mask }); break;
    }
    case 'car': {
      const c = room.cars[m.id | 0]; if (!c) return;
      if (m.enter) { if (c.driver !== null || Math.hypot(c.x - p.x, c.z - p.z) > 5) return; c.driver = p.id; p.car = c.id; }
      else if (c.driver === p.id) { c.driver = null; p.car = null; }
      broadcast(room, { t: 'carev', id: c.id, d: c.driver }); break;
    }
    case 'emote': { broadcast(room, { t: 'emote', p: p.id, i: m.i | 0 }, p); break; }
  }
}
function pcOut(pc) { return { id: pc.id, type: pc.type, mat: pc.mat, gx: pc.gx, gz: pc.gz, lvl: pc.lvl, o: pc.o, by: pc.by, mask: pc.mask, hp: Math.round(pc.hp), hpMax: pc.hpMax, owner: pc.owner }; }

// ---------------- fő ciklus ----------------
let tickN = 0;
setInterval(() => {
  const t = now(); tickN++;
  for (const room of [...rooms]) {
    if (room.state === 'countdown' && t >= room.t0) { room.state = 'live'; broadcast(room, { t: 'go' }); }
    if (room.state !== 'live') continue;
    stormTick(room, t);
    // építés növekedés
    for (const pc of room.builds.values()) { const k = Math.min(1, (t - pc.born) / F.MATS[pc.mat].buildTime); if (k < 1) pc.hp = Math.max(pc.hp, pc.hpMax * (0.33 + 0.67 * k)); else if (!pc.full) { pc.full = true; pc.hp = Math.max(pc.hp, Math.min(pc.hpMax, pc.hp)); } }
    for (const p of room.players) {
      if (!p.alive) continue;
      if (p.rl && t >= p.rl.end) {
        const sl = p.slots[p.rl.slot]; if (sl) { const it = F.ITEMS[sl.it], wt = F.WTYPES[it.wtype]; const take = Math.min(it.mag - sl.mag, p.ammo[wt.ammo]); sl.mag += take; p.ammo[wt.ammo] -= take; }
        p.rl = null; sendMe(p);
      }
      if (p.use && t >= p.use.end) {
        const c = F.CONSUMABLES[p.use.cid], sl = p.slots[p.use.slot];
        if (sl) {
          if (c.heal) p.hp = Math.min(c.kind === 'both' ? 100 : c.max, p.hp + c.heal);
          if (c.shield) p.sh = Math.min(c.kind === 'both' ? 100 : c.max, p.sh + c.shield);
          sl.q--; if (sl.q <= 0) { p.slots[p.use.slot] = null; p.sel = 0; }
        }
        p.use = null; sendMe(p);
      }
      // auto felvétel: lőszer / anyag
      for (const l of room.loot.values()) {
        const it = F.ITEMS[l.it]; if (!it || (it.cat !== 'ammo' && it.cat !== 'material')) continue;
        if (Math.abs(l.x - p.x) < 2.2 && Math.abs(l.z - p.z) < 2.2 && Math.abs(l.y - p.y - 0.5) < 3) { addToInventory(room, p, l); room.loot.delete(l.id); broadcast(room, { t: 'l-', id: l.id }); sendMe(p); }
      }
      // autó elütés
      for (const c of room.cars) if (c.driver !== null && c.driver !== p.id && (c.sp || 0) > 9 && t - (c.lastRun || 0) > 1 && Math.hypot(c.x - p.x, c.z - p.z) < 2.6 && Math.abs(c.y - p.y) < 2.5) { c.lastRun = t; damagePlayer(room, p, Math.min(80, c.sp * 4), room.players.find(q => q.id === c.driver), 'car', null); }
    }
    // gránátok
    for (let i = room.nades.length - 1; i >= 0; i--) {
      const n = room.nades[i]; const dt = 0.05; n.t += dt;
      n.vy -= 22 * dt; const nx = n.x + n.vx * dt, ny = n.y + n.vy * dt, nz = n.z + n.vz * dt;
      const gh = room.terr.h(nx, nz);
      let blocked = ny < gh + 0.15;
      if (!blocked) { const pt = [nx, ny, nz]; blocked = room.houseBoxes.some(b => pt[0] > b[0] && pt[0] < b[3] && pt[1] > b[1] && pt[1] < b[4] && pt[2] > b[2] && pt[2] < b[5]); if (!blocked) for (const pc of room.builds.values()) { if (blocked) break; for (const b of W.pieceBoxes(pc)) if (pt[0] > b[0] && pt[0] < b[3] && pt[1] > b[1] && pt[1] < b[4] && pt[2] > b[2] && pt[2] < b[5]) { blocked = true; break; } } }
      if (blocked) { n.vx *= -0.2; n.vz *= -0.2; n.vy = Math.abs(n.vy) * 0.25; if (ny < gh + 0.15) n.y = gh + 0.15; } else { n.x = nx; n.y = ny; n.z = nz; }
      if (n.t >= 2.6) { room.nades.splice(i, 1); explode(room, [n.x, n.y, n.z], 5, 100, room.players.find(q => q.id === n.owner), 100); }
    }
    // vihar sebzés
    if (tickN % 20 === 0) {
      const s = room.storm;
      for (const p of room.players) if (p.alive && Math.hypot(p.x - s.cur.x, p.z - s.cur.z) > s.cur.r) damagePlayer(room, p, s.dmg || 1, null, 'storm', null);
      broadcast(room, { t: 'storm', cx: s.cur.x, cz: s.cur.z, r: s.cur.r, tx: s.tgt ? s.tgt.x : s.cur.x, tz: s.tgt ? s.tgt.z : s.cur.z, tr: s.tgt ? s.tgt.r : s.cur.r, mode: s.mode, left: Math.max(0, s.end - t), ph: s.i + 1, dmg: s.dmg || 1 });
    }
    // pillanatkép
    const ps = room.players.map(p => ({ id: p.id, p: [p.x, p.y, p.z], yaw: p.yaw, pitch: p.pitch, em: p.em, gl: p.gl, cr: p.cr, ad: p.ad, bm: p.bm, mv: p.mv, h: p.sel === 0 ? 'pick' : (p.slots[p.sel - 1] ? p.slots[p.sel - 1].it : null), hp: Math.round(p.hp), sh: Math.round(p.sh), al: p.alive ? 1 : 0, car: p.car, use: p.use ? 1 : 0, rl: p.rl ? 1 : 0 }));
    broadcast(room, { t: 'snap', ps, cars: room.cars.map(c => ({ id: c.id, p: [c.x, c.y, c.z], yaw: c.yaw, d: c.driver })) });
  }
}, 50);

// ---------------- kapcsolatok ----------------
function leave(p) {
  const room = p.room; if (!room) return;
  p.room = null;
  const i = room.players.indexOf(p); if (i >= 0) room.players.splice(i, 1);
  if (room.state === 'live' || room.state === 'countdown') {
    const other = room.players[0];
    if (other) { broadcast(room, { t: 'end', w: other.id, wn: other.name, left: true }); room.state = 'over'; }
  }
  if (!room.players.length || room.state === 'over' || room.state === 'waiting') { const k = rooms.indexOf(room); if (k >= 0) rooms.splice(k, 1); }
}
wss.on('connection', ws => {
  const p = { id: uid++, ws, name: 'Játékos', lo: {}, room: null };
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    const sec = Math.floor(Date.now() / 1000); if (p.rs !== sec) { p.rs = sec; p.rc = 0; } if (++p.rc > 160) return;
    if (m.t === 'ping') { send(ws, { t: 'pong', ts: m.ts, n: wss.clients.size }); return; }
    if (m.t === 'join') {
      if (p.room) leave(p);
      p.name = String(m.name || 'Játékos').slice(0, 16); p.lo = (m.lo && typeof m.lo === 'object') ? m.lo : {};
      for (const k in p.lo) if (typeof p.lo[k] !== 'string' || !F.ITEMS[p.lo[k]]) delete p.lo[k];
      const code = typeof m.code === 'string' && /^[A-Za-z0-9]{3,8}$/.test(m.code) ? m.code.toUpperCase() : null;
      let room = rooms.find(r => r.state === 'waiting' && r.players.length < 2 && (r.code || null) === code) || newRoom(code);
      room.players.push(p); p.room = room;
      room.players.forEach(q => send(q.ws, { t: 'wait', n: room.players.length, code: room.code, names: room.players.map(x => x.name) }));
      if (room.players.length === 2) setupMatch(room);
      return;
    }
    handle(p, m);
  });
  ws.isAlive = true; ws.on('pong', () => { ws.isAlive = true; });
  ws.on('close', () => leave(p));
  ws.on('error', () => {});
  send(ws, { t: 'hello', id: p.id });
});
setInterval(() => { wss.clients.forEach(ws => { if (ws.isAlive === false) return ws.terminate(); ws.isAlive = false; try { ws.ping(); } catch {} }); }, 15000);
setInterval(() => { const waiting = rooms.filter(r => r.state === 'waiting').length; wss.clients.forEach(ws => send(ws, { t: 'online', n: wss.clients.size, waiting })); }, 4000);
server.listen(PORT, () => {
  console.log(`\n  FORTNITE 2 szerver fut:  http://localhost:${PORT}`);
  for (const l of Object.values(os.networkInterfaces()).flat()) if (l && l.family === 'IPv4' && !l.internal) console.log(`  LAN-on:                  http://${l.address}:${PORT}`);
  console.log('  1v1-hez nyiss meg két böngésző-ablakot (vagy hívd a barátodat).\n');
});
module.exports = { server, app, PORT };
