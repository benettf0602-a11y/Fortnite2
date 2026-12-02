// Egyszerű, szintetizált hangok (nincs külső hangfájl)
let ctx = null, master = null;
function ac() { if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination); } if (ctx.state === 'suspended') ctx.resume(); return ctx; }
function noise(dur, f0, f1, vol, type = 'lowpass') {
  const a = ac(), n = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
  const s = a.createBufferSource(); s.buffer = buf; const f = a.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(f0, a.currentTime); f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), a.currentTime + dur);
  const g = a.createGain(); g.gain.value = vol; s.connect(f); f.connect(g); g.connect(master); s.start();
}
function tone(freq, dur, vol, type = 'sine', slide = 0) {
  const a = ac(), o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.setValueAtTime(freq, a.currentTime);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), a.currentTime + dur);
  g.gain.setValueAtTime(vol, a.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur); o.connect(g); g.connect(master); o.start(); o.stop(a.currentTime + dur);
}
export const sfx = {
  unlock: () => ac(),
  shot(t, vol = 1) { if (t === 'pump' || t === 'tac') { noise(0.28, 2400, 200, 0.9 * vol); tone(90, 0.2, 0.5 * vol, 'sawtooth', 0.4); } else if (t === 'sniper') { noise(0.5, 3000, 120, 1 * vol); tone(60, 0.4, 0.6 * vol, 'sine', 0.5); } else if (t === 'rocket') { noise(0.5, 1200, 100, 0.9 * vol); tone(120, 0.5, 0.5 * vol, 'sawtooth', 0.3); } else if (t === 'smg' || t === 'pistol' || t === 'deagle') { noise(0.12, 4200, 400, 0.6 * vol); tone(180, 0.08, 0.25 * vol, 'square', 0.5); } else { noise(0.16, 3600, 300, 0.7 * vol); tone(140, 0.1, 0.3 * vol, 'square', 0.5); } },
  hit(head) { tone(head ? 1500 : 900, 0.07, 0.25, 'triangle'); },
  kill() { tone(500, 0.15, 0.3, 'sawtooth', 2); setTimeout(() => tone(900, 0.2, 0.3, 'sawtooth'), 90); },
  build() { noise(0.12, 700, 120, 0.8, 'lowpass'); tone(110, 0.1, 0.3, 'square', 0.6); },
  edit() { tone(700, 0.05, 0.15, 'square'); },
  harvest(c) { noise(0.1, 2000, 300, 0.7, 'bandpass'); tone(c ? 1200 : 400, 0.1, 0.2, 'triangle'); },
  swing() { noise(0.18, 500, 2000, 0.25, 'highpass'); },
  pickup() { tone(660, 0.07, 0.2, 'sine'); setTimeout(() => tone(990, 0.09, 0.2, 'sine'), 60); },
  chest() { tone(300, 0.3, 0.3, 'triangle', 2.5); noise(0.3, 3000, 1000, 0.3, 'highpass'); },
  boom() { noise(0.9, 900, 60, 1); tone(55, 0.7, 0.8, 'sine', 0.5); },
  reload() { noise(0.06, 3000, 800, 0.5); setTimeout(() => noise(0.06, 2000, 600, 0.5), 400); },
  hurt() { tone(160, 0.2, 0.35, 'sawtooth', 0.5); },
  empty() { tone(300, 0.04, 0.2, 'square'); },
  heal() { tone(520, 0.12, 0.2, 'sine', 1.5); },
  jump() { noise(0.06, 600, 300, 0.2); },
};
