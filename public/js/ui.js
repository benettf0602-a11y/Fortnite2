const F = window.F2;
const $ = id => document.getElementById(id);
const CATN = { character: 'Karakter', skin: 'Kinézet', pickaxe: 'Csákány', glider: 'Siklóernyő', backbling: 'Hátdísz', emote: 'Emote', wrap: 'Fegyverfólia', contrail: 'Csóva', spray: 'Graffiti', banner: 'Zászló', hitmark: 'Találatjelző', hat: 'Fejfedő' };
export const loadout = JSON.parse(localStorage.getItem('f2lo') || '{}');
const hexs = n => '#' + n.toString(16).padStart(6, '0');

// ---------- profil (szint, XP, napi kihívások) ----------
const today = () => new Date().toISOString().slice(0, 10);
const CHL = [
  { id: 'kills', t: 'Szerezz {n} kill-t', goals: [2, 3, 5], xp: 500 }, { id: 'wins', t: 'Nyerj {n} meccset', goals: [1], xp: 800 },
  { id: 'games', t: 'Játssz le {n} meccset', goals: [2, 3], xp: 400 }, { id: 'builds', t: 'Építs {n} elemet', goals: [60, 100, 150], xp: 500 },
  { id: 'harvest', t: 'Gyűjts {n} anyagot', goals: [200, 300], xp: 500 }, { id: 'head', t: 'Fejlövés: {n} db', goals: [2, 3], xp: 600 },
];
function loadProf() {
  let p = JSON.parse(localStorage.getItem('f2prof') || 'null') || { xp: 0, kills: 0, wins: 0, games: 0, vb: 0, best: 0, streak: 0, day: '', ch: [] };
  if (p.day !== today()) { let seed = [...today()].reduce((a, c) => a + c.charCodeAt(0), 0); const pool = CHL.slice(); p.ch = []; for (let i = 0; i < 3; i++) { const c = pool.splice(seed % pool.length, 1)[0]; seed = (seed * 7 + 3); p.ch.push({ id: c.id, goal: c.goals[seed % c.goals.length], prog: 0, xp: c.xp, t: c.t }); } p.day = today(); }
  return p;
}
export const prof = loadProf(); const saveProf = () => localStorage.setItem('f2prof', JSON.stringify(prof));
export function addProgress(stats) {   // {kills, win, builds, harvest, head}
  prof.games++; prof.kills += stats.kills | 0; prof.wins += stats.win ? 1 : 0; prof.streak = stats.win ? prof.streak + 1 : 0; prof.best = Math.max(prof.best, prof.streak);
  let xp = 100 + (stats.kills | 0) * 150 + (stats.win ? 500 : 0), vb = (stats.kills | 0) * 25 + (stats.win ? 100 : 20);
  const add = { kills: stats.kills | 0, wins: stats.win ? 1 : 0, games: 1, builds: stats.builds | 0, harvest: stats.harvest | 0, head: stats.head | 0 };
  for (const c of prof.ch) if (c.prog < c.goal) { c.prog = Math.min(c.goal, c.prog + (add[c.id] || 0)); if (c.prog >= c.goal) { xp += c.xp; vb += 50; } }
  prof.xp += xp; prof.vb += vb; saveProf(); return { xp, vb };
}

// ---------- ikonok (canvas -> dataURL) ----------
const iconCache = {};
export function iconFor(id) {
  if (iconCache[id]) return iconCache[id]; const it = F.ITEMS[id]; const cv = document.createElement('canvas'); cv.width = cv.height = 96; const x = cv.getContext('2d');
  x.lineJoin = 'round'; x.lineCap = 'round';
  const rar = it ? F.RARITY[it.rarity || 0].color : '#999';
  const box = (a, b, w, h, c) => { x.fillStyle = c; x.fillRect(a, b, w, h); };
  const dark = '#20242c', mid = '#4a515e';
  x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 4; x.shadowOffsetY = 2;
  if (id === 'pick') { x.strokeStyle = '#8b6a45'; x.lineWidth = 7; x.beginPath(); x.moveTo(30, 80); x.lineTo(62, 22); x.stroke(); x.strokeStyle = '#c9d3df'; x.lineWidth = 8; x.beginPath(); x.arc(58, 36, 26, Math.PI * 1.12, Math.PI * 1.88); x.stroke(); }
  else if (it && it.cat === 'weapon') {
    const t = it.wtype; x.fillStyle = mid; x.strokeStyle = dark; x.lineWidth = 3;
    if (t === 'pistol' || t === 'deagle') { box(22, 36, 52, 14, mid); box(30, 48, 14, 28, dark); box(64, 38, 18, 8, dark); }
    else if (t === 'pump' || t === 'tac') { box(10, 38, 78, 9, mid); box(24, 48, 40, 9, '#6b4a2a'); box(60, 44, 24, 14, dark); box(6, 40, 20, 18, '#6b4a2a'); }
    else if (t === 'sniper') { box(8, 40, 82, 7, mid); box(34, 28, 30, 8, dark); box(4, 38, 24, 18, '#3a3f4a'); box(46, 46, 8, 18, dark); }
    else if (t === 'rocket') { box(8, 34, 80, 20, '#5a6a4a'); box(68, 28, 14, 32, dark); box(30, 54, 10, 18, dark); }
    else if (t === 'smg') { box(18, 38, 56, 12, mid); box(66, 40, 18, 7, dark); box(34, 50, 10, 24, dark); box(10, 40, 14, 10, dark); }
    else { box(6, 38, 80, 10, mid); box(40, 48, 12, 28, dark); box(62, 36, 22, 7, dark); box(4, 36, 24, 18, '#3a3f4a'); box(44, 26, 24, 8, dark); }
    x.fillStyle = rar; x.globalAlpha = .9; x.fillRect(20, 84, 56, 4); x.globalAlpha = 1;
  } else if (it && it.cat === 'consumable') {
    const c = it.cid; x.shadowBlur = 5;
    if (c === 'medkit') { box(18, 30, 60, 40, '#f4f4f4'); box(40, 36, 16, 28, '#d83030'); box(30, 44, 36, 12, '#d83030'); box(34, 24, 28, 8, '#cfcfcf'); }
    else if (c === 'bandage') { box(24, 38, 48, 22, '#f2ecd8'); box(24, 44, 48, 6, '#d83030'); }
    else if (c === 'chug' || c === 'slurp') { x.fillStyle = c === 'chug' ? '#b44cff' : '#44d6a0'; x.beginPath(); x.ellipse(48, 52, 24, 28, 0, 0, 7); x.fill(); box(40, 14, 16, 12, '#ddd'); }
    else if (c === 'grenade') { x.fillStyle = '#4c6a3a'; x.beginPath(); x.arc(48, 54, 24, 0, 7); x.fill(); box(42, 22, 12, 10, '#bbb'); }
    else { const col = it.kind === 'sh' ? '#3fa0ff' : '#58d048'; x.fillStyle = col; x.beginPath(); x.arc(48, 56, 20, 0, 7); x.fill(); box(43, 22, 10, 14, '#eee'); }
  } else if (it && it.cat === 'ammo') { box(26, 32, 44, 34, hexs(parseInt(F.AMMO[it.aid].color.slice(1), 16))); box(26, 44, 44, 6, '#0006'); }
  return iconCache[id] = cv.toDataURL();
}
const SVG = {
  wood: '<svg viewBox="0 0 40 40"><rect x="6" y="12" width="28" height="9" rx="4" fill="#c58b4e" stroke="#7b4f26" stroke-width="2"/><rect x="9" y="22" width="26" height="9" rx="4" fill="#b5793d" stroke="#7b4f26" stroke-width="2"/></svg>',
  brick: '<svg viewBox="0 0 40 40"><rect x="5" y="9" width="30" height="22" fill="#c4553b" stroke="#7a2d1c" stroke-width="2"/><path d="M5 20h30M16 9v11M26 20v11" stroke="#7a2d1c" stroke-width="2"/></svg>',
  metal: '<svg viewBox="0 0 40 40"><path d="M6 28l6-14h22l-4 14z" fill="#b9c3cf" stroke="#5c6672" stroke-width="2"/><path d="M12 14l-2 14" stroke="#5c6672" stroke-width="2"/></svg>',
  wall: '<svg viewBox="0 0 40 40"><path d="M12 6l16 3v26l-16-3z" fill="#9fdcff88" stroke="#bfeaff" stroke-width="2"/></svg>',
  floor: '<svg viewBox="0 0 40 40"><path d="M6 20l14-8 16 8-14 9z" fill="#9fdcff88" stroke="#bfeaff" stroke-width="2"/></svg>',
  stair: '<svg viewBox="0 0 40 40"><path d="M6 32h8v-8h8v-8h8V8h6v24z" fill="#9fdcff88" stroke="#bfeaff" stroke-width="2"/></svg>',
  roof: '<svg viewBox="0 0 40 40"><path d="M20 6l16 24H4z" fill="#9fdcff88" stroke="#bfeaff" stroke-width="2"/></svg>',
  trap: '<svg viewBox="0 0 40 40"><rect x="8" y="8" width="24" height="24" fill="none" stroke="#bfeaff55" stroke-width="2" stroke-dasharray="4 3"/></svg>',
  bullets: '<svg viewBox="0 0 36 30" fill="#fff"><rect x="2" y="6" width="7" height="20" rx="2"/><rect x="12" y="6" width="7" height="20" rx="2"/><rect x="22" y="6" width="7" height="20" rx="2"/></svg>',
};
const BUILD = [['wall', 'F1', 'Z'], ['floor', 'F2', 'X'], ['stair', 'F3', 'C'], ['roof', 'F4', 'V'], ['trap', 'F5', '']];

export const UI = {
  $, loadout, prof, onLoadout: null, onTab: null, editing: false,
  zoom() { const z = Math.min(innerWidth / 1920, innerHeight / 1080); document.documentElement.style.setProperty('--z', Math.max(0.5, z)); },
  // ---------- LOBBI ----------
  initMenu(handlers) {
    this.zoom(); addEventListener('resize', () => this.zoom());
    $('name').value = localStorage.getItem('f2name') || 'Játékos' + Math.floor(Math.random() * 900 + 100);
    $('lnm').textContent = $('name').value; $('name').addEventListener('input', () => $('lnm').textContent = $('name').value || 'Játékos');
    const nav = $('nav'), TABS = [['lobby', 'LOBBI'], ['locker', 'RAKTÁR'], ['chall', 'KIHÍVÁSOK'], ['shop', 'BOLT'], ['career', 'KARRIER']];
    let cur = 'lobby', lcat = F.cats[0];
    const panel = $('tabpanel');
    const save = () => localStorage.setItem('f2lo', JSON.stringify(loadout));
    const drawNav = () => { nav.innerHTML = ''; TABS.forEach(([k, n]) => { const d = document.createElement('div'); d.textContent = n; if (k === cur) d.className = 'on'; d.onclick = () => { cur = k; drawNav(); drawPanel(); this.onTab && this.onTab(k); }; nav.appendChild(d); }); };
    const card = (it, eq, click) => { const d = document.createElement('div'); d.className = 'card' + (eq ? ' eq' : ''); d.style.setProperty('--c', F.RARITY[it.rarity].color); d.style.setProperty('--t', it.tint !== undefined ? hexs(it.tint) : '#5560c8'); d.innerHTML = `<i></i><span>${it.name}</span><em>${F.RARITY[it.rarity].name}</em>`; d.onclick = click; return d; };
    const drawPanel = () => {
      panel.style.display = cur === 'lobby' ? 'none' : 'block'; panel.innerHTML = ''; $('season').style.display = $('lname').style.display = cur === 'lobby' ? '' : 'none';
      if (cur === 'locker') {
        panel.innerHTML = `<h2 class="fn">Raktár <span style="font-size:13px;opacity:.7">(${F.list.length} tárgy a játékban)</span></h2><div id="tabs"></div><div id="grid"></div>`;
        const tabs = $('tabs'), g = $('grid');
        F.cats.forEach(c => { const d = document.createElement('div'); d.textContent = CATN[c]; if (c === lcat) d.className = 'on'; d.onclick = () => { lcat = c; drawPanel(); }; tabs.appendChild(d); });
        const none = document.createElement('div'); none.className = 'card' + (!loadout[lcat] ? ' eq' : ''); none.style.setProperty('--c', '#777'); none.innerHTML = '<span>Alap</span><em>nincs kiválasztva</em>'; none.onclick = () => { delete loadout[lcat]; save(); drawPanel(); this.onLoadout && this.onLoadout(lcat, null); }; g.appendChild(none);
        F.list.filter(i => i.cat === lcat).forEach(it => g.appendChild(card(it, loadout[lcat] === it.id, () => { loadout[lcat] = it.id; save(); drawPanel(); this.onLoadout && this.onLoadout(lcat, it); })));
      } else if (cur === 'chall') {
        panel.innerHTML = '<h2 class="fn">Napi kihívások</h2>';
        prof.ch.forEach(c => { const d = document.createElement('div'); d.className = 'chl'; d.style.fontSize = '18px'; d.innerHTML = `<div class="r"><span>${c.t.replace('{n}', c.goal)}</span><span class="xp">+${c.xp} XP</span></div><div class="bar2"><div style="width:${c.prog / c.goal * 100}%"></div></div><div style="font-size:12px;opacity:.7;margin-top:4px">${c.prog} / ${c.goal}${c.prog >= c.goal ? ' ✔ kész' : ''}</div>`; panel.appendChild(d); });
        panel.insertAdjacentHTML('beforeend', '<div style="margin-top:16px;opacity:.7">A kihívások minden nap újak. A meccs végén kapod meg az XP-t és a V-Buckot.</div>');
      } else if (cur === 'shop') {
        panel.innerHTML = '<h2 class="fn">Napi bolt</h2><div style="opacity:.75;margin-bottom:10px">Ebben a verzióban minden ingyen felvehető – kattints a próbához / felvételhez.</div><div id="grid"></div>';
        let seed = [...today()].reduce((a, c) => a + c.charCodeAt(0) * 31, 7); const pool = F.list.filter(i => F.cats.includes(i.cat) && i.cat !== 'character'); const g = $('grid');
        for (let k = 0; k < 8; k++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; const it = pool[seed % pool.length]; const d = card(it, loadout[it.cat] === it.id, () => { loadout[it.cat] = it.id; save(); drawPanel(); this.onLoadout && this.onLoadout(it.cat, it); }); d.insertAdjacentHTML('beforeend', `<em style="color:#8fd7ff">${[0, 300, 800, 1200, 1500, 2000][it.rarity]} V-Buck · ${CATN[it.cat]}</em>`); g.appendChild(d); }
      } else if (cur === 'career') {
        const kd = prof.games ? (prof.kills / Math.max(1, prof.games - prof.wins)).toFixed(2) : '0.00';
        panel.innerHTML = `<h2 class="fn">Karrier</h2><div class="stat"><div><b>${prof.games}</b>Meccs</div><div><b>${prof.wins}</b>Győzelem</div><div><b>${prof.kills}</b>Kill</div><div><b>${kd}</b>K/D</div><div><b>${prof.best}</b>Leghosszabb sorozat</div><div><b>${Math.floor(prof.xp / 500) + 1}</b>Szint</div></div>`;
      }
    };
    drawNav(); drawPanel(); this.refreshProfile();
    // mód váltó (nyilvános / privát)
    this.mode = 'pub';
    document.querySelectorAll('#modetoggle div').forEach(d => d.onclick = () => { this.mode = d.dataset.m; document.querySelectorAll('#modetoggle div').forEach(x => x.classList.toggle('on', x === d)); $('codebox').style.display = this.mode === 'priv' ? 'block' : 'none'; if (this.mode === 'priv' && !$('code').value) $('code').value = Math.random().toString(36).slice(2, 7).toUpperCase(); });
    $('friend').onclick = () => document.querySelector('#modetoggle div[data-m="priv"]').click();
    $('bhelp').onclick = () => $('help').style.display = 'flex'; $('help').onclick = () => $('help').style.display = 'none';
    $('bemote').onclick = () => { cur = 'locker'; lcat = 'emote'; drawNav(); drawPanel(); };
    $('bnews').onclick = () => { cur = 'chall'; drawNav(); drawPanel(); };
  },
  matchCode() { return this.mode === 'priv' ? ($('code').value || '').trim().toUpperCase() : ''; },
  refreshProfile() { const lvl = Math.floor(prof.xp / 500) + 1, cur = prof.xp % 500; $('lvl').textContent = lvl; $('xpb').style.width = cur / 5 + '%'; $('xpt').textContent = `${cur} / 500 XP`; $('tier').textContent = lvl + '. fok'; $('vb').textContent = prof.vb.toLocaleString('hu-HU');
    $('dailylist').innerHTML = prof.ch.map(c => `<div class="chl"><div class="r"><span>${c.t.replace('{n}', c.goal)}</span><span class="xp">${c.prog >= c.goal ? '✔' : c.prog + ' / ' + c.goal}</span></div><div class="bar2"><div style="width:${c.prog / c.goal * 100}%"></div></div></div>`).join(''); },
  online(n, waiting) { $('onl').textContent = `Online: ${n}`; $('gtxt').textContent = `${n} játékos a szerveren · ${waiting} szoba vár ellenfélre`; },
  hud(on) { $('hud').style.display = on ? 'block' : 'none'; $('sqname').textContent = $('name').value || 'Játékos'; },
  net(ping, n) { $('netinfo').textContent = `${ping} ms · ${n} online`; },
  me(m) {
    $('hpb').style.width = m.hp + '%'; $('hpn').textContent = m.hp; $('shb').style.width = m.sh + '%'; $('shn').textContent = m.sh; $('tKills').textContent = m.kills | 0; $('sqbar').style.width = m.hp + '%';
  },
  hotbar(m, buildType, matSel) {
    const hb = $('hotbar'); hb.innerHTML = '';
    for (let i = 0; i < 6; i++) {
      const s = i === 0 ? null : m.slots[i - 1]; const w = document.createElement('div'); w.className = 'sw'; const d = document.createElement('div');
      const sel = m.sel === i && !buildType; let c = '#555', q = '', img = '';
      if (i === 0) { img = iconFor('pick'); c = '#9aa'; } else if (s) { const it = F.ITEMS[s.it]; c = F.RARITY[it.rarity || 0].color; img = iconFor(s.it); q = it.cat === 'weapon' ? s.mag : (s.q > 1 ? s.q : ''); }
      d.className = 'slot' + (sel ? ' sel' : '') + (i > 0 && !s ? ' empty' : ''); d.style.setProperty('--c', c);
      d.innerHTML = (img ? `<img src="${img}">` : '') + (q !== '' ? `<div class="q">${q}</div>` : ''); w.appendChild(d); w.insertAdjacentHTML('beforeend', `<div class="k">${i + 1}</div>`); hb.appendChild(w);
    }
    const mt = $('mats'); mt.innerHTML = ''; ['wood', 'brick', 'metal'].forEach((k, i) => { mt.insertAdjacentHTML('beforeend', `<div class="m${i === matSel && buildType ? ' sel' : ''}">${SVG[k]}${m.mats[k]}</div>`); });
    $('qkey').style.opacity = buildType ? 1 : 0.55;
    $('bpieces').innerHTML = BUILD.map(([k, f, z]) => `<div class="bp2${buildType === k ? ' sel' : ''}">${f}<div class="bi">${SVG[k]}</div></div>`).join('');
    const it = m.sel > 0 && m.slots[m.sel - 1] ? F.ITEMS[m.slots[m.sel - 1].it] : null, a = $('ammo');
    if (it && it.cat === 'weapon' && !buildType) { const wt = F.WTYPES[it.wtype]; a.innerHTML = `<b>${m.slots[m.sel - 1].mag}</b><i>|</i><span class="res">${m.ammo[wt.ammo]}</span>${SVG.bullets}`; } else a.innerHTML = '';
  },
  prompt(t, color) { const p = $('prompt'); if (!t) { p.style.display = 'none'; return; } p.style.display = 'block'; p.innerHTML = t; if (color) p.style.borderBottom = '4px solid ' + color; },
  cast(f, label) { const c = $('cast'); if (f === null) { c.style.display = 'none'; return; } c.style.display = 'block'; $('castt').textContent = label; $('casti').style.width = Math.min(100, f * 100) + '%'; },
  feed(t) { const d = document.createElement('div'); d.textContent = t; $('feed').appendChild(d); setTimeout(() => d.remove(), 6000); },
  banner(t, ms = 2200) { const b = $('banner'); b.textContent = t; b.style.opacity = t ? 1 : 0; clearTimeout(this._bt); this._bt = setTimeout(() => b.style.opacity = 0, ms); },
  hit(head, kill, col) { const h = $('hitm'); h.style.setProperty('--hc', kill ? '#ff3b3b' : head ? '#ffd23a' : (col !== undefined ? hexs(col) : '#fff')); h.style.opacity = 1; clearTimeout(this._ht); this._ht = setTimeout(() => h.style.opacity = 0, 140); },
  dnum(n, head) { const d = document.createElement('div'); d.textContent = n; d.style.left = (50 + Math.random() * 6) + '%'; d.style.top = '44%'; d.style.color = head ? '#ffd23a' : '#fff'; d.style.setProperty('--dx', (Math.random() * 60 - 30) + 'px'); $('dnums').appendChild(d); setTimeout(() => d.remove(), 1000); },
  hurt(ang) { const f = $('flash'); f.style.opacity = 1; setTimeout(() => f.style.opacity = 0, 220); if (ang !== undefined) { const a = $('dmgarrow'); a.style.transform = `rotate(${ang}rad)`; a.style.opacity = 1; setTimeout(() => a.style.opacity = 0, 900); } },
  storm(inside, txt) { $('stormfx').style.opacity = inside ? 0 : 1; $('tStorm').textContent = txt.split(' ').pop(); },
  scope(on) { $('scope').style.display = on ? 'block' : 'none'; $('crosshair').style.display = on ? 'none' : 'block'; },
  // ---------- iránytű (Chapter 1 stílus: nagy betűk, fokok) ----------
  compass(deg) {
    const cv = $('compass'), x = cv.getContext('2d'), W = cv.width, H = cv.height, ppd = 9; x.clearRect(0, 0, W, H);
    const L = { 0: 'É', 45: 'ÉK', 90: 'K', 135: 'DK', 180: 'D', 225: 'DNY', 270: 'NY', 315: 'ÉNY' };
    x.textAlign = 'center'; x.shadowColor = 'rgba(0,0,0,.7)'; x.shadowBlur = 6;
    for (let a = Math.floor(deg - 100); a <= deg + 100; a++) {
      const v = ((a % 360) + 360) % 360; if (v % 15 !== 0) continue; const px = W / 2 + (a - deg) * ppd; const al = Math.max(0, 1 - Math.abs(px - W / 2) / (W / 2.15)); x.globalAlpha = al;
      if (L[v] !== undefined) { const big = v % 90 === 0; x.fillStyle = '#fff'; x.font = `${big ? 'bold 64px' : '600 50px'} "Segoe UI",Arial`; x.fillText(L[v], px, 66); }
      else { x.fillStyle = '#fff'; x.font = '600 32px "Segoe UI",Arial'; x.fillText(String(v), px, 84); x.fillRect(px - 1, 100, 2, 14); }
    }
    x.globalAlpha = 1; x.fillStyle = '#fff'; x.beginPath(); x.moveTo(W / 2 - 14, 2); x.lineTo(W / 2 + 14, 2); x.lineTo(W / 2, 28); x.fill();
  },
  // ---------- térkép: helyi (zoomolt, északi irány) vagy teljes ----------
  minimap(world, map, p, yaw, storm, big) {
    const cv = big ? $('bigc') : $('mini'), x = cv.getContext('2d'), S = cv.width, half = map.size / 2;
    const R = big ? half : 105, k = S / (2 * R), cx = big ? S / 2 - 0 : S / 2, ox = big ? 0 : cx - (p.x + half) * k, oz = big ? 0 : S / 2 - (p.z + half) * k;
    x.fillStyle = '#2a86bd'; x.fillRect(0, 0, S, S); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    if (big) x.drawImage(world.minimap, 0, 0, S, S); else x.drawImage(world.minimap, ox, oz, map.size * k, map.size * k);
    const px = v => (big ? (v + half) * k : ox + (v + half) * k), pz = v => (big ? (v + half) * k : oz + (v + half) * k);
    if (storm) { x.save(); x.beginPath(); x.rect(0, 0, S, S); x.arc(px(storm.cx), pz(storm.cz), storm.r * k, 0, 7, true); x.fillStyle = 'rgba(140,50,235,.42)'; x.fill('evenodd'); x.restore(); x.strokeStyle = '#fff'; x.lineWidth = 2; x.beginPath(); x.arc(px(storm.tx), pz(storm.tz), storm.tr * k, 0, 7); x.stroke(); }
    if (big) { x.fillStyle = '#fff'; x.font = 'bold 15px Arial'; x.textAlign = 'center'; x.strokeStyle = '#000'; x.lineWidth = 3; for (const o of map.pois) { x.strokeText(o.name, px(o.x), pz(o.z)); x.fillText(o.name, px(o.x), pz(o.z)); } }
    x.save(); x.translate(px(p.x), pz(p.z)); x.rotate(Math.PI - yaw); x.fillStyle = '#6ef0e0'; x.strokeStyle = '#06323a'; x.lineWidth = 2; x.beginPath(); x.moveTo(0, -11); x.lineTo(8, 9); x.lineTo(0, 4); x.lineTo(-8, 9); x.closePath(); x.fill(); x.stroke(); x.restore();
  },
  // ---------- szerkesztő (élő előnézettel a világban) ----------
  edit(mask, type, onOk, onLive) {
    const el = $('edit'), g = $('egrid'); let m = mask | 0, drag = null; el.style.display = 'flex';
    const draw = () => { g.innerHTML = ''; for (let r = 2; r >= 0; r--) for (let c = 0; c < 3; c++) { const i = r * 3 + c, d = document.createElement('div'); if ((m >> i) & 1) d.className = 'off'; if (type === 'stair' && c !== 1) d.className += ' dis'; const set = v => { m = v ? m | (1 << i) : m & ~(1 << i); onLive && onLive(m); draw(); };
      d.onmousedown = e => { if (d.classList.contains('dis')) return; drag = !((m >> i) & 1); set(drag); e.preventDefault(); }; d.onmouseenter = () => { if (drag === null || d.classList.contains('dis')) return; set(drag); }; g.appendChild(d); } };
    draw(); window.onmouseup = () => drag = null;
    const close = () => { el.style.display = 'none'; UI.editing = false; };
    $('eok').onclick = () => { close(); onOk(m); }; $('ereset').onclick = () => { m = 0; onLive && onLive(m); draw(); }; $('ecancel').onclick = () => { close(); onOk(null); };
    UI.editing = true; UI._editOk = () => { close(); onOk(m); }; UI._editCancel = () => { close(); onOk(null); };
  },
  inventory(m, onSel, onDrop) {
    const g = $('invgrid'); g.innerHTML = '';
    for (let i = 0; i < 6; i++) {
      const s = i === 0 ? null : m.slots[i - 1], d = document.createElement('div'); let c = '#999', q = '', img = i === 0 ? iconFor('pick') : '';
      if (s) { const it = F.ITEMS[s.it]; c = F.RARITY[it.rarity || 0].color; img = iconFor(s.it); q = it.cat === 'weapon' ? s.mag : 'x' + s.q; }
      d.className = 'slot' + (m.sel === i ? ' sel' : '') + (i > 0 && !s ? ' empty' : ''); d.style.setProperty('--c', c); d.style.cursor = 'pointer';
      d.innerHTML = (img ? `<img src="${img}">` : '') + (q !== '' ? `<div class="q">${q}</div>` : ''); d.onclick = () => { onSel(i); UI.inventory({ ...m, sel: i }, onSel, onDrop); }; d.oncontextmenu = e => { e.preventDefault(); if (i > 0) onDrop(i - 1); }; g.appendChild(d);
    }
    $('invinfo').innerHTML = `Életerő ${m.hp} · Pajzs ${m.sh}<br>Lőszer – könnyű ${m.ammo.light}, közepes ${m.ammo.medium}, nehéz ${m.ammo.heavy}, sörét ${m.ammo.shells}, rakéta ${m.ammo.rockets}<br>Anyag – fa ${m.mats.wood}, tégla ${m.mats.brick}, fém ${m.mats.metal}`;
  },
};
