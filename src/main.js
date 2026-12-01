import * as THREE from 'three';
import { makeStage, dressWorld, Particles, UP, PAINT, rand } from './scene.js';
import { Snake, Boss } from './snake.js';
import { WORLDS, FINGER } from './levels.js';
import { settings, save } from './settings.js';
import { unlock, loadVoice, say, sfx, music } from './audio.js';
import { makeHud, openMap, openGrown, stopId, unlocked } from './hud.js';

const stage = makeStage(document.querySelector('canvas'));
const { renderer, scene, camera, curve } = stage;
const game = { scene, camera, curve, particles: new Particles(scene), u: 0.0 };
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

// the engine: red boiler and chimney at the bottom of the view
const red = new THREE.MeshStandardMaterial({ color: '#d8392b', roughness: 0.35 });
const boiler = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.9, 24), red);
boiler.rotation.x = Math.PI / 2; boiler.position.set(0, -0.6, -0.95);
const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.05, 0.22, 16), new THREE.MeshStandardMaterial({ color: '#222', roughness: 0.4 }));
chimney.position.set(0, -0.42, -1.3);
camera.add(boiler, chimney);
const puffGeo = new THREE.SphereGeometry(0.06, 10, 8);
const comboMats = PAINT.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 }));

const hud = makeHud({ onKeyTap: (k) => handleKey(k) });

// --- run state
let cur = { w: 0, s: 0 };
let queue = [], qi = 0, snake = null, spawnAt = 0, worldShown = -1;
let wrongs = 0, missRow = 0, combo = 0, idle = 0, lastHelp = 0;
let speed = 0, mode = 'play', shake = 0, started = false;
let doneNext = null;

const itemVoice = (item) => (item == null ? 'm_1' : item === ' ' ? 'fg_8' : item.length === 1 ? `l_${item}` : `w_${item.replace(/ /g, '_')}`);
const totalStars = () => Object.values(settings.progress).reduce((a, b) => a + b, 0);

function firstOpenStop() {
  for (let w = 0; w < WORLDS.length; w++) {
    for (let s = 0; s < WORLDS[w].stops.length; s++) if (!settings.progress[stopId(w, s)]) return { w, s };
    if (!settings.progress[`${WORLDS[w].id}-boss`]) return { w, s: 'boss' };
  }
  return { w: 0, s: 0 };
}

function startStop(w, s) {
  cur = { w, s };
  hud.hideDone();
  snake?.group && scene.remove(snake.group);
  snake = null;
  if (worldShown !== w) {
    dressWorld(stage, WORLDS[w].id);
    worldShown = w;
    if (started) say(`world_${WORLDS[w].id}`);
  }
  wrongs = 0; missRow = 0; combo = 0;
  mode = 'play';
  const world = WORLDS[w];
  if (s === 'boss') {
    queue = []; qi = 0;
    hud.where(`${world.name} · ${world.boss.name}`);
    hud.beads(0, 0, PAINT);
    spawnAt = performance.now() + 900;
  } else {
    queue = world.stops[s].items; qi = 0;
    hud.where(`${world.name} · ${s + 1}`);
    hud.beads(queue.length, 0, PAINT);
    hud.boss(null);
    spawnAt = performance.now() + (started ? 1200 : 200);
    const words = queue.map(itemVoice);
    loadVoice([...new Set(words)]);
  }
  hud.stars(totalStars());
}

function spawnU(dist) {
  let u = game.u + dist / curve.length;
  for (let i = 0; i < 20; i++) {
    const f = curve.frame(u);
    const nearTunnel = stage.tunnelAts?.some((a) => Math.abs(((u - a + 1.5) % 1) - 0.5) < 3.5 / curve.length);
    if (f.p.y < 0.05 && !nearTunnel) break;
    u += 1.5 / curve.length;
  }
  return u;
}

function spawn() {
  if (cur.s === 'boss') {
    const b = WORLDS[cur.w].boss;
    snake = new Boss(game, b, spawnU(13), onBossStage);
    hud.boss(b.name, 'Knock off its blocks');
    say(`boss_${WORLDS[cur.w].id}`).then(() => mode === 'play' && say('armour'));
    sfx.thud();
  } else {
    const item = queue[qi];
    snake = new Snake(game, item, spawnU(9), qi % 2 ? 1 : -1);
    if (started) say(itemVoice(item), { after: 0.15 });
  }
  snake.onGone = onSnakeGone;
  idle = 0;
  hud.setNext(snake.next());
}

function onBossStage(what) {
  const b = WORLDS[cur.w].boss;
  if (what === 'words') { hud.boss(b.name, 'Type its words'); say('bosswords').then(() => say(itemVoice(snake.seq))); }
  if (what === 'word') say(itemVoice(snake.seq));
  if (what === 'dash') { hud.boss(b.name, 'It is coming! Quick!'); say('dash'); sfx.whistle(0.8); }
  if (what === 'bump') { sfx.thud(); shake = 0.5; }
  hud.setNext(snake.next());
}

function onSnakeGone() {
  if (cur.s === 'boss') {
    hud.boss(null);
    say('bosswin');
    for (let i = 0; i < 4; i++) setTimeout(() => sfx.whistle(0.25), 400 + i * 300);
    finishStop(3, true);
    return;
  }
  qi++;
  hud.beads(queue.length, qi, PAINT);
  if (qi >= queue.length) {
    finishStop(wrongs <= 2 ? 3 : wrongs <= 6 ? 2 : 1, false);
  } else {
    if (Math.random() < 0.55) say(`p_${Math.floor(rand(0, 6))}`);
    spawnAt = performance.now() + 900;
  }
  hud.setNext(null);
}

function finishStop(st, boss) {
  mode = 'done';
  snake = null;
  hud.setNext(null);
  const world = WORLDS[cur.w];
  const id = boss ? `${world.id}-boss` : stopId(cur.w, cur.s);
  settings.progress[id] = Math.max(settings.progress[id] || 0, st);
  save();
  hud.stars(totalStars());
  let next;
  if (!boss && cur.s + 1 < world.stops.length) next = { w: cur.w, s: cur.s + 1 };
  else if (!boss) next = { w: cur.w, s: 'boss' };
  else if (cur.w + 1 < WORLDS.length) next = { w: cur.w + 1, s: 0 };
  else next = { w: 0, s: 0, finale: true };
  doneNext = next;
  const sub = boss
    ? (next.finale ? 'You beat every snake in the playroom!' : `Next stop: ${WORLDS[next.w].name}`)
    : next.s === 'boss' ? `Next: ${world.boss.name}, the big snake!` : `Next: ${world.stops[next.s].name}`;
  setTimeout(() => {
    hud.showDone({ title: boss ? `You beat ${world.boss.name}!` : 'All done!', stars: st, sub });
    [0, 1, 2].forEach((i) => i < st && setTimeout(() => sfx.star(i), 250 + i * 220));
    if (!boss) say('stopdone');
  }, boss ? 1400 : 700);
}

function goOn() {
  if (mode !== 'done' || !doneNext) return;
  const n = doneNext; doneNext = null;
  startStop(n.w, n.s);
}

// --- shots: a little letter tile flies from the key to the block
function fire(k) {
  const target = snake;
  const r = hud.keyRect(k);
  const to = target.targetPoint().project(camera);
  const tx = (to.x * 0.5 + 0.5) * innerWidth, ty = (-to.y * 0.5 + 0.5) * innerHeight;
  const seqId = target.seqId;
  target.pending++;
  const land = () => {
    if (target.gone || target.seqId !== seqId) return;
    target.pending = Math.max(0, target.pending - 1);
    target.hit();
    if (!target.gone && target === snake) hud.setNext(snake.next());
  };
  if (!r || reduced) { setTimeout(land, 60); return; }
  const el = document.createElement('div');
  el.className = 'fly';
  el.textContent = k === ' ' ? '' : settings.capitals ? k.toUpperCase() : k;
  el.style.background = getComputedStyle(hud.keyEl(k)).getPropertyValue('--fc');
  document.body.append(el);
  const x0 = r.left + r.width / 2, y0 = r.top + r.height / 2;
  const mx = (x0 + tx) / 2, my = Math.min(y0, ty) - 80;
  el.animate([
    { transform: `translate(${x0}px, ${y0}px) scale(1)` },
    { transform: `translate(${mx}px, ${my}px) scale(0.9) rotate(180deg)`, offset: 0.55 },
    { transform: `translate(${tx}px, ${ty}px) scale(0.45) rotate(360deg)` },
  ], { duration: 260, easing: 'cubic-bezier(.3,.1,.5,1)' }).onfinish = () => { el.remove(); land(); };
  el.style.left = '0'; el.style.top = '0';
}

function handleKey(k) {
  if (!started) {
    started = true;
    unlock();
    music(settings.music);
    loadVoice(['hello', 'm_0', 'm_1', 'combo', 'stopdone', ...Array.from({ length: 9 }, (_, i) => `fg_${i}`), ...Array.from({ length: 6 }, (_, i) => `p_${i}`)]);
    if (!settings.progress['rug-0']) say('hello').then(() => snake && !snake.gone && say(itemVoice(snake.next())));
    else if (snake) say(itemVoice(snake.seq));
    if (!snake || k !== snake.next()) return;
  }
  if (mode === 'done') { if (k === ' ') goOn(); return; }
  if (!snake || snake.gone || snake.done) { hud.press(k, true); return; }
  const want = snake.next();
  if (k === want) {
    hud.press(k, true);
    sfx.shoot();
    fire(k);
    missRow = 0; idle = 0; combo++;
    hud.help(false);
    if (combo % 8 === 0) {
      sfx.whistle(0.4);
      const p = chimney.getWorldPosition(new THREE.Vector3());
      game.particles.burst(p, { count: 14, geo: puffGeo, mats: comboMats, speed: 1.2, up: 1.8, gravity: -0.3, life: 1.4, size: 1.4 });
      if (combo % 24 === 0) say('combo');
    }
    hud.setNext(snake.done ? null : snake.next());
  } else {
    hud.press(k, false);
    snake.wrong();
    sfx.wrong();
    document.body.classList.remove('nudge'); void document.body.offsetWidth; document.body.classList.add('nudge');
    wrongs++; missRow++; combo = 0;
    if (missRow >= 2) {
      hud.help(true);
      const now = performance.now();
      if (now - lastHelp > 2500) { lastHelp = now; say(`fg_${FINGER[want]}`).then(() => say(itemVoice(want === ' ' ? ' ' : want))); }
    }
  }
}

addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const panelOpen = !document.querySelector('.panel.map').hidden || !document.querySelector('.panel.grown').hidden;
  if (e.key === 'Escape') { document.querySelectorAll('.panel').forEach((p) => (p.hidden = true)); return; }
  if (panelOpen) return;
  if (e.key === 'Enter' && mode === 'done') { e.preventDefault(); goOn(); return; }
  if (e.key.length !== 1) return;
  e.preventDefault();
  handleKey(e.key.toLowerCase());
});
document.querySelector('.card.done').addEventListener('click', goOn);
document.querySelector('[data-open="map"]').addEventListener('click', () => openMap((w, s) => startStop(w, s)));
document.querySelector('[data-open="grown"]').addEventListener('click', () => openGrown((k) => {
  if (k === 'music') { unlock(); music(settings.music); }
  if (k === 'capitals') { hud.relabel(); if (snake && cur.s !== 'boss' && !snake.gone) { const t = snake.typed; snake.setSequence(snake.seq); snake.typed = 0; hud.setNext(snake.next()); void t; } }
  if (k === 'hands') document.body.classList.toggle('hands-off', !settings.hands);
  if (k === 'reset') startStop(0, 0);
}));

// --- loop
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  // keep the snake in view on narrow screens
  camera.fov = camera.aspect < 1 ? Math.min(100, 2 * Math.atan(Math.tan(Math.PI / 6) / camera.aspect) * 180 / Math.PI) : 60;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

const look = new THREE.Vector3(), lookSm = new THREE.Vector3(), tmp = new THREE.Vector3(), SUN = new THREE.Vector3(-12, 20, 8);
let chuffT = 0;
const clock = new THREE.Clock();
function loop() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  if (mode === 'play' && (!snake || snake.gone) && performance.now() > spawnAt) spawn();

  const ahead = snake && !snake.gone ? (snake.u - game.u) * curve.length : Infinity;
  const base = settings.speed === 'gentle' ? 3.2 : 4;
  const want = mode === 'done' ? base * 0.6 : snake && (cur.s === 'boss' || ahead < 5.5) ? 0 : base;
  speed += (want - speed) * Math.min(1, dt * 2.5);
  game.u = (game.u + (speed * dt) / curve.length) % 1;

  const f = curve.frame(game.u);
  camera.position.copy(f.p).addScaledVector(UP, 0.62 + (reduced ? 0 : Math.sin(t * 7) * 0.01 * (speed / base)));
  if (shake > 0) { shake = Math.max(0, shake - dt); camera.position.x += Math.sin(t * 70) * shake * 0.08; }
  const fa = curve.frame(game.u + 9 / curve.length);
  look.copy(fa.p).addScaledVector(UP, 0.5);
  if (snake && !snake.gone) look.lerp(snake.head.getWorldPosition(tmp), 0.4);
  if (lookSm.lengthSq() === 0) lookSm.copy(look);
  lookSm.lerp(look, Math.min(1, dt * 3));
  camera.lookAt(lookSm);

  chuffT -= dt * (0.6 + speed * 0.7);
  if (chuffT <= 0) { chuffT = 1; if (speed > 0.5 && started) sfx.chuff(); }

  if (snake && !snake.gone) {
    snake.update(dt, t, camera.position);
    idle += dt;
    if (idle > 7 && mode === 'play') {
      idle = 0;
      hud.help(true);
      const k = snake.next();
      if (k != null && started) say(itemVoice(snake.seq.length === 1 ? k : snake.seq)).then(() => say(`fg_${FINGER[k]}`));
    }
  }
  stage.sun.position.copy(f.p).add(SUN);
  stage.sun.target.position.copy(f.p);
  chimney.position.y = -0.42 + Math.abs(Math.sin(t * 9)) * 0.01 * (speed > 0.3 ? 1 : 0);
  game.particles.update(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}

if (import.meta.env.DEV) window.__g = { get snake() { return snake; }, get mode() { return mode; }, get qi() { return qi; }, get spawnAt() { return spawnAt; }, game, renderer };

document.fonts.load('64px ABeeZee').finally(() => {
  const s = new URLSearchParams(location.search);
  const start = s.has('w') ? { w: +s.get('w'), s: s.get('s') === 'boss' ? 'boss' : +(s.get('s') || 0) } : firstOpenStop();
  if (!unlocked(start.w, start.s === 'boss' ? WORLDS[start.w].stops.length : start.s) && !s.has('w')) { start.w = 0; start.s = 0; }
  // dev only: ?og poses the share image (npm run og)
  if (import.meta.env.DEV && s.has('og')) {
    document.body.classList.add('og');
    document.body.insertAdjacentHTML('beforeend', '<div class="og-card"><h1>Block Snakes</h1><p>A typing game for kids. Made for poidh bounty #1573.</p></div>');
    const near = setInterval(() => { if (snake) { game.u = (snake.u - 4 / curve.length + 1) % 1; clearInterval(near); } }, 100);
  }
  // dev only: ?autoplay types every next key, for headless play tests
  if (import.meta.env.DEV && s.has('autoplay')) setInterval(() => handleKey(mode === 'done' ? ' ' : snake && !snake.gone ? snake.next() ?? 'x' : 'x'), 250);
  startStop(start.w, start.s);
  requestAnimationFrame(loop);
});
