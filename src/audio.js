// Sound effects are synthesised; the voice is pre-recorded clips in /voice.
import { settings } from './settings.js';
import pools from './pools.json';
import lines from '../public/voice/lines.json';

let ac = null, gotCtx;
// clips download early but decode only once something has made the audio context (a key press, usually)
const hasCtx = new Promise((r) => (gotCtx = r));
const ctx = () => ac || (gotCtx(), (ac = new AudioContext()));
const buffers = new Map();
let voiceGain = null, sfxGain = null, musicGain = null;
let speaking = null;

function buses() {
  if (sfxGain) return;
  const c = ctx();
  sfxGain = c.createGain(); sfxGain.connect(c.destination);
  voiceGain = c.createGain(); voiceGain.gain.value = 1.1; voiceGain.connect(c.destination);
  musicGain = c.createGain(); musicGain.gain.value = 0.0; musicGain.connect(c.destination);
}

export function unlock() {
  buses();
  return ctx().resume();
}

// bump when clips are remade, so browsers drop their cached copies
const VOICE_V = 2;
const loading = new Map();
function fetchVoice(id) {
  if (!loading.has(id)) loading.set(id, fetch(`/voice/${id}.mp3?v=${VOICE_V}`).then((r) => r.arrayBuffer()).then((b) => hasCtx.then(() => ctx().decodeAudioData(b)))
    .then((buf) => buffers.set(id, buf), () => loading.delete(id)));
  return loading.get(id);
}

// preloading waits for the first drawn frame, so audio setup never delays it; a line asked for sooner fetches itself
let voiceReady;
const idle = new Promise((r) => (voiceReady = r));
export const afterFirstFrame = () => setTimeout(voiceReady, 0);
export function loadVoice(ids) {
  return idle.then(() => Promise.all(ids.map(fetchVoice)));
}

// A random clip from a pool such as 'p' (praise), never the same one twice in a row.
const lastPick = {};
export function any(pool) {
  const n = pools[pool] || 0;
  if (!n) return null;
  let i;
  do i = Math.floor(Math.random() * n); while (n > 1 && i === lastPick[pool]);
  lastPick[pool] = i;
  return `${pool}_${i}`;
}
export const poolIds = (pool) => Array.from({ length: pools[pool] || 0 }, (_, i) => `${pool}_${i}`);

// Plays one clip. A newer line cuts the old one, and a cut line's promise never resolves, so its follow-ups are dropped.
// Optional lines (opt) only play into silence.
let ticket = 0;
export function say(id, { after = 0, opt = false } = {}) {
  if (!settings.voice || !id || (opt && speaking)) return Promise.resolve();
  const t = ++ticket;
  return play(id, after, t);
}
function play(id, after, t) {
  buses();
  const buf = buffers.get(id);
  // a clip still loading plays when it arrives, unless another line was asked for meanwhile
  // a missing clip is skipped so the lines after it still play
  if (!buf) return fetchVoice(id).then(() => t !== ticket ? new Promise(() => {}) : buffers.get(id) ? play(id, after, t) : undefined);
  const old = speaking;
  speaking = null;
  try { old?.stop(); } catch {}
  const s = ctx().createBufferSource();
  s.buffer = buf;
  s.connect(voiceGain);
  s.start(ctx().currentTime + after);
  speaking = s;
  caption(id, after);
  // duck the music under speech
  musicGain.gain.setTargetAtTime(settings.music ? 0.02 : 0, ctx().currentTime, 0.05);
  return new Promise((res) => (s.onended = () => {
    if (speaking !== s) return;
    speaking = null;
    caption(null);
    musicGain.gain.setTargetAtTime(settings.music ? 0.06 : 0, ctx().currentTime, 0.3);
    res();
  }));
}

// Each spoken line shows as a caption, tinted by who says it.
const capEl = document.querySelector('.say');
let capTimer;
function caption(id, after = 0) {
  clearTimeout(capTimer);
  if (!id) { capTimer = setTimeout(() => capEl.classList.remove('on'), 600); return; }
  const l = id.match(/^l_(.)$/);
  const text = l ? (settings.capitals ? l[1].toUpperCase() : l[1]) : lines[id] || '';
  capTimer = setTimeout(() => {
    capEl.textContent = text;
    capEl.dataset.who = /^(sn|sh|sm|sg|sy)_/.test(id) ? 'snake' : /^(bi|bh|bg)_/.test(id) ? 'boss' : '';
    capEl.classList.toggle('letter', !!l);
    capEl.classList.add('on');
  }, after * 1000);
}

export function tone(f0, f1, dur, type = 'sine', vol = 0.12, delay = 0, dest) {
  if (!settings.sound && dest !== musicGain) return;
  buses();
  const c = ctx(), t = c.currentTime + delay;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(dest || sfxGain); o.start(t); o.stop(t + dur + 0.05);
}

let noiseBuf = null;
export function noise(dur, freq, q = 1, vol = 0.1, type = 'bandpass', delay = 0) {
  if (!settings.sound) return;
  buses();
  const c = ctx(), t = c.currentTime + delay;
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate * 1.5, c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = c.createBufferSource(); s.buffer = noiseBuf;
  const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(sfxGain);
  s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
}

// A wooden clack: two short knocks of filtered noise plus a hollow body tone.
export const clack = (delay = 0, pitch = 1) => {
  noise(0.04, 2800 * pitch, 6, 0.22, 'bandpass', delay);
  tone(420 * pitch, 300 * pitch, 0.07, 'triangle', 0.07, delay);
};

export const sfx = {
  shoot: () => { tone(500, 900, 0.07, 'triangle', 0.06); noise(0.06, 1200, 1.2, 0.08); },
  // each block in a word knocks a step higher, so a word plays a little tune
  hit: (i = 0) => { const k = Math.pow(2, [0, 2, 4, 5, 7, 9, 11, 12][i % 8] / 12); clack(0, k); tone(330 * k, 260 * k, 0.12, 'triangle', 0.09); },
  wrong: () => { noise(0.5, 5200, 0.6, 0.06, 'highpass'); tone(160, 120, 0.18, 'sine', 0.05); },
  bead: (i = 0) => clack(0.04 + i * 0.05, 1.2 + Math.random() * 0.3),
  defeat: () => {
    for (let i = 0; i < 7; i++) clack(i * 0.045, 0.8 + Math.random() * 0.6);
    [523, 659, 784, 1046].forEach((f, i) => tone(f, f, 0.18, 'triangle', 0.07, 0.12 + i * 0.07));
  },
  whistle: (len = 0.5) => {
    tone(880, 900, len, 'sine', 0.06); tone(1108, 1130, len, 'sine', 0.05);
    noise(len, 2400, 2, 0.05, 'bandpass');
  },
  chuff: () => noise(0.12, 600, 0.8, 0.05, 'lowpass'),
  star: (i) => tone(880 * Math.pow(1.26, i), 880 * Math.pow(1.26, i), 0.25, 'triangle', 0.08, i * 0.18),
  thud: () => { tone(90, 50, 0.3, 'sine', 0.2); noise(0.2, 300, 1, 0.15, 'lowpass'); },
};

// A small music-box loop that plays under the game; off unless chosen.
let musicTimer = null;
const TUNE = [72, 76, 79, 76, 74, 77, 81, 77, 72, 76, 79, 84, 83, 79, 77, 74];
export function music(on) {
  buses();
  clearInterval(musicTimer);
  musicGain.gain.setTargetAtTime(on ? 0.06 : 0, ctx().currentTime, 0.3);
  if (!on) return;
  let i = 0;
  musicTimer = setInterval(() => {
    if (!settings.music) return;
    const n = TUNE[i++ % TUNE.length], f = 440 * Math.pow(2, (n - 69) / 12);
    tone(f, f, 0.9, 'sine', 0.5, 0, musicGain);
    tone(f * 2, f * 2, 0.4, 'sine', 0.12, 0, musicGain);
  }, 340);
}
