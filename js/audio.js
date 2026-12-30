// All sound is synthesised. The score gains layers as trance rises.
import { ACTS } from './content.js';
let ac, out, mus, fx, nz, on = true, next = 0, step = 0;
export const A = { day: false, act: 0, heat: 0, boss: false, low: false };
// Asleep means silent: the whole audio clock stops, so nothing plays or queues up until the player is back
let asleep = false;
// sound sleeps when the game is out of sight, and when it is muted
let hush = false; const quiet = () => asleep || hush;
function settle() { if (!ac) return; const v = quiet(); (v ? ac.suspend() : ac.resume()).then(() => { if (quiet() !== v) settle(); }).catch(() => {}); }
export function sleep(v) { asleep = v; settle(); }
export function start() {
  if (quiet()) return;
  if (ac) { if (ac.state !== 'running') ac.resume().catch(() => {}); return; }
  const K = window.AudioContext || window.webkitAudioContext; if (!K) return;
  ac = new K(); out = ac.createDynamicsCompressor(); const m = ac.createGain(); m.gain.value = on ? .8 : 0; A.master = m; out.connect(m); m.connect(ac.destination);
  mus = ac.createGain(); mus.gain.value = .5; fx = ac.createGain(); fx.gain.value = .75; fx.connect(out);
  A.lp = ac.createBiquadFilter(); A.lp.type = 'lowpass'; A.lp.frequency.value = 9000; mus.connect(A.lp); A.lp.connect(out);
  const d = ac.createDelay(1), g = ac.createGain(); d.delayTime.value = .33; g.gain.value = .38; mus.connect(d); d.connect(g); g.connect(d); g.connect(A.lp);
  nz = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const b = nz.getChannelData(0); for (let i = 0; i < b.length; i++) b[i] = Math.random() * 2 - 1;
  next = ac.currentTime + .1; setInterval(tick, 60);
}
export function mute(v) { on = !v; hush = !!v; if (A.master) A.master.gain.value = on ? .8 : 0; settle(); }
const hz = n => 440 * 2 ** ((n - 69) / 12);
function tone(t, f, len, vol, type = 'triangle', f2, bus = fx) { if (!ac || hush) return; const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .006); g.gain.exponentialRampToValueAtTime(.0008, t + len); o.connect(g); g.connect(bus); o.start(t); o.stop(t + len + .02); }
function noise(t, len, vol, f, q = 1, type = 'bandpass', f2, bus = fx) { if (!ac || hush) return; const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = nz; b.type = type; b.frequency.setValueAtTime(f, t); if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + len); b.Q.value = q; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t + len); s.connect(b); b.connect(g); g.connect(bus); s.start(t, Math.random() * .5); s.stop(t + len); }
function tick() {
  if (!ac || quiet() || ac.state !== 'running') return; if (next < ac.currentTime - .5) next = ac.currentTime;
  while (next < ac.currentTime + .15) {
    const a = A.day ? { root: 48, scale: [0, 2, 4, 5, 7, 9, 11] } : ACTS[A.act], S = a.scale, h = A.heat, i = step % 16, bar = step >> 4, len = 60 / (A.boss ? 138 : 122) / 4, r = a.root + [0, 0, S[3] - 12, S[1]][(bar >> 1) % 4];
    if (h >= 0) {
      if (i % 4 === 0 && (h > 0 || i === 0)) tone(next, 120, .22, .75, 'sine', 42, mus);
      if (h > 0 && [0, 3, 6, 10, 11, 14].includes(i)) tone(next, hz(r - 12), len * 1.7, .3, 'sawtooth', 0, mus);
      if (h > 1 && i % 2 === 0) noise(next, .04, .13, 8000, 1, 'highpass', 0, mus);
      if (h > 1 && (i === 4 || i === 12)) { noise(next, .13, .28, 1900, .8, 'bandpass', 0, mus); tone(next, 210, .09, .2, 'triangle', 120, mus); }
      if (h > 2 || i % 4 === 2) { const n = S[(step * 3 + (bar % 4) * 2) % 7] + ((step * 5) % 3 === 0 ? 12 : 0); tone(next, hz(r + 24 + n), .16, h > 2 ? .11 : .07, h > 3 ? 'square' : 'triangle', 0, mus); }
    }
    if (i === 0) { tone(next, hz(r), len * 17, .12, 'sine', 0, mus); tone(next, hz(r + 7.06), len * 17, .06, 'triangle', 0, mus); if (h <= 0 && bar % 2) tone(next, hz(r + 24 + S[(bar * 3) % 7]), 2.2, .1, 'sine', 0, mus); }
    next += len; step++;
  }
}
const T = () => ac ? ac.currentTime : 0;
export const sfx = {
  bird: () => { const t = T(), f = 1900 + Math.random() * 1500, n = 2 + Math.random() * 4 | 0; for (let i = 0; i < n; i++) tone(t + i * .11, f * (1 + (i % 2) * .16), .08, .045, 'sine', f * (.86 + Math.random() * .4)); },
  string: () => { const t = T(); tone(t, 880, .3, .16, 'sawtooth', 640); tone(t, 1330, .2, .08, 'triangle', 1180); },
  clang: () => { const t = T(); [1180, 1790, 2630].forEach((f, i) => tone(t, f, .22 - i * .04, .1, 'triangle', f * .97)); noise(t, .05, .25, 5200, 2); }, wood: () => { const t = T(); tone(t, 420, .09, .5, 'square', 210); tone(t + .1, 340, .1, .45, 'square', 170); noise(t, .06, .4, 1100, 3); },
  swing: n => noise(T(), .12, .3, 900 + n * 350, 1.4, 'bandpass', 3200),
  hit: (n, big) => { const t = T(); noise(t, .09, big ? .75 : .5, 1500, .7, 'bandpass', 300); tone(t, big ? 170 : 240, .13, .5, 'square', 55); tone(t, hz(72 + ACTS[A.act].scale[n % 7] + 12 * (n / 7 % 2 | 0)), .16, .16); },
  kill: () => { const t = T(); noise(t, .3, .55, 700, .6, 'lowpass', 90); tone(t, 330, .3, .3, 'sawtooth', 50); },
  dash: () => { noise(T(), .2, .4, 500, .9, 'bandpass', 5000); },
  slip: () => { const t = T(); [0, 7, 12, 19].forEach((n, i) => tone(t + i * .035, hz(76 + n), .4, .16, 'sine')); },
  hurt: () => { const t = T(); tone(t, 150, .4, .8, 'sawtooth', 38); noise(t, .3, .7, 500, .5, 'lowpass', 80); },
  flare: () => { const t = T(); tone(t, 60, .9, .9, 'sine', 26); noise(t, .8, .7, 3000, .4, 'lowpass', 80); [0, 5, 12].forEach(n => tone(t, hz(60 + n), .8, .15, 'sawtooth', hz(72 + n))); },
  shoot: () => tone(T(), 620, .14, .13, 'square', 240), warn: () => tone(T(), 300, .16, .1, 'sine', 520), beam: () => { tone(T(), 900, .35, .25, 'sawtooth', 90); noise(T(), .3, .3, 4000, 1); },
  slam: () => { const t = T(); tone(t, 90, .5, .9, 'sine', 28); noise(t, .35, .6, 300, .5, 'lowpass', 60); },
  seal: () => tone(T(), 110, .5, .45, 'triangle', 55), clear: () => [0, 4, 7, 12].forEach((n, i) => tone(T() + i * .07, hz(64 + ACTS[A.act].scale[i * 2 % 7] + (i > 2 ? 12 : 0)), .5, .17, 'triangle')),
  gift: () => [0, 7, 12, 16, 24].forEach((n, i) => tone(T() + i * .06, hz(60 + n), .9, .14, 'sine')), pick: () => tone(T(), 700, .2, .22, 'sine', 1400), tap: () => tone(T(), 420, .06, .18, 'triangle'),
  stone: () => { noise(T(), 1.1, .4, 240, .7, 'lowpass', 90); tone(T() + .1, hz(52), 1.8, .2, 'sine'); tone(T() + .1, hz(53), 1.8, .1, 'sine'); },
  fall: () => noise(T(), 1.8, .45, 200, .7, 'bandpass', 1500), die: () => { const t = T(); tone(t, 220, 1.6, .5, 'sawtooth', 27); noise(t, 1.2, .5, 900, .5, 'lowpass', 60); },
};
