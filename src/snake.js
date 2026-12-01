import * as THREE from 'three';
import { PAINT, rand, pick, letterFace, canvasTex, grain } from './scene.js';
import { settings } from './settings.js';
import { sfx } from './audio.js';

const beadGeo = new THREE.SphereGeometry(1, 20, 14).scale(1, 1, 0.8);
const paintMats = PAINT.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.3 }));
const woodTex = canvasTex(256, 256, (x, w, h) => grain('#e3bd85', w, h, x));
const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.55 });
const white = new THREE.MeshStandardMaterial({ color: '#fdfaf2', roughness: 0.4 });
const black = new THREE.MeshStandardMaterial({ color: '#151515', roughness: 0.3 });
const tongueMat = new THREE.MeshStandardMaterial({ color: '#e0405a', roughness: 0.4 });
const chipGeo = new THREE.BoxGeometry(0.07, 0.07, 0.07);
const starGeo = new THREE.OctahedronGeometry(0.09);
const starMat = new THREE.MeshStandardMaterial({ color: '#f2b029', emissive: '#7a5200', roughness: 0.3 });

const show = (ch) => (settings.capitals ? ch.toUpperCase() : ch);

export function makeBlock(ch, color, size) {
  const mat = new THREE.MeshStandardMaterial({ map: letterFace(show(ch), color), roughness: 0.5 });
  const b = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), mat);
  b.castShadow = true;
  b.userData.size = size;
  return b;
}

function makeHead(color) {
  const h = new THREE.Group();
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.3, 28, 20), color);
  skull.scale.set(1.05, 0.9, 1.2);
  h.add(skull);
  const pupils = [];
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.CircleGeometry(0.085, 24), white);
    eye.position.set(sx * 0.15, 0.1, 0.33); eye.rotation.y = sx * 0.35;
    const pup = new THREE.Mesh(new THREE.CircleGeometry(0.045, 20), black);
    pup.position.set(sx * 0.15, 0.1, 0.336); pup.rotation.y = sx * 0.35;
    h.add(eye, pup);
    pupils.push(pup);
  }
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.012, 6, 20, Math.PI), black);
  smile.position.set(0, -0.04, 0.35); smile.rotation.z = Math.PI;
  const mouth = new THREE.Mesh(new THREE.CircleGeometry(0.06, 20), black);
  mouth.position.set(0, -0.08, 0.352); mouth.scale.y = 0.6; mouth.visible = false;
  const tongue = new THREE.Group();
  for (const sx of [-1, 1]) {
    const fork = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.012, 0.12), tongueMat);
    fork.position.set(sx * 0.02, 0, 0.12); fork.rotation.y = sx * 0.3;
    tongue.add(fork);
  }
  const stem = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.012, 0.14), tongueMat);
  stem.position.z = 0.05;
  tongue.add(stem);
  tongue.position.set(0, -0.08, 0.33);
  h.add(smile, mouth, tongue);
  h.userData = { smile, mouth, tongue, pupils };
  return h;
}

export class Snake {
  constructor(game, item, u, side, { scale = 1, segments = 13 } = {}) {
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
    const f = game.curve.frame(u);
    this.group.position.copy(f.p).addScaledVector(f.side, side * 1.45 * Math.max(1, scale * 0.85));
    this.group.position.y = 0;
    game.scene.add(this.group);

    this.R = 0.22;
    this.n = segments;
    this.segs = [];
    const offset = Math.floor(rand(0, 4));
    for (let k = 0; k < this.n; k++) {
      const m = new THREE.Mesh(beadGeo, k % 2 ? woodMat : paintMats[((k >> 1) + offset) % 4]);
      m.castShadow = true;
      this.group.add(m);
      this.segs.push(m);
    }
    this.head = makeHead(paintMats[(offset + 2) % 4]);
    this.head.traverse((o) => (o.castShadow = true));
    this.group.add(this.head);
    this.group.scale.setScalar(0.01);

    this.label = new THREE.Group();
    this.group.add(this.label);
    this.setSequence(item);
  }

  setSequence(seq) {
    this.label.clear();
    this.seq = seq;
    this.seqId = (this.seqId || 0) + 1;
    this.typed = 0;
    this.pending = 0;
    const s = Math.min(seq.length === 1 ? 0.62 : 0.5, 4.4 / seq.length);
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

  bodyPoint(s, t, out) {
    const H = 0.7 * (1 + this.hiss * 0.35);
    const wave = Math.sin(s * 7 - t * 3.2) * 0.32 * Math.min(1, s * 3);
    out.set(wave, this.R + H * Math.pow(Math.max(0, 1 - s * 2.4), 2), -s * 2.6 + this.hiss * 0.45 - this.flinch * 0.45);
    return out;
  }

  update(dt, t, camPos) {
    this.age += dt;
    this.idle += dt;
    this.flinch = Math.max(0, this.flinch - dt * 4);
    this.hiss = Math.max(0, this.hiss - dt * 2.2);
    const e = 1 - Math.pow(1 - Math.min(1, this.age / 0.55), 3);
    const pop = this.age < 0.55 ? 1 + Math.sin(e * Math.PI) * 0.15 : 1;
    this.group.scale.setScalar(Math.max(0.01, e * pop * this.k));
    const look = camPos.clone(); look.y = this.group.position.y;
    this.group.lookAt(look);

    const p = new THREE.Vector3();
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

    this.label.position.set(0, p.y + 0.95 + (this.k > 1 ? 0.3 : 0), p.z);
    this.tickBlocks(t);
  }

  tickBlocks(t) {
    const nx = this.typed + this.pending;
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

  blockPoint(i) { return this.blocks[i].getWorldPosition(new THREE.Vector3()); }

  // A shot landed on block i.
  hit() {
    const g = this.game;
    const b = this.blocks[this.typed];
    this.typed++;
    this.idle = 0;
    this.flinch = 1;
    if (b && b.parent) g.particles.debris(b, new THREE.Vector3(rand(-1.5, 1.5), 3.5, rand(0.5, 2)), this.blockSize / 2);
    const p = b ? b.getWorldPosition(new THREE.Vector3()) : this.head.getWorldPosition(new THREE.Vector3());
    g.particles.burst(p, { count: 10, geo: chipGeo, mats: [woodMat, ...paintMats], speed: 2.2, up: 1.6, life: 0.7 });
    sfx.hit();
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
    super(game, boss.armour.join(''), u, 1, { scale: 1.9, segments: 18 });
    this.boss = boss;
    this.stage = 0;
    this.wordIdx = 0;
    this.onStage = onStage;
    this.dashDist = 0;
    this.baseU = u;
    this.placeArmour();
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
      b.userData.seg = 2 + i * 2;
      return b;
    });
    this.perLetter = 1;
  }

  update(dt, t, camPos) {
    if (this.stage === 2) {
      // dash: creep along the track toward the train
      const speed = settings.speed === 'gentle' ? 0.55 : 0.9;
      this.dashDist = Math.max(2.6, this.dashDist - dt * speed * (this.flinch > 0.3 ? -3 : 1));
      const f = this.game.curve.frame(this.game.u + this.dashDist / this.game.curve.length);
      this.group.position.copy(f.p); this.group.position.y = Math.max(0, f.p.y);
      if (this.dashDist <= 2.61 && !this.bumped) {
        this.bumped = true;
        this.onStage?.('bump');
        setTimeout(() => (this.bumped = false), 1200);
        this.dashDist = 5;
      }
    }
    super.update(dt, t, camPos);
    if (this.stage === 0) {
      const p = new THREE.Vector3();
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
      this.dashDist = (this.baseU - this.game.u) * this.game.curve.length + 4;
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

export const sharedMats = { paintMats, woodMat, chipGeo, starGeo, starMat };
export { pick };
