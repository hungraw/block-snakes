import * as THREE from 'three';
import { PAINT, rand, letterFace, woodMat } from './scene.js';
import { settings } from './settings.js';
import { sfx } from './audio.js';

const beadGeo = new THREE.SphereGeometry(1, 20, 14).scale(1, 1, 0.8);
const paintMats = PAINT.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.3 }));
// bosses are big and face away from the sun, so their paint glows a little to stay bright
const bossMats = PAINT.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.3, emissive: c, emissiveIntensity: 0.35 }));
const bossWood = woodMat.clone();
Object.assign(bossWood, { emissive: new THREE.Color('#fff'), emissiveMap: woodMat.map, emissiveIntensity: 0.3 });
const white = new THREE.MeshStandardMaterial({ color: '#fdfaf2', roughness: 0.4 });
const black = new THREE.MeshStandardMaterial({ color: '#151515', roughness: 0.3 });
const crownMat = new THREE.MeshStandardMaterial({ color: '#f2b029', roughness: 0.25, metalness: 0.5, side: THREE.DoubleSide });
const tongueMat = new THREE.MeshStandardMaterial({ color: '#e0405a', roughness: 0.4 });
const chipGeo = new THREE.BoxGeometry(0.07, 0.07, 0.07);
const starGeo = new THREE.OctahedronGeometry(0.09);
const starMat = new THREE.MeshStandardMaterial({ color: '#f2b029', emissive: '#7a5200', roughness: 0.3 });

const V = new THREE.Vector3();
// a soft warm glow behind the block to type next
export const glowMat = new THREE.SpriteMaterial({ depthWrite: false, transparent: true, map: (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,236,170,0.95)'); g.addColorStop(0.45, 'rgba(255,214,120,0.45)'); g.addColorStop(1, 'rgba(255,214,120,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})() });
const show = (ch) => (settings.capitals ? ch.toUpperCase() : ch);

const blockMats = new Map(), blockGeos = new Map();
export function makeBlock(ch, color, size) {
  const id = show(ch) + color;
  if (!blockMats.has(id)) blockMats.set(id, new THREE.MeshStandardMaterial({ map: letterFace(show(ch), color), roughness: 0.5 }));
  if (!blockGeos.has(size)) blockGeos.set(size, new THREE.BoxGeometry(size, size, size));
  const b = new THREE.Mesh(blockGeos.get(size), blockMats.get(id));
  b.castShadow = true;
  return b;
}

const G = {
  ball: new THREE.SphereGeometry(1, 28, 20),
  smile: new THREE.TorusGeometry(0.085, 0.014, 6, 20, Math.PI),
  mouth: new THREE.CircleGeometry(0.06, 20),
  fork: new THREE.BoxGeometry(0.018, 0.012, 0.12),
  stem: new THREE.BoxGeometry(0.03, 0.012, 0.14),
  brow: new THREE.BoxGeometry(0.13, 0.03, 0.03),
};
const blush = new THREE.MeshStandardMaterial({ color: '#f08a8a', roughness: 0.8, transparent: true, opacity: 0.7 });
const ball = (mat, r, x, y, z, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(G.ball, mat); m.position.set(x, y, z); m.scale.set(r * sx, r * sy, r * sz); return m; };

// Head faces +z (the camera). Big round eyes on top, a soft snout, blush cheeks.
function makeHead(color, angry = false) {
  const h = new THREE.Group();
  const g = new THREE.Group();
  g.scale.setScalar(1.3);
  h.add(g);
  g.add(ball(color, 0.3, 0, 0, 0, 1.1, 0.85, 1), ball(color, 0.3, 0, -0.07, 0.17, 0.85, 0.55, 0.8));
  const pupils = [];
  for (const sx of [-1, 1]) {
    const pup = ball(black, 0.065, sx * 0.14, 0.1, 0.33);
    g.add(ball(white, 0.13, sx * 0.14, 0.1, 0.22), pup, ball(white, 0.022, sx * 0.12, 0.13, 0.39), ball(blush, 0.06, sx * 0.21, -0.05, 0.2, 1, 0.6, 0.5), ball(black, 0.016, sx * 0.05, -0.02, 0.4));
    pupils.push(pup);
    if (angry) { const b = new THREE.Mesh(G.brow, black); b.position.set(sx * 0.14, 0.25, 0.3); b.rotation.z = sx * -0.45; g.add(b); }
  }
  const smile = new THREE.Mesh(G.smile, black);
  smile.position.set(0, -0.1, 0.37); smile.rotation.z = Math.PI;
  const mouth = new THREE.Mesh(G.mouth, black);
  mouth.position.set(0, -0.12, 0.375); mouth.scale.y = 0.6; mouth.visible = false;
  const tongue = new THREE.Group();
  for (const sx of [-1, 1]) {
    const fork = new THREE.Mesh(G.fork, tongueMat);
    fork.position.set(sx * 0.02, 0, 0.12); fork.rotation.y = sx * 0.3;
    tongue.add(fork);
  }
  const stem = new THREE.Mesh(G.stem, tongueMat);
  stem.position.z = 0.05;
  tongue.add(stem);
  tongue.position.set(0, -0.12, 0.36);
  g.add(smile, mouth, tongue);
  h.userData = { smile, mouth, tongue, pupils };
  return h;
}

export class Snake {
  constructor(game, item, u, side, { scale = 1, segments = 13, angry = false } = {}) {
    this.game = game;
    this.item = item;
    this.typed = 0;
    this.pending = 0;
    this.u = u;
    this.age = 0;
    this.flinch = 0;
    this.hiss = 0;
    this.idle = 0;
    this.gone = false;
    this.k = scale;
    this.group = new THREE.Group();
    this.lane = side * 1.5 * Math.max(1, scale * 0.85);
    this.out = side;
    this.place();
    game.scene.add(this.group);

    this.R = 0.22;
    this.n = segments;
    this.segs = [];
    const offset = Math.floor(rand(0, 4));
    for (let k = 0; k < this.n; k++) {
      const m = new THREE.Mesh(beadGeo, k % 2 ? (angry ? bossWood : woodMat) : (angry ? bossMats : paintMats)[((k >> 1) + offset) % 4]);
      m.castShadow = true;
      this.group.add(m);
      this.segs.push(m);
    }
    this.head = makeHead((angry ? bossMats : paintMats)[(offset + 2) % 4], angry);
    this.head.traverse((o) => (o.castShadow = true));
    this.group.add(this.head);
    this.group.scale.setScalar(0.01);

    this.label = new THREE.Group();
    this.glow = new THREE.Sprite(glowMat);
    this.group.add(this.label);
    this.setSequence(item);
  }

  setSequence(seq) {
    this.label.clear();
    this.label.add(this.glow);
    this.seq = seq;
    this.seqId = (this.seqId || 0) + 1;
    this.typed = 0;
    this.pending = 0;
    // a big boss is scaled up, so its words are capped narrower to stay on a phone screen
    const s = Math.min(seq.length === 1 ? 0.62 : 0.5, 4.4 / Math.max(1, this.k * 0.9) / seq.length);
    this.blockSize = s;
    this.blocks = [...seq].map((ch, i) => {
      const b = makeBlock(ch, ch === ' ' ? '#8d6236' : PAINT[i % 4], s);
      b.position.x = (i - (seq.length - 1) / 2) * s * 1.08;
      this.label.add(b);
      return b;
    });
    this.perLetter = Math.max(1, Math.floor((this.n - 4) / seq.replace(/ /g, '').length));
  }

  next() { return this.seq[this.typed + this.pending]; }
  get done() { return this.typed + this.pending >= this.seq.length; }

  // Where the snake stands: beside the track at its own u, so it can slither along with the train.
  place() {
    const f = this.game.curve.frame(this.u);
    // on the bridge there is no ground beside the rails, so it rides the rails themselves
    this.up = Math.min(1, f.p.y / 0.4);
    this.group.position.copy(f.p).addScaledVector(f.side, this.lane * (1 - this.up));
    this.group.position.y = f.p.y;
  }

  // Head (s = 0) raised like a cobra; the body lies on the floor and trails off sideways in an S.
  bodyPoint(s, t, out) {
    const H = 0.75 * (1 + this.hiss * 0.35);
    const wave = Math.sin(s * 8 - t * 3.2) * 0.24 * Math.min(1, s * 3);
    const back = (1 - Math.min(1, s * 3)) * (this.hiss * 0.45 - this.flinch * 0.45);
    out.set(this.out * Math.max(0, s - 0.12) * 2.4 * (1 - 0.75 * this.up), this.R + H * Math.pow(Math.max(0, 1 - s / 0.3), 2), -s * 1.1 + wave + back);
    return out;
  }

  update(dt, t, camPos) {
    this.age += dt;
    this.idle += dt;
    // the flinch eases towards a decaying kick, so quick hits blend instead of snapping
    this.kick = Math.max(0, (this.kick || 0) - dt * 3);
    this.flinch += (this.kick - this.flinch) * Math.min(1, dt * 16);
    this.hiss = Math.max(0, this.hiss - dt * 2.2);
    const e = 1 - Math.pow(1 - Math.min(1, this.age / 0.55), 3);
    const pop = this.age < 0.55 ? 1 + Math.sin(e * Math.PI) * 0.15 : 1;
    this.group.scale.setScalar(Math.max(0.01, e * pop * this.k));
    this.place();
    this.group.lookAt(V.copy(camPos).setY(this.group.position.y));
    // the tail trails away from the track, whichever side of the screen the snake is on
    const sx = V.copy(this.group.position).applyMatrix4(this.game.camera.matrixWorldInverse).x;
    this.out += ((sx > 0 ? 1 : -1) - this.out) * Math.min(1, dt * 3);

    const p = V;
    for (let k = 0; k < this.segs.length; k++) {
      const s = (k + 1) / (this.n + 1);
      this.bodyPoint(s, t, p);
      const seg = this.segs[k];
      seg.position.copy(p);
      seg.scale.setScalar(this.R * (1.05 - 0.6 * s));
      seg.rotation.y = Math.sin(s * 7 - t * 3.2) * 0.5;
    }
    this.bodyPoint(0, t, p);
    this.head.position.copy(p);
    const shake = this.hiss > 0 ? Math.sin(t * 60) * 0.14 * this.hiss : 0;
    // a sleepy sway when the child pauses, so the snake looks like it is waiting
    const sleepy = Math.max(0, Math.min(1, (this.idle - 5) / 2));
    this.head.rotation.set(-0.15 - this.flinch * 0.6 + this.hiss * 0.3 + sleepy * 0.15, shake + Math.sin(t * 1.7) * (0.12 + sleepy * 0.2), Math.sin(t * 1.1) * sleepy * 0.2);
    const sq = 1 + this.flinch * 0.25;
    this.head.scale.set(sq, 1 / sq, 1);
    const hd = this.head.userData;
    hd.smile.visible = this.hiss < 0.15;
    hd.mouth.visible = !hd.smile.visible;
    hd.tongue.scale.z = this.hiss > 0.1 ? 1 + Math.sin(t * 30) * 0.4 : (Math.sin(t * 2.3) > 0.85 ? 1 : 0.01);
    hd.pupils.forEach((pp) => { pp.position.y = 0.1 - this.flinch * 0.03; });

    // a boss's words sit in front of its chin, since above its big head they would run off the top of the screen
    if (this.stage >= 1) this.label.position.set(0, p.y - (this.stage === 1 ? 0.42 : 0.15), p.z + 0.7);
    else this.label.position.set(0, p.y + 1.05 + (this.k > 1 ? 0.3 : 0), p.z);
    this.label.scale.setScalar(this.stage === 2 ? 0.55 : this.stage === 1 ? (innerHeight > innerWidth ? 0.9 : 0.6) : 1);
    this.tickBlocks(t);
  }

  tickBlocks(t) {
    const nx = this.typed + this.pending;
    const nb = this.blocks[nx];
    this.glow.visible = !!nb && nb.parent === this.label;
    if (this.glow.visible) { this.glow.position.copy(nb.position).setZ(-0.1); this.glow.scale.setScalar(this.blockSize * (2.3 + Math.sin(t * 5) * 0.2)); }
    this.blocks.forEach((b, i) => {
      if (b.parent !== this.label) return;
      const isNext = i === nx;
      const wob = isNext ? Math.sin(t * 40) * 0.22 * this.hiss : 0;
      b.rotation.set(Math.sin(t * 2 + i) * 0.08, Math.sin(t * 1.3 + i) * 0.2 + wob, 0);
      const target = isNext ? 1.18 : i < nx ? 0.85 : 0.88;
      b.scale.setScalar(THREE.MathUtils.lerp(b.scale.x, target, 0.2));
      b.position.y = Math.sin(t * 3 + i) * 0.04 + (isNext ? 0.14 + Math.abs(Math.sin(t * 5)) * 0.05 : 0);
    });
  }

  targetPoint() {
    const b = this.blocks[Math.min(this.typed + this.pending, this.blocks.length - 1)];
    return b.getWorldPosition(new THREE.Vector3());
  }


  // A shot landed on block i.
  hit() {
    const g = this.game;
    const b = this.blocks[this.typed];
    this.typed++;
    this.idle = 0;
    this.kick = 1;
    if (b && b.parent) g.particles.debris(b, new THREE.Vector3(rand(-1.5, 1.5), 3.5, rand(0.5, 2)), this.blockSize / 2);
    const p = b ? b.getWorldPosition(new THREE.Vector3()) : this.head.getWorldPosition(new THREE.Vector3());
    g.particles.burst(p, { count: 10, geo: chipGeo, mats: [woodMat, ...paintMats], speed: 2.2, up: 1.6, life: 0.7 });
    sfx.hit(this.typed - 1);
    if (this.typed >= this.seq.length) return this.finished();
    if (this.seq[this.typed - 1] === ' ') return;
    for (let i = 0; i < this.perLetter && this.segs.length > 4; i++) {
      const seg = this.segs.pop();
      g.particles.debris(seg, new THREE.Vector3(rand(-2, 2), rand(2.5, 4), rand(-1, 1.5)), 0.16 * this.k);
      sfx.bead(i);
    }
  }

  wrong() { this.hiss = 1; this.idle = 0; }

  finished() { this.defeat(); }

  defeat() {
    const g = this.game;
    const p = this.head.getWorldPosition(new THREE.Vector3());
    [...this.segs].forEach((seg) => g.particles.debris(seg, new THREE.Vector3(rand(-2.5, 2.5), rand(2, 5), rand(-2, 2)), 0.16 * this.k));
    g.particles.debris(this.head, new THREE.Vector3(rand(-1, 1), 4.5, 0.5), 0.25 * this.k);
    g.particles.burst(p, { count: 24, geo: starGeo, mats: [starMat], speed: 2.6, up: 2.4, gravity: 3, life: 1.3 });
    sfx.defeat();
    g.scene.remove(this.group);
    this.gone = true;
    this.onGone?.();
  }
}

// A boss: big snake in three stages. Armour blocks on its back, then words, then a dash down the track.
export class Boss extends Snake {
  constructor(game, boss, u, onStage) {
    super(game, boss.armour.join(''), u, 1, { scale: 1.9, segments: 18, angry: true });
    this.boss = boss;
    this.stage = 0;
    this.wordIdx = 0;
    this.onStage = onStage;
    this.dashDist = 0;
    this.baseU = u;
    this.lane = 1.7;
    this.placeArmour();
    this.addProp(boss.name);
  }

  // one thing that makes each boss its own character
  addProp(name) {
    const g = new THREE.Group();
    const top = (m) => { m.castShadow = true; g.add(m); return m; };
    if (name === 'Box King') {
      top(new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.22, 0.16, 5, 1, true), crownMat)).position.y = 0.42;
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; const sp = top(new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.14, 8), crownMat)); sp.position.set(Math.cos(a) * 0.23, 0.56, Math.sin(a) * 0.23); }
    } else if (name === 'Tall Tower') {
      for (let i = 0; i < 3; i++) { const b = top(makeBlock('etu'[i], PAINT[i], 0.2)); b.position.set(0, 0.48 + i * 0.2, 0); b.rotation.y = i * 0.4; }
    } else if (name === 'Book Worm') {
      const book = top(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.36), paintMats[2]));
      book.position.y = 0.44; book.rotation.z = 0.25;
      for (const sx of [-1, 1]) { const lens = top(new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.018, 8, 24), black)); lens.position.set(sx * 0.17, 0.22, 0.32); }
    } else {
      const bow = top(new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.05, 10, 20), paintMats[0]));
      bow.position.set(0.18, 0.4, 0); bow.scale.set(1.4, 0.8, 0.6);
    }
    this.head.add(g);
  }

  placeArmour() {
    this.label.clear();
    this.seq = this.boss.armour.join('');
    this.seqId = (this.seqId || 0) + 1;
    this.typed = 0; this.pending = 0;
    this.blockSize = 0.34;
    this.blocks = [...this.seq].map((ch, i) => {
      const b = makeBlock(ch, PAINT[i % 4], 0.34);
      this.group.add(b);
      b.userData.seg = 4 + Math.round(i * Math.min(2, 13 / (this.seq.length - 1)));
      return b;
    });
    this.perLetter = 1;
  }

  update(dt, t, camPos) {
    if (this.stage === 2) {
      // dash: creep along the track toward the train
      const speed = settings.speed === 'gentle' ? 0.55 : 0.9;
      this.dashDist = Math.max(2.6, this.dashDist - dt * speed * (this.flinch > 0.3 ? -3 : 1));
      this.u = this.game.u + this.dashDist / this.game.curve.length;
      this.lane *= 1 - Math.min(1, dt * 2);
      if (this.dashDist <= 2.61 && !this.bumped) {
        this.bumped = true;
        this.onStage?.('bump');
        setTimeout(() => (this.bumped = false), 1200);
        this.dashDist = 5;
      }
    }
    super.update(dt, t, camPos);
    if (this.stage === 0) {
      const p = V;
      this.blocks.forEach((b, i) => {
        if (b.parent !== this.group) return;
        const s = (b.userData.seg + 1) / (this.n + 1);
        this.bodyPoint(s, t, p);
        const isNext = i === this.typed + this.pending;
        b.position.set(p.x, p.y + 0.3 + (isNext ? 0.12 + Math.abs(Math.sin(t * 5)) * 0.06 : 0), p.z);
        b.rotation.set(0, Math.sin(t + i) * 0.3, 0);
        b.scale.setScalar(THREE.MathUtils.lerp(b.scale.x, isNext ? 1.35 : 1, 0.2));
      });
      this.label.visible = false;
    } else {
      this.label.visible = true;
    }
  }

  tickBlocks(t) { if (this.stage !== 0) super.tickBlocks(t); }

  finished() {
    if (this.stage === 0) {
      this.stage = 1;
      this.wordIdx = 0;
      this.setSequence(this.boss.words[0]);
      this.onStage?.('words');
    } else if (this.stage === 1) {
      this.wordIdx++;
      if (this.wordIdx < this.boss.words.length) { this.setSequence(this.boss.words[this.wordIdx]); this.onStage?.('word'); return; }
      this.stage = 2;
      this.dashDist = this.game.curve.ahead(this.baseU, this.game.u) + 1;
      this.dashLeft = [...this.boss.dash];
      this.setSequence(this.dashLeft.shift());
      this.onStage?.('dash');
    } else if (this.dashLeft.length) {
      this.dashDist += 1.6;
      this.setSequence(this.dashLeft.shift());
    } else {
      this.defeat();
    }
  }
}

