import * as THREE from 'three';
import { dressRoom } from './decor.js';
import { makeStage, dressWorld, Particles, UP, PAINT, woodMat } from './scene.js';
import { Snake, Boss, makeBlock, glowMat } from './snake.js';
import { WORLDS, FINGER } from './levels.js';
import { settings, save } from './settings.js';
import { unlock, loadVoice, say, any, poolIds, sfx, music, afterFirstFrame } from './audio.js';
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
const gold = new THREE.MeshStandardMaterial({ color: '#e8b33a', roughness: 0.3, metalness: 0.4 });
const bandGeo = new THREE.TorusGeometry(0.205, 0.014, 8, 32);
const bands = [-0.62, -0.95, -1.28].map((z) => { const b = new THREE.Mesh(bandGeo, gold); b.position.set(0, -0.6, z); return b; });
const dome = new THREE.Mesh(new THREE.SphereGeometry(0.075, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), gold);
dome.position.set(0, -0.415, -0.98);
const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 12), new THREE.MeshStandardMaterial({ color: '#fff3c4', emissive: '#ffd46b', emissiveIntensity: 1.2 }));
lamp.position.set(0, -0.43, -1.42);
// the block cannon: a red barrel on a brass swivel, bolted to the engine by a wooden arm; it turns to aim and kicks back on every shot
const cannon = new THREE.Group();
const barrel = new THREE.Mesh(new THREE.LatheGeometry([[0, -0.2], [0.1, -0.2], [0.108, -0.14], [0.088, -0.08], [0.078, 0.18], [0.094, 0.22], [0.094, 0.27], [0.06, 0.27], [0.055, 0.2], [0, 0.2]].map(([r, y]) => new THREE.Vector2(r, y)), 32), red);
barrel.rotation.x = Math.PI / 2;
const knob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 16, 12), gold);
knob.position.z = -0.23;
const bore = new THREE.Mesh(new THREE.CircleGeometry(0.056, 24), new THREE.MeshBasicMaterial({ color: '#2a1608' }));
bore.position.z = 0.205;
const cannonBands = [-0.1, 0.06].map((z) => { const b = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.014, 8, 28), gold); b.position.z = z; return b; });
const yoke = [-1, 1].map((sx) => { const y = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, 0.08), gold); y.position.set(sx * 0.105, -0.04, -0.06); return y; });
cannon.add(barrel, knob, bore, ...cannonBands, ...yoke);
// right of the keyboard and close to the rider, so it reads as part of the engine
const CANNON_AT = new THREE.Vector3(0.68, -0.43, -1.45);
cannon.position.copy(CANNON_AT);
cannon.scale.setScalar(0.8);
const swivel = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 0.07, 24), gold);
swivel.position.set(CANNON_AT.x, CANNON_AT.y - 0.1, CANNON_AT.z - 0.05);
swivel.scale.setScalar(0.8);
// the arm runs back along the engine's side towards the rider and off the bottom of the view
const armTo = swivel.position.clone().setY(swivel.position.y - 0.03).setZ(swivel.position.z - 0.08), armFrom = new THREE.Vector3(0.42, -0.62, -0.45);
const arm = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.07, armFrom.distanceTo(armTo)), woodMat);
arm.position.copy(armFrom).add(armTo).multiplyScalar(0.5);
arm.lookAt(armTo);
camera.add(boiler, chimney, dome, lamp, cannon, swivel, arm, ...bands);
let recoil = 0, freeze = 0;
const shots = [], flashes = [];
const puffGeo = new THREE.SphereGeometry(0.06, 10, 8);
const comboMats = PAINT.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 }));

const panelOpen = () => !document.querySelector('.panel.map').hidden || !document.querySelector('.panel.grown').hidden;
const hud = makeHud({ onKeyTap: (k) => !panelOpen() && handleKey(k) });

// --- run state
let cur = { w: 0, s: 0 };
let queue = [], qi = 0, snake = null, spawnAt = 0, worldShown = -1;
let wrongs = 0, missRow = 0, combo = 0, idle = 0, lastHelp = 0;
let speed = 0, mode = 'play', shake = 0, started = false, held = false;
let doneNext = null, nudges = 0, bumps = 0, doneTimer = 0;

// a boss's armour is a row of single letters, so only the next one is read out
const seqVoice = (sn) => itemVoice(sn.boss && sn.stage === 0 ? sn.next() : sn.seq);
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
  clearTimeout(doneTimer);
  hud.hideDone();
  snake?.group && scene.remove(snake.group);
  snake = null;
  if (worldShown !== w) {
    dressWorld(stage, WORLDS[w].id);
    dressRoom(stage, WORLDS[w].id);
    worldShown = w;
    if (started) say(`world_${WORLDS[w].id}`);
  } else if (started) say(any('go'));
  wrongs = 0; missRow = 0; combo = 0; bumps = 0;
  mode = 'play';
  const world = WORLDS[w];
  if (s === 'boss') {
    queue = []; qi = 0;
    hud.where(`${world.name} · ${world.boss.name}`);
    hud.beads(0, 0, PAINT);
    spawnAt = performance.now() + 600;
    // start at the next open stretch instead of riding there
    for (let i = 0; i < 300 && closed(game.u); i++) { game.u = (game.u + 1 / curve.length) % 1; lookSm.set(0, 0, 0); }
  } else {
    queue = world.stops[s].items; qi = 0;
    hud.where(`${world.name} · ${s + 1}`);
    hud.beads(queue.length, 0, PAINT);
    hud.boss(null);
    spawnAt = performance.now() + (started ? 600 : 200);
    const words = queue.map(itemVoice);
    loadVoice([...new Set(words)]);
  }
  hud.stars(totalStars());
}

function spawnU(dist) {
  // it stands before the next tunnel, never inside or behind it
  return game.u + Math.min(dist, toTunnel(game.u) - 4.2) / curve.length;
}

const toTunnel = (u) => Math.min(Infinity, ...(stage.tunnelAts || []).map((a) => curve.ahead(a, u)));
// A snake needs open track ahead. A boss also needs solid ground, as it is too big for the bridge.
const closed = (u) => toTunnel(u) < 11.2 || stage.tunnelAts?.some((a) => curve.ahead(a, u) > curve.length - 3.5)
  || (cur.s === 'boss' && [0, 5, 10, 15].some((d) => curve.frame(u + d / curve.length).p.y > 0.05));

function spawn() {
  if (cur.s === 'boss') {
    const b = WORLDS[cur.w].boss;
    snake = new Boss(game, b, spawnU(6.5), onBossStage);
    hud.boss(b.name, 'Knock off its blocks');
    const id = WORLDS[cur.w].id;
    loadVoice([`boss_${id}`, ...poolIds(`bi_${id}`), ...poolIds('bh'), ...poolIds('bg')]);
    if (started) say(`boss_${id}`).then(() => mode === 'play' && say(any(`bi_${id}`))).then(() => mode === 'play' && say('armour'));
    sfx.thud();
  } else {
    const item = queue[qi];
    snake = new Snake(game, item, spawnU(11), qi % 2 ? 1 : -1);
    const me = snake;
    if (started) (Math.random() < 0.2 ? say(any('sn'), { opt: true }) : Promise.resolve()).then(() => snake === me && !me.gone && say(itemVoice(item), { after: 0.15 }));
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
  if (what === 'bump') { sfx.thud(); shake = 0.5; bumps++; }
  hud.setNext(snake.next());
}

function onSnakeGone() {
  if (cur.s === 'boss') {
    hud.boss(null);
    say(any('bg')).then(() => say('bosswin'));
    for (let i = 0; i < 4; i++) setTimeout(() => sfx.whistle(0.25), 400 + i * 300);
    finishStop(Math.max(1, 3 - bumps), true);
    return;
  }
  flyHome(qi);
  qi++;
  setTimeout(() => hud.beads(queue.length, qi, PAINT), reduced ? 0 : 520);
  if (qi >= queue.length) {
    finishStop(wrongs <= 2 ? 3 : wrongs <= 6 ? 2 : 1, false);
  } else {
    const r = Math.random();
    say(r < 0.25 ? any('sg') : r < 0.6 ? any('p') : null, { opt: true });
    spawnAt = performance.now() + 450;
  }
  hud.setNext(null);
}

// the beaten snake's head flies up into its slot in the row at the top
function flyHome(i) {
  const slot = document.querySelectorAll('.bead')[i];
  if (!slot || reduced || !snake) return;
  const p = snake.head.getWorldPosition(new THREE.Vector3()).project(camera);
  const r = slot.getBoundingClientRect();
  const el = document.createElement('i');
  el.className = 'bead on flyhead';
  el.style.setProperty('--c', PAINT[i % PAINT.length]);
  document.body.append(el);
  const x0 = (p.x * 0.5 + 0.5) * innerWidth, y0 = (-p.y * 0.5 + 0.5) * innerHeight;
  el.animate([
    { transform: `translate(${x0}px, ${y0}px) scale(3)` },
    { transform: `translate(${(x0 + r.left) / 2}px, ${Math.min(y0, r.top) - 60}px) scale(2.2)`, offset: 0.5 },
    { transform: `translate(${r.left}px, ${r.top}px) scale(1.15)` },
  ], { duration: 520, easing: 'cubic-bezier(.3,.1,.4,1)' }).onfinish = () => el.remove();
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
  doneTimer = setTimeout(() => {
    if (mode !== 'done') return;
    hud.showDone({ title: boss ? `You beat ${world.boss.name}!` : 'All done!', stars: st, sub });
    [0, 1, 2].forEach((i) => i < st && setTimeout(() => sfx.star(i), 250 + i * 220));
    if (!boss) say('stopdone');
  }, boss ? 1000 : 500);
}

function goOn() {
  if (mode !== 'done' || !doneNext) return;
  const n = doneNext; doneNext = null;
  startStop(n.w, n.s);
}

// --- shots: a little letter block flies from the engine's cannon to the snake's block
function fire(k) {
  const target = snake;
  const seqId = target.seqId;
  target.pending++;
  const land = () => {
    if (target !== snake || target.gone || target.seqId !== seqId) return;
    target.pending = Math.max(0, target.pending - 1);
    const at = target.targetPoint();
    target.hit();
    flash(at);
    // the hit-stop and shake only land on the last block, so fast typing stays smooth
    if (target.done && !reduced) { freeze = 0.06; shake = Math.max(shake, 0.12); }
    if (!target.gone && Math.random() < 0.12) say(any(cur.s === 'boss' ? 'bh' : 'sh'), { opt: true });
    if (!target.gone && target === snake) hud.setNext(snake.next());
  };
  recoil = 1;
  if (reduced) { setTimeout(land, 60); return; }
  const m = makeBlock(k, PAINT[shots.length % 4], 0.16);
  cannon.updateMatrixWorld();
  const from = new THREE.Vector3(0, 0, 0.28).applyMatrix4(cannon.matrixWorld);
  m.position.copy(from);
  scene.add(m);
  shots.push({ m, from, target, t: 0, land });
}

function flash(p) {
  const f = new THREE.Sprite(glowMat.clone());
  f.position.copy(p);
  scene.add(f);
  flashes.push({ f, t: 0 });
}

function updateShots(dt) {
  for (let i = shots.length - 1; i >= 0; i--) {
    const s = shots[i];
    s.t += dt / 0.22;
    const to = s.target.gone ? s.m.position : s.target.targetPoint();
    const k = Math.min(1, s.t);
    s.m.position.lerpVectors(s.from, to, k).y += Math.sin(k * Math.PI) * 0.5;
    s.m.rotation.set(k * 9, k * 6, 0);
    if (s.t >= 1) { scene.remove(s.m); shots.splice(i, 1); s.land(); }
  }
  for (let i = flashes.length - 1; i >= 0; i--) {
    const f = flashes[i];
    f.t += dt / 0.18;
    f.f.scale.setScalar(0.4 + f.t * 1.4);
    f.f.material.opacity = 1 - f.t;
    if (f.t >= 1) { scene.remove(f.f); f.f.material.dispose(); flashes.splice(i, 1); }
  }
}

const startCard = document.querySelector('.card.start');
function hold() {
  held = true;
  startCard.querySelector('h2').textContent = 'Paused';
  startCard.hidden = false;
}

function start() {
  startCard.hidden = true;
  if (held) { held = false; return; }
  started = true;
  music(settings.music);
  loadVoice(['hello', 'm_0', 'm_1', 'combo', 'stopdone', ...Array.from({ length: 9 }, (_, i) => `fg_${i}`), ...['p', 'm', 'fgb', 'go', 'row', 'sn', 'sh', 'sm', 'sg', 'sy'].flatMap(poolIds), 'bosswords', 'armour', 'dash', 'bosswin']);
  // the first snake waits until hello has been said
  if (!settings.progress['rug-0'] && !document.body.classList.contains('og')) { spawnAt = Infinity; say('hello').then(() => (spawnAt = 0)); }
}

function handleKey(k) {
  // iOS suspends audio after an app switch; every key press wakes it again
  unlock();
  if (!started || held) {
    if (k === ' ') start();
    return;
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
      const p = new THREE.Vector3(0, -0.15, -1.6).applyMatrix4(camera.matrixWorld);
      game.particles.burst(p, { count: 14, geo: puffGeo, mats: comboMats, speed: 1.2, up: 1.8, gravity: -0.3, life: 1.4, size: 1.4 });
      if (combo % 24 === 0) say('combo', { opt: true });
    }
    if (combo === 5) say('row_0', { opt: true });
    else if (combo === 10) say('row_2', { opt: true });
    else if (combo === 16) say('row_1', { opt: true });
    hud.setNext(snake.done ? null : snake.next());
  } else {
    hud.press(k, false);
    snake.wrong();
    sfx.wrong();
    document.body.classList.remove('nudge'); void document.body.offsetWidth; document.body.classList.add('nudge');
    wrongs++; missRow++; combo = 0;
    if (missRow === 1 && Math.random() < 0.5) say(any('sm'), { opt: true });
    if (missRow >= 2) {
      hud.help(true);
      const now = performance.now();
      if (now - lastHelp > 2500) { lastHelp = now; say(missRow % 2 ? `fg_${FINGER[want]}` : `fgb_${FINGER[want]}`).then(() => say(itemVoice(want === ' ' ? ' ' : want))); }
    }
  }
}

addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
  const panelOpen = !document.querySelector('.panel.map').hidden || !document.querySelector('.panel.grown').hidden;
  if (e.key === 'Escape') {
    if (!panelOpen && started && !held) hold();
    document.querySelectorAll('.panel').forEach((p) => (p.hidden = true)); document.activeElement?.blur(); return;
  }
  if (panelOpen) return;
  // a focused chip would reopen its panel on Enter
  if (e.key === 'Enter') e.preventDefault();
  if (e.key === 'Enter' && (!started || held)) { unlock(); start(); return; }
  if (e.key === 'Enter' && mode === 'done') { e.preventDefault(); goOn(); return; }
  // other alphabets type by key position, as on an English keyboard
  const k = /^[a-z ]$/i.test(e.key) || !/^Key[A-Z]$/.test(e.code) ? e.key : e.code[3];
  if (k.length !== 1) return;
  e.preventDefault();
  handleKey(k.toLowerCase());
});
document.querySelector('.card.done').addEventListener('click', goOn);
document.querySelector('.card.start').addEventListener('click', () => { unlock(); start(); });
document.querySelector('[data-open="map"]').addEventListener('click', () => openMap((w, s) => startStop(w, s)));
document.querySelector('[data-open="grown"]').addEventListener('click', () => openGrown((k) => {
  if (k === 'music') { unlock(); music(settings.music); }
  if (k === 'capitals') {
    hud.relabel();
    // redraw the blocks in the new case, keeping the ones already knocked off gone
    if (snake && !snake.gone && !snake.pending && !(snake.boss && snake.stage === 0)) {
      const t = snake.typed;
      snake.setSequence(snake.seq);
      snake.blocks.slice(0, t).forEach((b) => (b.visible = false));
      snake.typed = t;
      hud.setNext(snake.next());
    }
  }
  if (k === 'hands') document.body.classList.toggle('guide-on', !!settings.hands);
  if (k === 'reset') startStop(0, 0);
}));

// --- loop
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  // keep the snake in view on narrow screens
  camera.fov = camera.aspect < 1 ? Math.min(115, 2 * Math.atan(Math.tan(0.6) / camera.aspect) * 180 / Math.PI) : 60;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

const look = new THREE.Vector3(), lookSm = new THREE.Vector3(), tmp = new THREE.Vector3(), SUN = new THREE.Vector3(-12, 20, 8);
let chuffT = 0;
const clock = new THREE.Clock();
function loop() {
  const realDt = Math.min(clock.getDelta(), 0.05);
  // a tiny hit-stop: the world holds still for a moment when a block is knocked off
  // the world holds still while a grown-up panel or the map is open
  const paused = !started || held || !document.querySelector('.panel.map').hidden || !document.querySelector('.panel.grown').hidden;
  const dt = freeze > 0 || paused ? 0 : realDt;
  freeze = Math.max(0, freeze - realDt);
  updateShots(realDt);
  recoil = Math.max(0, recoil - realDt * 7);
  cannon.position.copy(CANNON_AT);
  if (snake && !snake.gone && !snake.done) cannon.lookAt(snake.targetPoint());
  cannon.translateZ(-recoil * 0.07);
  // the engine lamp glows brighter as the streak grows
  lamp.material.emissiveIntensity = 0.8 + Math.min(combo, 12) * 0.3;
  const t = clock.elapsedTime;
  // a snake waits until the train is through any tunnel just ahead, so it is never shot through a wall
  const tunnelAhead = closed(game.u);
  if (mode === 'play' && !paused && !tunnelAhead && (!snake || snake.gone) && performance.now() > spawnAt) spawn();

  const ahead = snake && !snake.gone ? curve.ahead(snake.u, game.u) : Infinity;
  const base = settings.speed === 'gentle' ? 3.2 : 4;
  // the train keeps rolling slowly and the snake slithers along beside it, except near a tunnel or the bridge
  let want = mode === 'done' ? base * 0.6 : base;
  // no snake near a tunnel, so the train hurries through
  if (mode === 'play' && !paused && tunnelAhead && (!snake || snake.gone)) want = base * 3;
  if (snake && !snake.gone && mode === 'play') {
    // a boss is met at a stop, but one spawned past the bridge is driven up to first
    if (cur.s === 'boss') want = snake.stage === 2 || ahead < 6.5 ? 0 : ahead > 14 ? base * 2.5 : base;
    else if (ahead > 14) want = base * 2.5;
    else if (ahead < 7.5) {
      const blocked = (u) => stage.tunnelAts?.some((a) => Math.abs(((u - a + 1.5) % 1) - 0.5) < 3.5 / curve.length);
      want = blocked(snake.u + 1 / curve.length) ? 0 : base * 0.4;
      if (want && ahead < 6.5) snake.u = game.u + 6.5 / curve.length;
    }
  }
  speed += (want - speed) * Math.min(1, dt * 4);
  game.u = (game.u + (speed * dt) / curve.length) % 1;

  const f = curve.frame(game.u);
  camera.position.copy(f.p).addScaledVector(UP, 0.62 + (reduced ? 0 : Math.sin(t * 7) * 0.01 * (speed / base)));
  if (shake > 0) { shake = Math.max(0, shake - dt); camera.position.x += Math.sin(t * 70) * shake * 0.08; }
  const fa = curve.frame(game.u + 9 / curve.length);
  look.copy(fa.p).addScaledVector(UP, 0.5);
  if (snake && !snake.gone) look.lerp(snake.stage === 2 && !snake.done ? snake.targetPoint() : snake.head.getWorldPosition(tmp), snake.stage === 2 ? 0.6 : 0.4);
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
      const me = snake, k = me.next();
      // every other nudge the snake itself pipes up first
      if (k != null && started) (cur.s !== 'boss' && (nudges++ % 2) ? say(any('sy')) : Promise.resolve())
        .then(() => snake === me && say(seqVoice(me))).then(() => snake === me && say(nudges % 2 ? `fgb_${FINGER[k]}` : `fg_${FINGER[k]}`));
    }
  }
  stage.sun.position.copy(f.p).add(SUN);
  stage.sun.target.position.copy(f.p);
  chimney.position.y = -0.42 + Math.abs(Math.sin(t * 9)) * 0.01 * (speed > 0.3 ? 1 : 0);
  game.particles.update(dt);
  stage.tick(reduced ? 0 : dt);
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}

if (import.meta.env.DEV) window.__g = { get snake() { return snake; }, get mode() { return mode; }, get qi() { return qi; }, get spawnAt() { return spawnAt; }, game, renderer, camera, stage, curve };

document.fonts.load('64px ABeeZee').finally(() => {
  const s = new URLSearchParams(location.search);
  const first = s.has('w') ? { w: +s.get('w'), s: s.get('s') === 'boss' ? 'boss' : +(s.get('s') || 0) } : firstOpenStop();
  if (!unlocked(first.w, first.s === 'boss' ? WORLDS[first.w].stops.length : first.s) && !s.has('w')) { first.w = 0; first.s = 0; }
  // dev only: ?og poses the share image (npm run og)
  if (import.meta.env.DEV && s.has('og')) {
    document.body.classList.add('og');
    const near = setInterval(() => { if (snake) { game.u = (snake.u - 4.4 / curve.length + 1) % 1; clearInterval(near); } }, 100);
  }
  // dev only: ?autoplay types every next key, for headless play tests
  if (import.meta.env.DEV && s.has('autoplay')) setInterval(() => handleKey(mode === 'done' ? ' ' : snake && !snake.gone ? snake.next() ?? 'x' : 'x'), +(s.get('autoplay') || 250));
  startStop(first.w, first.s);
  if (import.meta.env.DEV && (s.has('og') || s.has('autoplay'))) start();
  // shaders compile in parallel off the main thread, so the first frame does not freeze the page
  renderer.compileAsync(scene, camera).catch(() => {}).finally(() => requestAnimationFrame(() => { loop(); afterFirstFrame(); }));
});
