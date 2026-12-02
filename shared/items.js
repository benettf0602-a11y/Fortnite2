// Fortnite 2 - item adatbázis (fegyverek, fogyó dolgok, kozmetikumok) - szerver és kliens is használja
(function (root) {
  const RARITY = [
    { id: 'common',    name: 'Gyakori',     color: '#b3b3b3', mul: 1.00 },
    { id: 'uncommon',  name: 'Ritka',       color: '#4cbf3a', mul: 1.05 },
    { id: 'rare',      name: 'Különleges',  color: '#2c8bff', mul: 1.10 },
    { id: 'epic',      name: 'Epikus',      color: '#b44cff', mul: 1.15 },
    { id: 'legendary', name: 'Legendás',    color: '#ffa31a', mul: 1.21 },
    { id: 'mythic',    name: 'Mitikus',     color: '#ffd84a', mul: 1.28 },
  ];
  // type: pellets>1 => sörétes; range: max táv; spread: fok; rpm: lövés/perc; fall: sebzés-csökkenés
  const WTYPES = {
    ar:      { name: 'Gépkarabély',      dmg: 30, rpm: 330, mag: 30, reload: 2.3, spread: 1.6, pellets: 1, ammo: 'medium', head: 1.5, auto: true,  model: 'rifle',   range: 220, slotSize: 1 },
    scar:    { name: 'SCAR',             dmg: 36, rpm: 270, mag: 30, reload: 2.5, spread: 1.3, pellets: 1, ammo: 'medium', head: 1.5, auto: true,  model: 'rifle',   range: 240, slotSize: 1 },
    burst:   { name: 'Sorozatlövő',      dmg: 33, rpm: 240, mag: 30, reload: 2.4, spread: 1.0, pellets: 1, ammo: 'medium', head: 1.5, auto: false, model: 'rifle',   range: 240, slotSize: 1 },
    smg:     { name: 'Géppisztoly',      dmg: 17, rpm: 780, mag: 30, reload: 2.0, spread: 2.6, pellets: 1, ammo: 'light',  head: 1.5, auto: true,  model: 'rifle',   range: 120, slotSize: 1 },
    pump:    { name: 'Pumpás sörétes',   dmg: 11, rpm: 70,  mag: 5,  reload: 4.4, spread: 6.0, pellets: 10, ammo: 'shells', head: 2.0, auto: false, model: 'shotgun', range: 40,  slotSize: 1 },
    tac:     { name: 'Taktikai sörétes', dmg: 7,  rpm: 190, mag: 8,  reload: 5.0, spread: 5.0, pellets: 10, ammo: 'shells', head: 1.7, auto: false, model: 'shotgun', range: 40,  slotSize: 1 },
    sniper:  { name: 'Mesterlövész',     dmg: 105, rpm: 45, mag: 1,  reload: 2.8, spread: 0.1, pellets: 1, ammo: 'heavy',  head: 2.0, auto: false, model: 'rifle',   range: 400, slotSize: 1 },
    pistol:  { name: 'Pisztoly',         dmg: 24, rpm: 400, mag: 16, reload: 1.5, spread: 1.4, pellets: 1, ammo: 'light',  head: 1.8, auto: false, model: 'shotgun', range: 140, slotSize: 1 },
    deagle:  { name: 'Revolver',         dmg: 56, rpm: 130, mag: 6,  reload: 2.5, spread: 1.0, pellets: 1, ammo: 'heavy',  head: 2.0, auto: false, model: 'shotgun', range: 160, slotSize: 1 },
    dmr:     { name: 'DMR',              dmg: 52, rpm: 160, mag: 10, reload: 2.4, spread: 0.6, pellets: 1, ammo: 'medium', head: 1.8, auto: false, model: 'rifle',   range: 320, slotSize: 1 },
    lmg:     { name: 'Könnyű géppuska',  dmg: 24, rpm: 520, mag: 60, reload: 5.0, spread: 2.2, pellets: 1, ammo: 'medium', head: 1.4, auto: true,  model: 'rifle',   range: 180, slotSize: 1 },
    rocket:  { name: 'Rakétavető',       dmg: 100, rpm: 40, mag: 1,  reload: 3.5, spread: 0.3, pellets: 1, ammo: 'rockets', head: 1.0, auto: false, model: 'rifle',  range: 300, slotSize: 1, explosive: 3.5 },
  };
  const AMMO = {
    light:   { name: 'Könnyű lőszer', color: '#ffcf4a', box: 30 },
    medium:  { name: 'Közepes lőszer', color: '#69d44f', box: 30 },
    heavy:   { name: 'Nehéz lőszer',   color: '#ff6a3d', box: 6 },
    shells:  { name: 'Sörét',          color: '#ff4a4a', box: 8 },
    rockets: { name: 'Rakéta',         color: '#c24aff', box: 3 },
  };
  const MATS = {
    wood:  { name: 'Fa',    hp: 150, color: 0xb9814a, buildTime: 0.9 },
    brick: { name: 'Tégla', hp: 300, color: 0xb5503a, buildTime: 1.3 },
    metal: { name: 'Fém',   hp: 450, color: 0x9aa7b4, buildTime: 1.7 },
  };
  const CONSUMABLES = {
    bandage:  { name: 'Kötszer',          heal: 15, max: 75,  time: 3.5, stack: 15, rarity: 0, kind: 'hp' },
    medkit:   { name: 'Elsősegély doboz', heal: 100, max: 100, time: 9.0, stack: 3,  rarity: 1, kind: 'hp' },
    minishield: { name: 'Mini pajzs',     shield: 25, max: 50, time: 2.0, stack: 6, rarity: 2, kind: 'sh' },
    bigshield:  { name: 'Nagy pajzs',     shield: 50, max: 100, time: 5.0, stack: 3, rarity: 2, kind: 'sh' },
    chug:     { name: 'Chug Jug',         heal: 100, shield: 100, max: 100, time: 15, stack: 1, rarity: 4, kind: 'both' },
    slurp:    { name: 'Slurp Juice',      heal: 25, shield: 25, max: 100, time: 2.0, stack: 3, rarity: 3, kind: 'both', hot: 1 },
    apple:    { name: 'Alma',             heal: 5, max: 100, time: 1.0, stack: 6, rarity: 0, kind: 'hp' },
    banana:   { name: 'Banán',            heal: 5, max: 100, time: 1.0, stack: 6, rarity: 0, kind: 'hp' },
    coconut:  { name: 'Kókusz',           shield: 10, max: 100, time: 1.0, stack: 6, rarity: 0, kind: 'sh' },
    mushroom: { name: 'Gomba',            shield: 5, max: 100, time: 1.0, stack: 6, rarity: 0, kind: 'sh' },
    grenade:  { name: 'Gránát',           dmg: 100, radius: 4.5, stack: 6, rarity: 1, kind: 'nade' },
  };

  // ---------------- 300+ tétel generálása ----------------
  const ITEMS = {};
  const list = [];
  function add(it) { ITEMS[it.id] = it; list.push(it); }
  for (const [tid, t] of Object.entries(WTYPES)) {
    // minden fegyver: ritkaságok szerint (ar/scar: 6, többi: 5 vagy 6)
    RARITY.forEach((r, ri) => {
      if (ri === 5 && !['ar', 'scar', 'pump', 'sniper', 'smg'].includes(tid)) return;
      if (tid === 'rocket' && ri < 2) return;
      add({ id: `w_${tid}_${r.id}`, cat: 'weapon', wtype: tid, name: `${r.name} ${t.name}`, rarity: ri,
            dmg: Math.round(t.dmg * r.mul * 10) / 10, mag: t.mag, rpm: t.rpm, reload: t.reload / (1 + ri * 0.02), spread: t.spread * (1 - ri * 0.04) });
    });
  }
  for (const [cid, c] of Object.entries(CONSUMABLES)) add(Object.assign({ id: 'c_' + cid, cat: 'consumable', cid }, c));
  for (const [aid, a] of Object.entries(AMMO)) add({ id: 'a_' + aid, cat: 'ammo', aid, name: a.name, rarity: 0 });
  for (const [mid, m] of Object.entries(MATS)) add({ id: 'm_' + mid, cat: 'material', mid, name: m.name, rarity: 0 });

  [['Renegade Raider', 'renegade'], ['Renegade Raider (szezon)', 'raider2'], ['Ruby', 'ruby'], ['Aura', 'aura'], ['Mae', 'mae'], ['Stormtrooper', 'storm']].forEach(([n, w]) => add({ id: 'char_' + w, cat: 'character', name: n, rarity: 4, which: w }));
  // Kozmetikumok (valódi hatással: szín, animáció, kinézet)
  const COLORS = ['Piros','Kék','Zöld','Sárga','Lila','Narancs','Rózsaszín','Türkiz','Fekete','Fehér','Arany','Ezüst','Bordó','Tengerkék','Lime','Magenta','Barna','Szürke','Korall','Menta'];
  const HEX = [0xd83a3a,0x2d6cdf,0x3fae43,0xf2c230,0x8a4ad8,0xf08a24,0xf07ab8,0x2cc7c2,0x222226,0xf2f2f2,0xe0b332,0xc3c8d0,0x7a1f2f,0x1d3f8a,0x9be32d,0xd02da8,0x7b5230,0x777c83,0xff7f6e,0x7de0b8];
  const SKINS = ['Renegade Raider','Ghoul','Skull','Drift','Jonesy','Peely','Fishstick','Cuddle','Midas','Raven','Catalyst','Omega','Sparkle','Havoc','Bandolier','Tomato','Blue Squire','Black Knight','Rex','Ramirez'];
  COLORS.forEach((c, i) => add({ id: 'skin_' + i, cat: 'skin', name: `${SKINS[i]} (${c})`, rarity: 1 + (i % 5), tint: HEX[i], hat: i % 5 }));
  COLORS.forEach((c, i) => add({ id: 'skin2_' + i, cat: 'skin', name: `${SKINS[(i + 7) % 20]} – ${c} stílus`, rarity: 1 + ((i + 2) % 5), tint: HEX[(i + 9) % 20], hat: (i + 2) % 5 }));
  const PICK = ['Szokásos csákány','Sarló','Tűzcsákány','Jégcsákány','Kard','Bárd','Kalapács','Lapát','Villa','Ásó','Fejsze','Kúszó','Neon','Rozsdás','Kristály'];
  PICK.forEach((n, i) => add({ id: 'pick_' + i, cat: 'pickaxe', name: n, rarity: i % 5, tint: HEX[(i * 3) % 20], shape: i % 4 }));
  COLORS.slice(0, 15).forEach((c, i) => add({ id: 'pick2_' + i, cat: 'pickaxe', name: `${c} csákány`, rarity: (i + 1) % 5, tint: HEX[i], shape: (i + 1) % 4 }));
  const GLID = ['Ejtőernyő','Sárkány','Esernyő','Pelikán','Szivárvány','Űrhajó','Papírsárkány','Denevér','Lángszárny','Kristályszárny'];
  GLID.forEach((n, i) => add({ id: 'glider_' + i, cat: 'glider', name: n, rarity: i % 5, tint: HEX[(i * 2) % 20] }));
  COLORS.forEach((c, i) => add({ id: 'glider2_' + i, cat: 'glider', name: `${c} vitorla`, rarity: i % 4, tint: HEX[i] }));
  const BACK = ['Hátizsák','Pajzs','Szárny','Rakéta','Kard','Sárkányfarok','Tök','Plüss','Rádió','Lámpás'];
  BACK.forEach((n, i) => add({ id: 'back_' + i, cat: 'backbling', name: n, rarity: i % 5, tint: HEX[(i * 5) % 20], shape: i % 5 }));
  COLORS.slice(0, 20).forEach((c, i) => add({ id: 'back2_' + i, cat: 'backbling', name: `${c} hátizsák`, rarity: i % 4, tint: HEX[i], shape: i % 5 }));
  const EMOTES = ['Floss','Táncolj','Ugrálj','Pörgés','Taps','Mutogass','Bólints','Integetés','Szalutálás','Győzelmi tánc','Karate','Moonwalk','Robot','Kacsa','Gólyaláb','Kar-körzés','Fejrázás','Vállvonogatás','Cica','Hurrá'];
  EMOTES.forEach((n, i) => add({ id: 'emote_' + i, cat: 'emote', name: n, rarity: i % 5, anim: i % 10 }));
  for (let i = 0; i < 20; i++) add({ id: 'emote2_' + i, cat: 'emote', name: `${EMOTES[i]} 2.0`, rarity: (i + 2) % 5, anim: (i + 5) % 10 });
  COLORS.forEach((c, i) => add({ id: 'wrap_' + i, cat: 'wrap', name: `${c} fegyverfólia`, rarity: i % 5, tint: HEX[i] }));
  ['Csíkos','Pöttyös','Kockás','Lángoló','Jeges','Galaxis','Káró','Hullámos','Rácsos','Szivárvány'].forEach((n, i) => add({ id: 'wrap2_' + i, cat: 'wrap', name: `${n} fólia`, rarity: i % 5, tint: HEX[(i * 7) % 20] }));
  ['Szikra','Füst','Szivárvány','Tűz','Jég','Neon','Arany','Sötét','Szív','Csillag'].forEach((n, i) => add({ id: 'trail_' + i, cat: 'contrail', name: `${n} csóva`, rarity: i % 5, tint: HEX[(i * 3 + 1) % 20] }));
  ['Pajzs','Pisztoly','Csillag','Koponya','Láng','Villám','Korona','Szív','Sárkány','Tigris'].forEach((n, i) => add({ id: 'spray_' + i, cat: 'spray', name: `${n} graffiti`, rarity: i % 4, tint: HEX[(i * 11) % 20] }));
  ['Egyszerű','Kék','Piros','Arany','Gyémánt','Neon','Retro','Pixel','Lángoló','Galaxis'].forEach((n, i) => add({ id: 'ui_' + i, cat: 'banner', name: `${n} zászló`, rarity: i % 5, tint: HEX[(i * 13) % 20] }));
  ['Csillogó','Piros','Neon','Szív','Hó','Eső','Villám','Tűz','Arany','Kristály'].forEach((n, i) => add({ id: 'hit_' + i, cat: 'hitmark', name: `${n} találatjelző`, rarity: i % 4, tint: HEX[(i * 17) % 20] }));
  ['Alap','Szellem','Robot','Vadász','Ninja','Űrhajós','Lovag','Kalóz','Cowboy','Királyi'].forEach((n, i) => add({ id: 'hat_' + i, cat: 'hat', name: `${n} fejfedő`, rarity: i % 5, hat: i }));

  const api = { RARITY, WTYPES, AMMO, MATS, CONSUMABLES, ITEMS, list, cats: ['character','skin','pickaxe','glider','backbling','emote','wrap','contrail','spray','banner','hitmark','hat'] };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.F2 = api;
})(typeof window !== 'undefined' ? window : globalThis);
