import * as THREE from 'three';
import { loadAssets, models, tintMats } from './assets.js';
import { buildWorld } from './world.js';
import { Builds } from './builds.js';
import { Avatar } from './cosmetics.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { FX } from './fx.js';
import { UI, loadout, addProgress } from './ui.js';
import { sfx } from './sfx.js';
import { STEP } from './consts.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
const F = window.F2, W = window.F2W; const { G, H } = W;
const $ = UI.$;

// ---------- renderer ----------
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75)); renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.85;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x9ad0f0);
const camera = new THREE.PerspectiveCamera(80, innerWidth / innerHeight, 0.1, 1500);
const lowQ = /[?&]low/.test(location.search), PR = Math.min(devicePixelRatio, lowQ ? 1 : 1.75);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth * PR, innerHeight * PR, { type: THREE.HalfFloatType, samples: lowQ ? 0 : 4 }));
composer.setPixelRatio(PR); composer.setSize(innerWidth, innerHeight);
composer.addPass(new RenderPass(scene, camera));
if (!lowQ) composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.26, 0.55, 0.92));
composer.addPass(new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: 'uniform sampler2D tDiffuse;varying vec2 vUv;void main(){vec4 c=texture2D(tDiffuse,vUv);float l=dot(c.rgb,vec3(.2126,.7152,.0722));c.rgb=mix(vec3(l),c.rgb,1.22);c.rgb=(c.rgb-.5)*1.05+.5;float v=smoothstep(.95,.35,distance(vUv,vec2(.5)));c.rgb*=mix(.8,1.,v);gl_FragColor=c;}' }));
composer.addPass(new OutputPass());
addEventListener('resize', () => { composer.setSize(innerWidth, innerHeight); renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

// ---------- állapot ----------
let ws = null, myId = 0, world = null, builds = null, fx = null, map = null, pois = [];
const players = new Map(), cars = new Map();
let me = { hp: 100, sh: 0, slots: [null, null, null, null, null], ammo: { light: 0, medium: 0, heavy: 0, shells: 0, rockets: 0 }, mats: { wood: 150, brick: 100, metal: 50 }, sel: 0, rl: null, use: null, kills: 0 };
let phase = 'menu', live = false, t0 = 0, countdownEnd = 0;
const P = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, pitch: -0.3, avYaw: 0, gl: 1, crouch: false, grounded: false, swim: false, car: null, emote: -1, speed: 0 };
let storm = null, stormAt = 0, alive = true, bus = null, goAt = 0;
const keys = new Set(); let mouseL = false, mouseR = false, lmbEdge = false, locked = false;
let buildType = null, matIdx = 0, lastBuild = 0, lastSend = 0, lastShot = 0, lastHarv = 0, lastSpray = 0, castStart = 0, castDur = 0, castLbl = '';
let tmpN = 0; const tmps = [];
let planned = null, kickPitch = 0, shake = 0, lastMini = 0, trailT = 0;
const MATN = ['wood', 'brick', 'metal'];
const vcam = new THREE.Vector3(), dirv = new THREE.Vector3(), tmpV = new THREE.Vector3();
const heldItem = () => me.sel > 0 && me.slots[me.sel - 1] ? F.ITEMS[me.slots[me.sel - 1].it] : null;
const send = o => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
const aimDir = () => dirv.set(Math.sin(P.yaw) * Math.cos(P.pitch), Math.sin(P.pitch), Math.cos(P.yaw) * Math.cos(P.pitch));
const refreshHud = () => { UI.me(me); UI.hotbar(me, buildType, matIdx); };

// ---------- menü / lobbi ----------
const S = { builds: 0, harvest: 0, head: 0 }; let lastCode = '', wantPlay = false, pingTimer = null, lastPing = 0;
UI.initMenu();
UI.onLoadout = (cat, it) => { rebuildLobbyAvatar(); if (cat === 'emote' && it) lobbyEmote(it.anim); };
UI.onTab = k => { lobby.shift = k === 'lobby' ? 0 : 1; };
$('name').addEventListener('input', e => localStorage.setItem('f2name', e.target.value));
const playBtn = $('play');
loadAssets((p, label) => { $('loadbar').style.width = (p * 100).toFixed(0) + '%'; $('loadtxt').textContent = 'Betöltés: ' + label; })
  .then(() => { playBtn.disabled = false; playBtn.textContent = 'JÁTSZ'; $('loadtxt').textContent = ''; $('loadwrap').style.display = 'none'; initLobby(); $('menu').classList.add('ready'); tryAuto(); })
  .catch(e => { $('loadtxt').textContent = 'Hiba a modellek betöltésekor: ' + e; });
function connect() {
  ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host);
  ws.onopen = () => { $('gtxt').textContent = 'Kapcsolódva a szerverhez'; clearInterval(pingTimer); pingTimer = setInterval(() => send({ t: 'ping', ts: performance.now() }), 2000); send({ t: 'ping', ts: performance.now() }); if (wantPlay) joinNow(); };
  ws.onmessage = e => onMsg(JSON.parse(e.data));
  ws.onclose = () => { clearInterval(pingTimer); if (phase === 'menu') { $('gtxt').textContent = 'Kapcsolat megszakadt – újrapróbálkozás…'; setTimeout(connect, 2000); } else if (phase !== 'over') UI.banner('A kapcsolat megszakadt!', 6000); };
}
connect();
function joinNow() { send({ t: 'join', name: $('name').value.trim() || 'Játékos', lo: loadout, code: UI.matchCode() }); }
playBtn.onclick = () => { sfx.unlock(); wantPlay = true; $('wait').style.display = 'flex'; $('waitt').textContent = 'Ellenfélre várunk…'; $('waitcode').textContent = ''; $('waitn').textContent = ''; if (ws && ws.readyState === 1) joinNow(); };
$('waitx').onclick = () => { wantPlay = false; send({ t: 'leave' }); $('wait').style.display = 'none'; };
function tryAuto() { const a = sessionStorage.getItem('f2auto'); if (!a) return; sessionStorage.removeItem('f2auto'); const o = JSON.parse(a); if (o.code) { document.querySelector('#modetoggle div[data-m="priv"]').click(); $('code').value = o.code; } playBtn.click(); }
$('endr').onclick = () => { sessionStorage.setItem('f2auto', JSON.stringify({ code: lastCode })); location.reload(); };

// ---------- 3D lobbi: sivatagi naplemente, Fortnite-lobbi hangulat ----------
const lobby = { ready: false, scene: null, cam: null, av: null, shift: 0, rot: 0.25, emote: -1, emT: 0, t: 0, glow: null };
function initLobby() {
  const sc = lobby.scene = new THREE.Scene(), cam = lobby.cam = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.1, 3000);
  const sky = new Sky(); sky.scale.setScalar(5000); sc.add(sky); const u = sky.material.uniforms; u.turbidity.value = 9; u.rayleigh.value = 2.4; u.mieCoefficient.value = 0.014; u.mieDirectionalG.value = 0.92;
  const sd = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(83), THREE.MathUtils.degToRad(215)); u.sunPosition.value.copy(sd);
  sc.fog = new THREE.Fog(0xe2a07a, 30, 420);
  sc.add(new THREE.HemisphereLight(0xa8b0ff, 0xd9824c, 0.85));
  const sun = new THREE.DirectionalLight(0xffb070, 3.4); sun.position.copy(sd).multiplyScalar(40); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const sh = sun.shadow.camera; sh.left = -10; sh.right = 10; sh.top = 10; sh.bottom = -10; sh.near = 1; sh.far = 120; sun.shadow.bias = -0.0005; sc.add(sun, sun.target);
  // talaj: dűnék, homok
  const gg = new THREE.PlaneGeometry(900, 900, 150, 150); gg.rotateX(-Math.PI / 2); const gp = gg.attributes.position, gc = new Float32Array(gp.count * 3), c = new THREE.Color();
  for (let i = 0; i < gp.count; i++) { const x = gp.getX(i), z = gp.getZ(i), r = Math.hypot(x, z), k = THREE.MathUtils.smoothstep(r, 8, 70); const h = (Math.sin(x * 0.045) * Math.cos(z * 0.05) * 2.2 + Math.sin(x * 0.13 + z * 0.09) * 0.5) * k; gp.setY(i, h); const n = 0.5 + 0.5 * Math.sin(x * 0.3) * Math.sin(z * 0.27); c.setRGB(0.86 - 0.08 * n, 0.58 - 0.08 * n, 0.36 - 0.06 * n, THREE.SRGBColorSpace); gc[i * 3] = c.r; gc[i * 3 + 1] = c.g; gc[i * 3 + 2] = c.b; }
  gg.setAttribute('color', new THREE.BufferAttribute(gc, 3)); gg.computeVertexNormals(); const ground = new THREE.Mesh(gg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })); ground.receiveShadow = true; sc.add(ground);
  // út + szaggatott vonal
  const road = new THREE.Mesh(new THREE.PlaneGeometry(900, 7), new THREE.MeshStandardMaterial({ color: 0x3c3a44, roughness: 0.9 })); road.rotation.x = -Math.PI / 2; road.position.set(0, 0.03, -15); road.receiveShadow = true; sc.add(road);
  for (let i = -40; i < 40; i++) { const d = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.22), new THREE.MeshBasicMaterial({ color: 0xf0d878 })); d.rotation.x = -Math.PI / 2; d.position.set(i * 5, 0.05, -15); sc.add(d); }
  // vörös mesák (hátul) + közeli sziklák
  const rockMat = new THREE.MeshStandardMaterial({ color: 0xb4562e, roughness: 1, flatShading: true });
  let sd2 = 7; const rnd = () => { sd2 = (sd2 * 16807) % 2147483647; return sd2 / 2147483647; };
  for (let i = 0; i < 22; i++) { const a = -0.2 - rnd() * 2.7, R = 90 + rnd() * 170, w = 6 + rnd() * 16, h = 10 + rnd() * 34; const m = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.75, w, h, 7, 2), rockMat); m.position.set(Math.cos(a) * R, h / 2 - 1, Math.sin(a) * R - 20); m.rotation.y = rnd() * 3; m.castShadow = true; sc.add(m); }
  for (let i = 0; i < 16; i++) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.6 + rnd() * 1.3, 0), rockMat); let x, z; do { x = (rnd() - 0.5) * 18; z = -9 + rnd() * 10; } while (Math.hypot(x, z) < 3.2 || (x > 5 && z < -1)); m.position.set(x, 0.2, z); m.scale.y = 0.55; m.rotation.set(rnd(), rnd() * 6, rnd()); m.castShadow = m.receiveShadow = true; sc.add(m); }
  // kaktuszok, szikla-sivatagi növények
  const cmat = new THREE.MeshStandardMaterial({ color: 0x4b8f3a, roughness: 0.8 });
  for (let i = 0; i < 12; i++) { const g = new THREE.Group(), h = 1.2 + rnd() * 1.6; const t = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, h, 8), cmat); t.position.y = h / 2; g.add(t); const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.8, 8), cmat); arm.position.set(0.38, h * 0.6, 0); arm.rotation.z = -0.5; g.add(arm); g.position.set((rnd() - 0.5) * 40, 0, -8 - rnd() * 10); g.traverse(m => { m.castShadow = true; }); sc.add(g); }
  // távíróoszlopok
  const wood = new THREE.MeshStandardMaterial({ color: 0x6b4a30, roughness: 1 });
  for (const x of [-9, 9.5, 24]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.28, 10, 0.28), wood); p.position.set(x, 5, -19); p.castShadow = true; const ca = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.18, 0.18), wood); ca.position.set(x, 9.2, -19); sc.add(p, ca); }
  // rozsdás autó (a Lexus modell, megrozsdásítva)
  const car = models.carW.clone(true); tintMats(car, m => { if (m.color) m.color.lerp(new THREE.Color(0x7d4d2d), 0.7); if (m.roughness !== undefined) m.roughness = 0.9; return m; }); car.position.set(7.5, 0, -3.5); car.rotation.set(0, -0.8, 0.05); car.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); sc.add(car);
  // platformok: a középső világít
  const dark = new THREE.MeshStandardMaterial({ color: 0x23262e, roughness: 0.55, metalness: 0.7 });
  const plat = (x, z, on) => { const g = new THREE.Group(); const base = new THREE.Mesh(new THREE.CylinderGeometry(on ? 1.45 : 1.3, on ? 1.55 : 1.4, 0.28, 48), dark); base.position.y = 0.14; base.receiveShadow = true; g.add(base); const top = new THREE.Mesh(new THREE.CircleGeometry(on ? 1.18 : 1.05, 48), new THREE.MeshBasicMaterial({ color: on ? 0x9ff4ff : 0x2a2d36 })); top.rotation.x = -Math.PI / 2; top.position.y = 0.285; g.add(top); g.position.set(x, 0, z); sc.add(g); return top; };
  lobby.glow = plat(0, 0, true); plat(-4.2, -1.6, false); plat(4.3, -1.3, false); plat(-7.6, -3.6, false); plat(8.4, -5.6, false);
  const pl = new THREE.PointLight(0x7fe6ff, 7, 9, 2); pl.position.set(0, 0.8, 0.6); sc.add(pl); lobby.pl = pl;
  lobby.ready = true; rebuildLobbyAvatar();
  addEventListener('resize', () => { cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); });
  let drag = false, lx = 0; const menu = $('menu');
  menu.addEventListener('mousedown', e => { if (e.target === menu || e.target.id === 'lbody') { drag = true; lx = e.clientX; } });
  addEventListener('mouseup', () => drag = false); addEventListener('mousemove', e => { if (drag) { lobby.rot += (e.clientX - lx) * 0.01; lx = e.clientX; } });
  cam.position.set(0, 1.45, 6.6);
}
function rebuildLobbyAvatar() {
  if (!lobby.ready) return; if (lobby.av) lobby.scene.remove(lobby.av.root);
  const av = new Avatar(loadout, $('name').value, false); if (av.tag) av.tag.visible = false; av.root.position.set(0, 0.28, 0); av.root.traverse(o => { if (o.isMesh) { o.castShadow = true; } }); lobby.scene.add(av.root); lobby.av = av;
}
function lobbyEmote(i) { lobby.emote = i; lobby.emT = 4; }
function renderLobby(dt) {
  const L = lobby; L.t += dt; const cam = L.cam, tx = L.shift ? 1.9 : 0; cam.position.x += (tx - cam.position.x) * Math.min(1, dt * 4); cam.lookAt(cam.position.x, 1.05, 0);
  if (L.av) { L.av.root.rotation.y += (L.rot - L.av.root.rotation.y) * Math.min(1, dt * 6); let em = -1; if (L.emT > 0) { L.emT -= dt; em = L.emote; } L.av.update(dt, { gl: 0, speed: 0, crouch: false, emote: em, pitch: 0, ad: false, air: false, lobby: true }); }
  if (L.pl) L.pl.intensity = 6 + Math.sin(L.t * 2) * 1.4; renderer.render(L.scene, cam);
}
$('endb').onclick = () => location.reload();

// ---------- hálózat ----------
function onMsg(m) {
  switch (m.t) {
    case 'wait': lastCode = m.code || ''; $('wait').style.display = 'flex'; $('waitcode').textContent = m.code ? 'KÓD: ' + m.code : ''; $('waitn').textContent = m.code ? 'Add meg a barátodnak a kódot (Barát-kód → Privát). Játékosok: ' + m.n + '/2' : 'Játékosok: ' + m.n + '/2 – nyiss meg egy másik ablakot, vagy hívd a barátodat'; break;
    case 'online': UI.online(m.n, m.waiting); break;
    case 'pong': lastPing = Math.round(performance.now() - m.ts); UI.net(lastPing, m.n); break;
    case 'start': wantPlay = false; startMatch(m); break;
    case 'go': live = true; goAt = performance.now(); UI.banner('SPACE – ugrás a buszról!', 3500); break;
    case 'me': { const hadUse = me.use || me.rl; const oldHp = me.hp; me = m; if ((m.use || m.rl) && !hadUse) { castStart = performance.now(); castDur = (m.use ? m.use.dur : m.rl.dur) * 1000; castLbl = m.use ? 'Használat…' : 'Újratöltés…'; if (m.rl) sfx.reload(); } if (m.hp > oldHp + 4 && !m.use) sfx.heal(); refreshHud(); if ($('inv').style.display === 'block') UI.inventory(me, selSlot, dropSlot); break; }
    case 'snap': onSnap(m); break;
    case 'storm': storm = m; stormAt = performance.now(); break;
    case 'b+': { const k = W.pieceKey(m.p), ex = builds.keys.get(k); let had = false; if (ex !== undefined && ex < 0) { builds.remove(ex, true); had = true; } builds.add(m.p); if (m.p.owner === myId && !had) sfx.build(); break; }
    case 'b~': builds.patch(m); break;
    case 'b-': builds.remove(m.id); sfx.harvest(false); break;
    case 'l+': world.loot.add(m.l); break;
    case 'l-': { const e = world.loot.all.get(m.id); if (e && Math.hypot(e.l.x - P.pos.x, e.l.z - P.pos.z) < 5) sfx.pickup(); world.loot.remove(m.id); break; }
    case 'lq': break;
    case 'ch': world.openChest(m.id); sfx.chest(); break;
    case 'tree-': { const e = world.treeEnt.get(m.id); if (e) fx.leaves(new THREE.Vector3(e.ref.b[0] + .5, e.ref.b[1] + 4, e.ref.b[2] + .5)); world.removeTree(m.id); break; }
    case 'treehit': { const e = world.treeEnt.get(m.id); if (e) fx.leaves(new THREE.Vector3(e.ref.b[0] + .5, e.ref.b[1] + 3, e.ref.b[2] + .5)); break; }
    case 'rock-': world.removeRock(m.id); break;
    case 'shot': onShot(m); break;
    case 'hit': if (m.head) S.head++; UI.hit(m.head, m.kill, loadoutTint('hitmark')); UI.dnum(m.dmg, m.head); m.kill ? sfx.kill() : sfx.hit(m.head); break;
    case 'dmg': { const a = Math.atan2(-m.d[0], -m.d[1]) - P.yaw; UI.hurt(a); sfx.hurt(); break; }
    case 'harv': S.harvest += m.n; sfx.harvest(m.crit); UI.dnum('+' + m.n, m.crit); fx.debris(tmpV.copy(P.pos).addScaledVector(aimDir(), 2.5).setY(P.pos.y + 1.2), m.k === 'tree' ? 0x8a5a2b : m.k === 'rock' ? 0x888888 : F.MATS[m.k] ? F.MATS[m.k].color : 0xaaaaaa, 6); break;
    case 'boom': fx.boom(new THREE.Vector3(...m.p), m.r); sfx.boom(); shake = Math.max(shake, Math.max(0, 1 - Math.hypot(m.p[0] - P.pos.x, m.p[2] - P.pos.z) / 40)); break;
    case 'kill': { UI.feed(`${m.kn || 'Vihar'} ➜ ${m.vn}`); if (m.k === myId) UI.banner('ELIMINÁLTAD: ' + m.vn); if (m.v === myId) alive = false; break; }
    case 'carev': { const c = cars.get(m.id); if (c) c.driver = m.d; break; }
    case 'tp': P.pos.set(...m.p); break;
    case 'empty': sfx.empty(); if (heldItem()) send({ t: 'reload' }); break;
    case 'end': endMatch(m); break;
  }
}
const loadoutTint = cat => { const id = loadout[cat]; return id && F.ITEMS[id] ? F.ITEMS[id].tint : undefined; };

function startMatch(m) {
  myId = m.you; pois = m.pois; map = m.map; map.pois = pois; phase = 'play';
  world = buildWorld(scene, renderer, map); builds = new Builds(scene, null, world.terr); fx = new FX(scene); builds.fx = fx;
  map.chests.forEach(() => {}); m.loot.forEach(l => world.loot.add(l));
  for (const c of map.cars) { const mesh = models.carW.clone(true); scene.add(mesh); cars.set(c.id, { mesh, pos: new THREE.Vector3(c.x, c.y, c.z), yaw: c.yaw, driver: null, tp: new THREE.Vector3(c.x, c.y, c.z), ty: c.yaw }); mesh.position.copy(cars.get(c.id).pos); mesh.rotation.y = c.yaw; }
  for (const pl of m.players) {
    const av = new Avatar(pl.lo, pl.name, pl.id === myId); scene.add(av.root); av.root.position.set(pl.x, pl.y, pl.z);
    players.set(pl.id, { av, pos: new THREE.Vector3(pl.x, pl.y, pl.z), tp: new THREE.Vector3(pl.x, pl.y, pl.z), yaw: pl.yaw, ty: pl.yaw, st: { gl: 1, speed: 0, emote: -1 }, lo: pl.lo, name: pl.name, al: 1 });
    if (pl.id === myId) { P.pos.set(pl.x, pl.y, pl.z); P.yaw = pl.yaw; P.avYaw = pl.yaw; }
  }
  bus = { mesh: models.busW.clone(true), a: new THREE.Vector3(-260, 215, -70), b: new THREE.Vector3(260, 215, 70), dur: 17 }; scene.add(bus.mesh); P.onBus = true; P.gl = 3;
  $('menu').style.display = 'none'; $('wait').style.display = 'none'; UI.hud(true); refreshHud();
  const sm = Math.min(map.size / 2 - 30, 0); void sm;
  countdownEnd = performance.now() + m.t0 * 1000; UI.banner('Meccs indul!', 1500);
  $('notice').style.display = 'flex'; requestLock();
}
function endMatch(m) {
  if (phase === 'over') return;
  phase = 'over'; live = false; document.exitPointerLock(); const win = m.w === myId;
  const gain = addProgress({ kills: me.kills | 0, win, builds: S.builds, harvest: S.harvest, head: S.head });
  $('end').style.display = 'flex'; $('endt').textContent = win ? 'Victory Royale' : 'Kiestél'; $('endt').className = 'fn ' + (win ? 'win' : 'lose');
  const st = (m.stats || []).map(x => `<div><b>${x.kills}</b>${x.name}${x.id === myId ? ' (te)' : ''}</div>`).join('');
  $('endstat').innerHTML = st + `<div><b>+${gain.xp}</b>XP</div><div><b>+${gain.vb}</b>V-Buck</div>`;
  $('ends').textContent = m.left ? 'Az ellenfél kilépett a meccsből.' : (win ? `Gratulálunk, ${m.wn}!` : `${m.wn} nyert.`);
  if (win) sfx.kill();
}
function onSnap(m) {
  for (const s of m.ps) {
    const pl = players.get(s.id); if (!pl) continue;
    pl.air = s.gl === 0 && Math.abs(s.p[1] - (pl.ly === undefined ? s.p[1] : pl.ly)) > 0.1; pl.ly = s.p[1]; pl.tp.set(...s.p); pl.ty = s.yaw; (pl.buf || (pl.buf = [])).push({ t: performance.now(), p: new THREE.Vector3(...s.p), y: s.yaw }); if (pl.buf.length > 30) pl.buf.shift(); pl.al = s.al; pl.hp = s.hp; pl.sh = s.sh; pl.car = s.car; pl.snap = s;
    if (s.id !== myId) { pl.av.setHeld(s.bm ? null : s.h); pl.st = { gl: s.gl, crouch: s.cr, ad: s.ad, pitch: s.pitch, emote: s.em - 1, speed: s.mv, air: pl.air }; pl.av.setTag(s.hp, s.sh); }
  }
  for (const c of m.cars) { const e = cars.get(c.id); if (e) { e.tp.set(...c.p); e.ty = c.yaw; e.driver = c.d; } }
}
function onShot(m) {
  const pl = players.get(m.p); if (!pl) return; const mz = new THREE.Vector3(); pl.av.muzzleWorld(mz); if (m.p === myId) mz.copy(muzzlePos());
  const d = Math.hypot(mz.x - P.pos.x, mz.z - P.pos.z);
  if (m.p !== myId) { pl.av.fire(); sfx.shot(m.w, Math.max(0.1, 1 - d / 120)); }
  for (const e of m.e) { const end = new THREE.Vector3(...e); fx.tracer(mz, end, 0xfff0a0, m.w === 'sniper' ? 0.07 : 0.035); fx.burst(end, m.hit ? 0xff4040 : 0xd8d0b0, 4, 3, 0.06, 0.3); }
  fx.muzzleLight(mz);
}
const muzzlePos = () => { const a = players.get(myId); return a ? a.av.muzzleWorld(new THREE.Vector3()) : P.pos; };

// ---------- bemenet ----------
function requestLock() { if (phase === 'play') canvas.requestPointerLock && canvas.requestPointerLock(); }
document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === canvas; $('notice').style.display = (!locked && phase === 'play' && !UI.editing && $('inv').style.display !== 'block' && $('bigmap').style.display !== 'flex') ? 'flex' : 'none'; });
$('notice').onclick = requestLock;
addEventListener('mousemove', e => { if (!locked || UI.editing) return; const s = mouseR ? 0.0012 : 0.0022; P.yaw -= e.movementX * s * (heldScope() ? 0.4 : 1); P.pitch = Math.max(-1.45, Math.min(1.45, P.pitch - e.movementY * s * (heldScope() ? 0.4 : 1))); });
addEventListener('mousedown', e => { if (!locked) return; if (e.button === 0) { mouseL = true; lmbEdge = true; P.emote = -1; } if (e.button === 2) mouseR = true; });
addEventListener('mouseup', e => { if (e.button === 0) mouseL = false; if (e.button === 2) mouseR = false; });
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('wheel', e => { if (!locked || phase !== 'play') return; if (buildType) { matIdx = (matIdx + (e.deltaY > 0 ? 1 : 2)) % 3; refreshHud(); } else selSlot((me.sel + (e.deltaY > 0 ? 1 : 5)) % 6); });
const heldScope = () => { const h = heldItem(); return h && h.wtype === 'sniper'; };
function selSlot(i) { buildType = null; send({ t: 'sel', i }); me.sel = i; refreshHud(); }
function dropSlot(i) { send({ t: 'drop', i }); }
addEventListener('keydown', e => {
  if (phase !== 'play') return; if (e.code === 'Tab') { e.preventDefault(); toggleInv(); return; }
  if (/^F[1-5]$/.test(e.code)) e.preventDefault();
  if (e.repeat) return; keys.add(e.code);
  if (UI.editing) { if (e.code === 'KeyG') UI._editOk(); if (e.code === 'Escape') UI._editCancel(); return; }
  if (!locked) return;
  const k = e.code;
  if (/^Digit[1-6]$/.test(k)) selSlot(+k[5] - 1);
  else if (k === 'KeyZ' || k === 'F1') toggleBuild('wall'); else if (k === 'KeyX' || k === 'F2') toggleBuild('floor'); else if (k === 'KeyC' || k === 'F3') toggleBuild('stair'); else if (k === 'KeyV' || k === 'F4') toggleBuild('roof');
  else if (k === 'KeyQ') toggleBuild(buildType ? null : (lastType || 'wall'));
  else if (k === 'KeyT') { matIdx = (matIdx + 1) % 3; refreshHud(); }
  else if (k === 'KeyR') send({ t: 'reload' });
  else if (k === 'KeyG') startEdit();
  else if (k === 'KeyE') interact();
  else if (k === 'KeyB') { P.emote = loadout.emote ? F.ITEMS[loadout.emote].anim : 0; if (P.emote === 0 && !loadout.emote) P.emote = 0; }
  else if (k === 'KeyY') spray();
  else if (k === 'KeyF') { if (me.sel > 0) dropSlot(me.sel - 1); }
  else if (k === 'KeyM') toggleMap();
  else if (k === 'Space') { if (P.gl === 1 && P.pos.y - world.terr.h(P.pos.x, P.pos.z) > 15) P.gl = 2; P.emote = -1; }
  if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space'].includes(k)) P.emote = -1;
});
addEventListener('keyup', e => keys.delete(e.code));
let lastType = null;
function toggleBuild(t) { if (P.car !== null || P.gl) return; buildType = buildType === t ? null : t; if (t) lastType = t; send({ t: 'cancel' }); refreshHud(); }
function toggleInv() { const el = $('inv'); if (el.style.display === 'block') { el.style.display = 'none'; requestLock(); } else { el.style.display = 'block'; document.exitPointerLock(); UI.inventory(me, selSlot, dropSlot); } }
function toggleMap() { const el = $('bigmap'); if (el.style.display === 'flex') { el.style.display = 'none'; requestLock(); } else { el.style.display = 'flex'; document.exitPointerLock(); } }
function startEdit() {
  if (!locked || P.gl) return; const o = camPos.toArray(), d = aimDir().toArray(); const r = builds.ray(o, d, 14, myId); if (!r) { UI.banner('Nézz egy saját építményre', 900); return; }
  const id = r.piece.d.id, type = r.piece.d.type, orig = r.piece.d.mask | 0; if (id < 0) return; document.exitPointerLock(); sfx.edit();
  UI.edit(orig, type, mask => { if (mask === null) builds.patch({ id, mask: orig }); else send({ t: 'edit', id, mask }); setTimeout(requestLock, 50); }, live => { builds.patch({ id, mask: live }); sfx.edit(); });
}
function spray() {
  const now = performance.now(); if (now - lastSpray < 3000 || !loadout.spray) return; lastSpray = now;
  const o = camPos.toArray(), d = aimDir().toArray(); let best = 25, n = null;
  const tt = W.rayTerrain(world.terr, o, d, best); if (tt >= 0) { best = tt; n = [0, 1, 0]; }
  for (const b of world.queryStatics(camPos.x + d[0] * 10, camPos.z + d[2] * 10, 20)) { const t = W.rayBox(o, d, b.b, best); if (t >= 0 && t < best) { best = t; n = null; const p = [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t]; const eps = 0.06; n = Math.abs(p[0] - b.b[0]) < eps ? [-1, 0, 0] : Math.abs(p[0] - b.b[3]) < eps ? [1, 0, 0] : Math.abs(p[2] - b.b[2]) < eps ? [0, 0, -1] : Math.abs(p[2] - b.b[5]) < eps ? [0, 0, 1] : [0, 1, 0]; } }
  if (!n) return; const it = F.ITEMS[loadout.spray], cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d');
  x.fillStyle = '#' + it.tint.toString(16).padStart(6, '0'); x.beginPath(); x.arc(64, 64, 58, 0, 7); x.fill(); x.font = '70px serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(['🛡️', '🔫', '⭐', '💀', '🔥', '⚡', '👑', '❤️', '🐉', '🐯'][+it.id.split('_')[1] % 10], 64, 70);
  fx.decal(new THREE.Vector3(o[0] + d[0] * best, o[1] + d[1] * best, o[2] + d[2] * best), new THREE.Vector3(...n), cv); sfx.edit();
}
function interact() {
  if (P.car !== null) { send({ t: 'car', id: P.car, enter: false }); const c = cars.get(P.car); P.pos.copy(c.pos).add(new THREE.Vector3(2.4, 0.5, 0)); P.car = null; return; }
  const n = nearest(); if (!n) return;
  if (n.k === 'loot') send({ t: 'pickup', id: n.id }); else if (n.k === 'chest') send({ t: 'chest', id: n.id }); else if (n.k === 'car') { send({ t: 'car', id: n.id, enter: true }); P.car = n.id; P.vel.set(0, 0, 0); buildType = null; refreshHud(); }
}
function nearest() {
  let best = null, bd = 99;
  for (const e of world.loot.all.values()) { const it = F.ITEMS[e.l.it]; if (it.cat === 'ammo' || it.cat === 'material') continue; const d = Math.hypot(e.l.x - P.pos.x, e.l.z - P.pos.z); if (d < 3.4 && Math.abs(e.l.y - P.pos.y) < 3 && d < bd) { bd = d; best = { k: 'loot', id: e.l.id, txt: it.name, col: F.RARITY[it.rarity || 0].color, q: e.l.q }; } }
  for (const [id, c] of world.chestMesh) { if (c.open) continue; const d = Math.hypot(c.g.position.x - P.pos.x, c.g.position.z - P.pos.z); if (d < 3.4 && Math.abs(c.g.position.y - P.pos.y) < 3 && d < bd) { bd = d; best = { k: 'chest', id, txt: 'Láda kinyitása', col: '#ffc247' }; } }
  for (const [id, c] of cars) { if (c.driver !== null) continue; const d = Math.hypot(c.pos.x - P.pos.x, c.pos.z - P.pos.z); if (d < 4.2 && d < bd) { bd = d; best = { k: 'car', id, txt: 'Lexus LC 500 – beszállás', col: '#fff' }; } }
  return best;
}

// ---------- fizika ----------
const near = [];
function boxesNear(x, z, r) { near.length = 0; for (const e of world.queryStatics(x, z, r)) near.push(e.b); builds.collect(x, z, r, near); return near; }
const ov = (p, r, h, b) => p.x + r > b[0] && p.x - r < b[3] && p.z + r > b[2] && p.z - r < b[5] && p.y + h > b[1] && p.y < b[4];
function moveCollide(p, v, dt, r, h) {
  const bs = boxesNear(p.x, p.z, r + 2); let grounded = false;
  for (const ax of ['x', 'z']) {
    p[ax] += v[ax] * dt; const i = ax === 'x' ? 0 : 2;
    for (const b of bs) if (ov(p, r, h, b)) {
      const rise = b[4] - p.y;
      if (rise > 0 && rise <= STEP && !bs.some(c => c !== b && ov({ x: p.x, z: p.z, y: b[4] + 0.01 }, r, h, c))) { p.y = b[4] + 0.001; continue; }
      const c = (b[i] + b[i + 3]) / 2; p[ax] = (v[ax] > 0 || (v[ax] === 0 && p[ax] < c)) ? b[i] - r - 0.001 : b[i + 3] + r + 0.001; v[ax] = 0;
    }
  }
  const prev = p.y; p.y += v.y * dt;
  const gh = Math.max(world.terr.h(p.x, p.z), -0.45);
  if (p.y <= gh) { p.y = gh; if (v.y < 0) v.y = 0; grounded = true; }
  for (const b of bs) if (ov(p, r, h, b)) {
    if (v.y <= 0 && prev >= b[4] - 0.35) { p.y = b[4]; v.y = 0; grounded = true; }
    else if (v.y > 0 && prev + h <= b[1] + 0.35) { p.y = b[1] - h; v.y = 0; }
    else if (b[4] - p.y <= STEP + 0.25) { p.y = b[4]; grounded = true; }
  }
  return grounded;
}
const camPos = new THREE.Vector3();
const busPos = new THREE.Vector3();
function busAt() { const k = live ? Math.min(1, (performance.now() - goAt) / 1000 / bus.dur) : 0; busPos.lerpVectors(bus.a, bus.b, k); return k; }
function dropFromBus() { if (!P.onBus) return; P.onBus = false; P.gl = 1; const d = bus.b.clone().sub(bus.a).setY(0).normalize(); P.vel.set(d.x * 20, -10, d.z * 20); P.pos.y -= 2; UI.banner('', 1); }
function updatePlayer(dt) {
  if (bus) { const k = busAt(); bus.mesh.position.copy(busPos); const d = bus.b.clone().sub(bus.a); bus.mesh.rotation.y = Math.atan2(d.x, d.z); if (P.onBus) { P.pos.copy(busPos).y -= 4; if (live && (keys.has('Space') || k >= 1)) dropFromBus(); return; } }
  const fwd = new THREE.Vector3(Math.sin(P.yaw), 0, Math.cos(P.yaw)), right = new THREE.Vector3(-Math.cos(P.yaw), 0, Math.sin(P.yaw));
  const kx = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0), kz = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
  if (!live || !alive) { return; }
  if (P.car !== null) return driveCar(dt, kx, kz);
  P.crouch = keys.has('ControlLeft') || keys.has('ControlRight');
  const gh = world.terr.h(P.pos.x, P.pos.z);
  if (P.gl === 1) {
    const dive = Math.max(0, Math.min(1, -P.pitch / 1.2)), hs = 34 * (1 - dive * 0.85);
    P.vel.x = Math.sin(P.yaw) * hs + right.x * kx * 6; P.vel.z = Math.cos(P.yaw) * hs + right.z * kx * 6; P.vel.y = -(38 + 30 * dive);
    if (P.pos.y - gh < 70) P.gl = 2;
  } else if (P.gl === 2) {
    const hs = 15 + kz * 6; P.vel.x = Math.sin(P.yaw) * hs + right.x * kx * 5; P.vel.z = Math.cos(P.yaw) * hs + right.z * kx * 5; P.vel.y = -9;
  } else {
    const sprint = keys.has('ShiftLeft') && kz > 0 && !mouseR && !P.crouch;
    const sp = P.swim ? 3 : P.crouch ? 3 : mouseR ? 4 : sprint ? 9.2 : 6.4;
    let wx = fwd.x * kz + right.x * kx, wz = fwd.z * kz + right.z * kx; const l = Math.hypot(wx, wz); if (l > 0) { wx /= l; wz /= l; }
    const a = Math.min(1, dt * (P.grounded ? 14 : 2.5)); P.vel.x += (wx * sp - P.vel.x) * a; P.vel.z += (wz * sp - P.vel.z) * a;
    P.vel.y -= 24 * dt;
    if (keys.has('Space') && P.grounded && !P.swim) { P.vel.y = 7.8; sfx.jump(); }
    if (P.swim) { P.vel.y = Math.max(P.vel.y, -2); }
  }
  const was = P.pos.clone(); P.grounded = moveCollide(P.pos, P.vel, dt, 0.4, P.crouch ? 1.2 : 1.8);
  if (P.gl && (P.grounded || P.pos.y <= gh + 0.05)) { P.gl = 0; P.vel.set(0, 0, 0); P.grounded = true; }
  P.swim = world.terr.h(P.pos.x, P.pos.z) < -0.6 && P.pos.y < 0;
  P.speed = Math.hypot(P.pos.x - was.x, P.pos.z - was.z) / Math.max(dt, 1e-4);
  const moving = (kx || kz) && !P.gl;
  const target = (moving && !mouseR && !mouseL) ? Math.atan2(P.vel.x, P.vel.z) : P.yaw; let df = target - P.avYaw; df = Math.atan2(Math.sin(df), Math.cos(df)); P.avYaw += df * Math.min(1, dt * 12);
  if (P.gl) P.avYaw = P.yaw;
  if (P.emote >= 0 && (mouseL)) P.emote = -1;
}
function driveCar(dt, kx, kz) {
  const c = cars.get(P.car); if (!c) { P.car = null; return; }
  c.spd = c.spd || 0; const brake = keys.has('Space');
  c.spd += kz * (kz > 0 ? 16 : 20) * dt; if (!kz) c.spd *= 1 - Math.min(1, dt * 0.8); if (brake) c.spd *= 1 - Math.min(1, dt * 4); c.spd = Math.max(-9, Math.min(34, c.spd));
  c.yaw -= kx * dt * 1.7 * Math.min(1, Math.abs(c.spd) / 6) * (c.spd < 0 ? -1 : 1);
  const v = new THREE.Vector3(Math.sin(c.yaw) * c.spd, 0, Math.cos(c.yaw) * c.spd);
  const p = new THREE.Vector3(c.pos.x, c.pos.y, c.pos.z); const ox = p.x, oz = p.z; moveCollide(p, new THREE.Vector3(v.x, -5, v.z), dt, 1.4, 1.2);
  if (Math.hypot(p.x - ox, p.z - oz) < Math.abs(c.spd) * dt * 0.5) c.spd *= 0.5;
  if (world.terr.h(p.x, p.z) < -1.2) { c.spd *= 0.9; }
  c.pos.copy(p); P.pos.copy(p); P.speed = Math.abs(c.spd); P.vel.set(0, 0, 0);
}
// ---------- harc / építés ----------
function combat(dt, now) {
  if (!live || !alive || P.car !== null || P.gl) return;
  const it = heldItem();
  if (buildType) {
    planned = builds.plan(buildType, MATN[matIdx], P.pos, P.yaw); builds.showGhost(planned);
    if (mouseL && now - lastBuild > 110 && planned.valid && me.mats[MATN[matIdx]] >= 10) { lastBuild = now; send({ t: 'build', type: planned.type, mat: planned.mat, gx: planned.gx, gz: planned.gz, lvl: planned.lvl, by: planned.by, o: planned.o }); S.builds++; sfx.build(); { const tid = -(++tmpN); builds.add({ id: tid, type: planned.type, mat: planned.mat, gx: planned.gx, gz: planned.gz, lvl: planned.lvl, by: planned.by, o: planned.o, mask: 0, hp: 1, hpMax: 1, owner: myId }); tmps.push({ id: tid, t: now }); } }
    return;
  } else builds.showGhost(null);
  if (me.sel === 0) { if (mouseL && now - lastHarv > 500) { lastHarv = now; send({ t: 'harvest', o: camPos.toArray(), d: aimDir().toArray() }); players.get(myId).av.doSwing(); sfx.swing(); } return; }
  if (!it) return;
  if (it.cat === 'weapon') {
    const wt = F.WTYPES[it.wtype], sl = me.slots[me.sel - 1];
    if (me.rl) return;
    if ((wt.auto ? mouseL : lmbEdge) && now - lastShot > 60000 / it.rpm * 0.9) {
      if (sl.mag <= 0) { if (lmbEdge) { sfx.empty(); send({ t: 'reload' }); } }
      else {
        lastShot = now; const moving = P.speed > 2, sm = (mouseR ? 0.45 : 1) * (moving ? 1.5 : 1) * (P.crouch ? 0.8 : 1);
        send({ t: 'shoot', o: camPos.toArray(), d: aimDir().toArray(), sm }); const a = players.get(myId).av; a.fire(); sfx.shot(it.wtype, 0.9);
        kickPitch += wt.pellets > 1 ? 0.03 : 0.012; P.pitch = Math.min(1.45, P.pitch + (wt.pellets > 1 ? 0.03 : 0.004)); sl.mag--; refreshHud();
      }
    }
  } else if (it.cat === 'consumable' && lmbEdge) {
    if (it.kind === 'nade') send({ t: 'throw', o: P.pos.clone().add(new THREE.Vector3(0, 1.6, 0)).toArray(), d: aimDir().toArray() }); else send({ t: 'use' });
  }
  lmbEdge = false;
}
// ---------- fő ciklus ----------
const clock = new THREE.Clock(); let time = 0;
function frame() {
  requestAnimationFrame(frame); const dt = Math.min(clock.getDelta(), 0.05); time += dt; const now = performance.now();
  if (phase !== 'play' && phase !== 'over') { if (lobby.ready) renderLobby(dt); else composer.render(); return; }
  if (!world) return;
  const myPl = players.get(myId);
  if (now < countdownEnd) { const s = Math.ceil((countdownEnd - now) / 1000); UI.banner(String(s), 400); P.yaw += dt * 0.15; }
  if (phase === 'play') { updatePlayer(dt); combat(dt, now); }
  lmbEdge = false;
  // ---- avatarok ----
  for (const [id, pl] of players) {
    const av = pl.av;
    if (id === myId) {
      av.root.position.copy(P.pos); av.root.rotation.y = P.avYaw; const h = buildType ? null : (me.sel === 0 ? 'pick' : (heldItem() ? heldItem().id : null)); av.setHeld(h);
      av.update(dt, { gl: P.gl, crouch: P.crouch, speed: P.speed, emote: P.emote, ad: mouseR, pitch: P.pitch, air: !P.grounded && !P.gl && !P.swim });
      av.root.visible = alive && P.car === null && P.gl !== 3 && !(mouseR && heldScope());
    } else {
      { const rt = now - 110, b = pl.buf; let pp = pl.tp, yy = pl.ty;
        if (b && b.length) { let i = b.length - 1; while (i > 0 && b[i - 1].t > rt) i--; if (i === 0) { pp = b[0].p; yy = b[0].y; } else { const A = b[i - 1], B = b[i], k = Math.min(1, Math.max(0, (rt - A.t) / Math.max(1, B.t - A.t))); pp = tmpV.copy(A.p).lerp(B.p, k); let dy = B.y - A.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); yy = A.y + dy * k; } }
        pl.pos.copy(pp); pl.yaw = yy; }
      av.root.position.copy(pl.pos); av.root.rotation.y = pl.yaw; av.update(dt, pl.st || { gl: 0, speed: 0, emote: -1 }); av.root.visible = pl.al === 1 && pl.car === null && !(pl.st && pl.st.gl === 3);
    }
    if (([1, 2].includes(id === myId ? P.gl : (pl.st && pl.st.gl))) && now - trailT > 30) { const t = id === myId ? loadoutTint('contrail') : (pl.lo && pl.lo.contrail && F.ITEMS[pl.lo.contrail] ? F.ITEMS[pl.lo.contrail].tint : undefined); if (t !== undefined) fx.trail(tmpV.copy(av.root.position).add(new THREE.Vector3(0, 0.8, 0)), t); }
  }
  trailT = now;
  for (const c of cars.values()) { if (c.driver === myId) { /* helyi */ } else { c.pos.lerp(c.tp, 1 - Math.exp(-dt * 12)); let d = c.ty - c.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); c.yaw += d * Math.min(1, dt * 10); } c.mesh.position.copy(c.pos); const gh = world.terr.h(c.pos.x, c.pos.z); c.mesh.position.y = Math.max(c.pos.y, gh) + 0.0; c.mesh.rotation.y = c.yaw; }
  builds.update(dt); fx.update(dt);
  while (tmps.length && now - tmps[0].t > 900) { builds.remove(tmps[0].id, true); tmps.shift(); }
  // ---- kamera ----
  const dir = aimDir(); const ads = mouseR && P.car === null && !P.gl; const scope = ads && heldScope();
  const pivot = tmpV.copy(P.pos).add(new THREE.Vector3(0, P.crouch ? 1.2 : 1.6, 0));
  const back = P.onBus ? 20 : P.car !== null ? 9 : P.gl === 1 ? 7 : ads ? 1.7 : 3.1, off = P.car !== null ? 0 : ads ? 0.55 : 0.85;
  const rightV = new THREE.Vector3(-Math.cos(P.yaw), 0, Math.sin(P.yaw));
  const des = pivot.clone().addScaledVector(dir, -back).addScaledVector(rightV, -off * -1).add(new THREE.Vector3(0, 0.25, 0));
  { const o = pivot.toArray(), d = des.clone().sub(pivot); const len = d.length(); d.divideScalar(len); const dd = d.toArray(); let tmin = len;
    for (const b of boxesNear(pivot.x, pivot.z, len + 2)) { const t = W.rayBox(o, dd, b, tmin); if (t >= 0 && t < tmin) tmin = t; }
    const f = Math.max(0.15, (tmin - 0.35) / len); camPos.copy(pivot).addScaledVector(d, len * Math.min(1, f)); const gh = world.terr.h(camPos.x, camPos.z); if (camPos.y < gh + 0.4) camPos.y = gh + 0.4; }
  if (scope) camPos.copy(pivot);
  camera.position.copy(camPos); if (shake > 0) { camera.position.x += (Math.random() - .5) * shake * .6; camera.position.y += (Math.random() - .5) * shake * .6; shake = Math.max(0, shake - dt * 2); }
  camera.lookAt(camPos.x + dir.x * 10, camPos.y + dir.y * 10, camPos.z + dir.z * 10);
  const fov = scope ? 22 : ads ? 62 : P.speed > 8 && !P.gl ? 86 : P.gl === 1 ? 92 : 80; camera.fov += (fov - camera.fov) * Math.min(1, dt * 10); camera.updateProjectionMatrix(); UI.scope(scope);
  P.pitch -= kickPitch * dt * 6; kickPitch = Math.max(0, kickPitch - dt * 0.2);
  // ---- vihar ----
  let st = null;
  if (storm) { const el = (now - stormAt) / 1000; let k = storm.mode === 'shrink' && storm.left > 0 ? Math.min(1, el / storm.left) : 0; st = { cx: storm.cx + (storm.tx - storm.cx) * k, cz: storm.cz + (storm.tz - storm.cz) * k, r: storm.r + (storm.tr - storm.r) * k, tx: storm.tx, tz: storm.tz, tr: storm.tr }; }
  world.update(dt, time, P.pos, st); world.loot.update(time, P.pos);
  const inside = !st || Math.hypot(P.pos.x - st.cx, P.pos.z - st.cz) < st.r;
  const left = storm ? Math.max(0, storm.left - (now - stormAt) / 1000) : 0;
  UI.storm(inside, storm ? `${storm.mode === 'shrink' ? 'Vihar zsugorodik' : 'Vihar ' + (storm.ph) + '. fázis'} ${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}` : 'Vihar');
  scene.fog.color.set(inside ? 0xbfe3f7 : 0x9a78c8);
  $('tAlive').textContent = String([...players.values()].filter(p => p.al !== 0).length);
  // ---- HUD ----
  if (now - lastMini > 100) { lastMini = now; UI.compass(((180 - P.yaw * 57.2958) % 360 + 360) % 360); UI.minimap(world, map, P.pos, P.yaw, st, false); if ($('bigmap').style.display === 'flex') UI.minimap(world, map, P.pos, P.yaw, st, true);
    const nr = (!buildType && alive && P.car === null && !P.gl) ? nearest() : (P.car !== null ? { txt: 'Kiszállás', col: '#fff' } : null);
    UI.prompt(nr ? `<b>[E]</b> ${nr.txt}${nr.q > 1 ? ' x' + nr.q : ''}` : (buildType && planned ? (planned.valid ? '' : 'Itt már van elem') : ''), nr && nr.col);
    if (me.use || me.rl) UI.cast((now - castStart) / castDur, castLbl); else UI.cast(null);
    refreshHudLite(); }
  // ---- állapot küldése ----
  if (now - lastSend > 50 && live && alive) { lastSend = now; const m = { t: 's', p: P.pos.toArray(), yaw: P.avYaw, pitch: P.pitch, em: P.emote >= 0 ? P.emote + 1 : 0, gl: P.gl, cr: P.crouch ? 1 : 0, ad: mouseR ? 1 : 0, bm: buildType, mv: P.speed };
    if (P.car !== null) { const c = cars.get(P.car); m.car = P.car; m.cs = [c.pos.x, c.pos.y, c.pos.z, c.yaw]; } send(m); }
  composer.render();
}
let lastHot = '';
function refreshHudLite() { const k = JSON.stringify([me.sel, buildType, matIdx, me.mats, me.slots, me.ammo]); if (k !== lastHot) { lastHot = k; refreshHud(); } }
frame();
