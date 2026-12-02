import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const UP = new THREE.Vector3(0, 1, 0);
export const PAINT = ['#d8392b', '#f2b029', '#2f6fc0', '#35994a'];
export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = (a) => a[Math.floor(Math.random() * a.length)];

export function canvasTex(w, h, fn) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  fn(c.getContext('2d'), w, h);
  const tx = new THREE.CanvasTexture(c);
  tx.colorSpace = THREE.SRGBColorSpace;
  tx.anisotropy = 8;
  return tx;
}

export const grain = (base, w, h, x) => {
  x.fillStyle = base; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 160; i++) {
    x.strokeStyle = `rgba(120,70,20,${rand(0.04, 0.13)})`;
    x.lineWidth = rand(1, 3);
    x.beginPath();
    const y = rand(0, h);
    x.moveTo(0, y);
    for (let k = 0; k <= 8; k++) x.lineTo((k / 8) * w, y + Math.sin(k + y) * rand(2, 6));
    x.stroke();
  }
};

const grainTiles = new Map();
function grainTile(size) {
  if (!grainTiles.has(size)) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    grain('#f4dcae', size, size, c.getContext('2d'));
    grainTiles.set(size, c);
  }
  return grainTiles.get(size);
}

// One face of an alphabet block. ' ' draws a little space bar.
function drawFace(x, ch, color, size) {
  const k = size / 256, w = size, h = size;
  x.drawImage(grainTile(size), 0, 0);
  x.strokeStyle = color; x.lineWidth = 26 * k;
  x.strokeRect(20 * k, 20 * k, w - 40 * k, h - 40 * k);
  x.fillStyle = color;
  if (ch === ' ') {
    x.beginPath(); x.roundRect(56 * k, 150 * k, 144 * k, 40 * k, 14 * k); x.fill();
    return;
  }
  x.font = `${170 * k}px ABeeZee`;
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.lineWidth = 10 * k; x.lineJoin = 'round';
  x.strokeText(ch, w / 2, h * 0.54); x.fillText(ch, w / 2, h * 0.54);
}

const faceCache = new Map();
export function letterFace(ch, color, size = 256) {
  const id = `${ch}|${color}|${size}`;
  if (!faceCache.has(id)) faceCache.set(id, canvasTex(size, size, (x) => drawFace(x, ch, color, size)));
  return faceCache.get(id);
}

// Scenery blocks show pictures in softer paint, so only the snake's blocks carry letters.
const SOFT = ['#d9796c', '#e8c46e', '#7a9fcf', '#79b083'];
function drawPicture(x, n, color, size) {
  const k = size / 256, c = size / 2;
  x.drawImage(grainTile(size), 0, 0);
  x.strokeStyle = color; x.lineWidth = 22 * k; x.strokeRect(20 * k, 20 * k, size - 40 * k, size - 40 * k);
  x.fillStyle = color; x.beginPath();
  const r = 62 * k;
  if (n === 0) for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; x.lineTo(c + Math.cos(a) * rr, c + Math.sin(a) * rr); }
  else if (n === 1) { x.moveTo(c, c + r * 0.8); x.bezierCurveTo(c - r * 1.4, c - r * 0.2, c - r * 0.5, c - r * 1.1, c, c - r * 0.35); x.bezierCurveTo(c + r * 0.5, c - r * 1.1, c + r * 1.4, c - r * 0.2, c, c + r * 0.8); }
  else if (n === 2) x.arc(c, c, r * 0.8, 0, 7);
  else if (n === 3) { x.moveTo(c, c - r * 0.85); x.lineTo(c + r, c + r * 0.7); x.lineTo(c - r, c + r * 0.7); }
  else if (n === 4) { x.arc(c, c, r * 0.8, 0.6, 5.7); x.arc(c + r * 0.35, c, r * 0.55, 5.4, 0.9, true); }
  else { x.moveTo(c, c - r); x.lineTo(c + r * 0.8, c); x.lineTo(c, c + r); x.lineTo(c - r * 0.8, c); }
  x.closePath(); x.fill();
}

const LETTERS = 'abcdefghijklmnopqrstuvwxyz', COLS = 13, ROWS = 8, CELL = 128;
let atlasMat = null;
const atlasGeos = new Map();
function atlasBlock(ch, color) {
  atlasMat ||= new THREE.MeshStandardMaterial({ roughness: 0.55, map: canvasTex(COLS * CELL, ROWS * CELL, (x) => {
    for (let i = 0; i < 104; i++) {
      x.save(); x.translate((i % COLS) * CELL, Math.floor(i / COLS) * CELL);
      drawPicture(x, i % 6, SOFT[Math.floor(i / 26)], CELL);
      x.restore();
    }
  }) });
  const i = PAINT.indexOf(color) * 26 + LETTERS.indexOf(ch);
  if (!atlasGeos.has(i)) {
    const g = new THREE.BoxGeometry(1, 1, 1), uv = g.attributes.uv;
    const col = i % COLS, row = Math.floor(i / COLS);
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (col + uv.getX(k)) / COLS, (ROWS - 1 - row + uv.getY(k)) / ROWS);
    atlasGeos.set(i, g);
  }
  return new THREE.Mesh(atlasGeos.get(i), atlasMat);
}

// Merges static scenery into one mesh per look, so hundreds of draw calls become a few dozen.
function bake(group) {
  group.updateMatrixWorld(true);
  const buckets = new Map();
  group.traverse((o) => {
    if (!o.isMesh) return;
    const mats = [].concat(o.material);
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    const wp = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);
    const slice = Math.floor((Math.atan2(wp.z, wp.x) + Math.PI) / (Math.PI / 4));
    const parts = Array.isArray(o.material) ? g.groups : [{ start: 0, count: g.attributes.position.count, materialIndex: 0 }];
    for (const { start, count, materialIndex } of parts) {
      const m = mats[materialIndex];
      if (!m.visible) continue;
      // split the room into slices so off-screen scenery is still skipped
      const key = `${m.type}${m.color.getHex()}${m.map?.uuid}${m.roughness}${m.side}|${slice}`;
      const sub = new THREE.BufferGeometry();
      for (const n of ['position', 'normal', 'uv']) {
        const a = g.attributes[n];
        sub.setAttribute(n, new THREE.BufferAttribute(a.array.slice(start * a.itemSize, (start + count) * a.itemSize), a.itemSize));
      }
      if (!buckets.has(key)) buckets.set(key, { m, geos: [] });
      buckets.get(key).geos.push(sub);
    }
  });
  group.clear();
  for (const { m, geos } of buckets.values()) {
    const mesh = new THREE.Mesh(mergeGeometries(geos), m);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
}

// The track: a closed loop with one raised bridge.
export function makeCurve() {
  const pts = [];
  const N = 30;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const r = 38 + Math.sin(a * 3) * 7 + Math.cos(a * 5) * 3;
    const bridge = Math.max(0, Math.cos(a - Math.PI * 1.3)) ** 10 * 1.6;
    pts.push(new THREE.Vector3(Math.cos(a) * r, bridge, Math.sin(a) * r));
  }
  const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
  curve.arcLengthDivisions = 3000;
  curve.length = curve.getLength();
  // track distance from b forward to a, across the loop's seam
  curve.ahead = (a, b) => ((((a - b) % 1) + 1) % 1) * curve.length;
  curve.frame = (u) => {
    u = ((u % 1) + 1) % 1;
    const p = curve.getPointAt(u);
    const t = curve.getTangentAt(u);
    const side = new THREE.Vector3(t.z, 0, -t.x).normalize().negate();
    return { p, t, side };
  };
  return curve;
}

export function besideRail(curve, minOff, maxOff) {
  const f = curve.frame(Math.random());
  const off = rand(minOff, maxOff) * (Math.random() < 0.5 ? -1 : 1);
  const p = f.p.addScaledVector(f.side, off);
  p.y = 0;
  return p;
}

function ribbon(curve, half, y, mat, offset = 0, M = 1600) {
  const pos = [], uvs = [], idx = [];
  for (let i = 0; i <= M; i++) {
    const f = curve.frame(i / M);
    for (const sx of [-1, 1]) {
      const p = f.p.clone().addScaledVector(f.side, offset + sx * half);
      pos.push(p.x, p.y + y, p.z); uvs.push(sx < 0 ? 0 : 1, (i / M) * curve.length * 0.5);
    }
    if (i < M) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat);
  m.receiveShadow = true;
  return m;
}

function trackSide(curve, sx, mat, M = 1600) {
  const pos = [], idx = [];
  for (let i = 0; i <= M; i++) {
    const f = curve.frame(i / M);
    const p = f.p.clone().addScaledVector(f.side, sx * 0.5);
    pos.push(p.x, p.y - 0.02, p.z, p.x, p.y + 0.14, p.z);
    if (i < M) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx); geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

const wood = canvasTex(256, 256, (x, w, h) => grain('#e3bd85', w, h, x));
wood.wrapS = wood.wrapT = THREE.RepeatWrapping;
export const woodMat = new THREE.MeshStandardMaterial({ map: wood, roughness: 0.55 });

export function makeStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 400);
  scene.add(camera);
  const curve = makeCurve();

  const wallColor = '#9fc3dd';
  scene.background = new THREE.Color(wallColor);
  scene.fog = new THREE.Fog(wallColor, 22, 115);
  const hemi = new THREE.HemisphereLight('#fff6e6', '#8a6a48', 1.5);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff1d8', 3.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 80 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);

  // fixed room: floor, wall, windows, track
  const planks = canvasTex(1024, 1024, (x, w, h) => {
    const tones = ['#c98f55', '#bd8249', '#d39b60', '#b87a43'];
    for (let r = 0; r < 8; r++) {
      x.fillStyle = tones[r % 4]; x.fillRect(0, (r * h) / 8, w, h / 8);
      for (let i = 0; i < 40; i++) {
        x.strokeStyle = `rgba(90,50,15,${rand(0.05, 0.15)})`;
        x.beginPath(); const y = (r * h) / 8 + rand(4, h / 8 - 4); x.moveTo(0, y); x.bezierCurveTo(w / 3, y + rand(-6, 6), (2 * w) / 3, y + rand(-6, 6), w, y); x.stroke();
      }
      x.fillStyle = 'rgba(60,30,10,0.55)'; x.fillRect(0, (r * h) / 8, w, 3);
      x.fillRect(rand(100, w - 100), (r * h) / 8, 3, h / 8);
    }
  });
  planks.wrapS = planks.wrapT = THREE.RepeatWrapping;
  planks.repeat.set(16, 16);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), new THREE.MeshStandardMaterial({ map: planks, roughness: 0.55 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const paper = canvasTex(512, 512, (x, w, h) => {
    for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#b8d5ea' : '#a9cbe2'; x.fillRect((i * w) / 8, 0, w / 8, h); }
    for (let i = 0; i < 40; i++) { x.fillStyle = '#f7f3ea'; x.beginPath(); x.arc(rand(0, w), rand(0, h - 60), 3, 0, 7); x.fill(); }
    x.fillStyle = '#f7f3ea'; x.fillRect(0, h - 40, w, 40);
  });
  paper.wrapS = THREE.RepeatWrapping; paper.repeat.set(24, 1);
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(78, 78, 26, 96, 1, true), new THREE.MeshStandardMaterial({ map: paper, side: THREE.BackSide, roughness: 0.9 }));
  wall.position.y = 13;
  // a ceiling and a skirting board, so it reads as a room and not a silo
  const ceiling = new THREE.Mesh(new THREE.CircleGeometry(78, 96), new THREE.MeshBasicMaterial({ color: '#efe3cc' }));
  ceiling.rotation.x = Math.PI / 2; ceiling.position.y = 26;
  const skirting = new THREE.Mesh(new THREE.CylinderGeometry(77.7, 77.7, 1.6, 96, 1, true), new THREE.MeshStandardMaterial({ color: '#f7f3ea', side: THREE.BackSide, roughness: 0.6 }));
  skirting.position.y = 0.8;
  scene.add(wall, ceiling, skirting);
  const sky = canvasTex(256, 256, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#5fb0ea'); g.addColorStop(1, '#d9f0ff');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.fillStyle = 'rgba(255,255,255,0.9)';
    [[70, 90], [170, 60], [200, 150]].forEach(([cx, cy]) => { for (let i = 0; i < 4; i++) { x.beginPath(); x.arc(cx + i * 14 - 20, cy + Math.sin(i) * 6, 18, 0, 7); x.fill(); } });
    x.fillStyle = '#f7f3ea'; x.fillRect(0, h / 2 - 5, w, 10); x.fillRect(w / 2 - 5, 0, 10, h);
  });
  for (const a of [0.4, 2.5, 4.4]) {
    const win = new THREE.Mesh(new THREE.PlaneGeometry(14, 11), new THREE.MeshBasicMaterial({ map: sky, fog: false }));
    win.position.set(Math.cos(a) * 77.5, 12, Math.sin(a) * 77.5);
    win.lookAt(0, 12, 0);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(15, 12, 0.4), new THREE.MeshStandardMaterial({ color: '#f7f3ea' }));
    frame.position.copy(win.position).multiplyScalar(1.004); frame.lookAt(0, 12, 0);
    scene.add(frame, win);
  }

  const grooveMat = new THREE.MeshStandardMaterial({ color: '#8d6236', roughness: 0.8 });
  scene.add(ribbon(curve, 0.5, 0.14, woodMat));
  scene.add(ribbon(curve, 0.05, 0.142, grooveMat, -0.22));
  scene.add(ribbon(curve, 0.05, 0.142, grooveMat, 0.22));
  const sideMat = new THREE.MeshStandardMaterial({ color: '#c99a5e', side: THREE.DoubleSide, roughness: 0.7 });
  scene.add(trackSide(curve, -1, sideMat), trackSide(curve, 1, sideMat));
  // bridge legs
  for (let i = 0; i < 400; i++) {
    const f = curve.frame(i / 400);
    if (f.p.y < 0.25 || i % 3) continue;
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.9, f.p.y, 0.18), woodMat);
    leg.position.set(f.p.x, f.p.y / 2, f.p.z);
    leg.lookAt(f.p.x + f.side.x, f.p.y / 2, f.p.z + f.side.z);
    leg.castShadow = true;
    scene.add(leg);
  }

  const dressing = new THREE.Group();
  scene.add(dressing);

  return { renderer, scene, camera, curve, sun, hemi, dressing };
}


// Each world dresses the same room differently.
export function dressWorld(stage, worldId) {
  const { dressing, curve } = stage;
  dressing.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); if (o.userData.own) o.material.map.dispose(); } });
  dressing.clear();
  const add = (o) => { o.traverse((c) => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } }); dressing.add(o); return o; };

  const rugCols = { rug: ['#1f8a8a', '#f2b029', '#1f8a8a', '#e86f51', '#1f8a8a', '#f4e3c4', '#1f8a8a'], blocks: ['#5a7fc4', '#f4e3c4', '#5a7fc4', '#f2b029', '#5a7fc4'], books: ['#8a3b55', '#f2b029', '#8a3b55', '#f4e3c4', '#8a3b55'], toybox: ['#35994a', '#f4e3c4', '#d8392b', '#f4e3c4', '#35994a', '#2f6fc0', '#35994a'] }[worldId];
  const rugTex = canvasTex(64, 1024, (x, w, h) => {
    rugCols.forEach((c, i) => { x.fillStyle = c; x.fillRect(0, (i * h) / rugCols.length, w, h / rugCols.length); });
    for (let i = 0; i < 3000; i++) { x.fillStyle = `rgba(255,255,255,${rand(0, 0.08)})`; x.fillRect(rand(0, w), rand(0, h), 1, 2); }
  });
  const rug = new THREE.Mesh(new THREE.RingGeometry(29, 49, 160, 1), new THREE.MeshStandardMaterial({ map: rugTex, roughness: 1 }));
  const uv = rug.geometry.attributes.uv, rp = rug.geometry.attributes.position;
  for (let i = 0; i < uv.count; i++) { const r = Math.hypot(rp.getX(i), rp.getY(i)); uv.setXY(i, 0.5, (r - 29) / 20); }
  rug.rotation.x = -Math.PI / 2; rug.position.y = 0.01; rug.receiveShadow = true;
  rug.userData.own = true;

  const towers = (count, maxH) => {
    for (let t = 0; t < count; t++) {
      const base = besideRail(curve, 3.2, 15);
      const hgt = Math.floor(rand(1, maxH));
      const s = rand(0.7, 1.2);
      for (let k = 0; k < hgt; k++) {
        const b = atlasBlock(pick(LETTERS), PAINT[(k + t) % 4]);
        b.scale.setScalar(s);
        b.position.set(base.x + rand(-0.08, 0.08), s / 2 + k * s, base.z + rand(-0.08, 0.08));
        b.rotation.y = rand(-0.4, 0.4);
        add(b);
      }
    }
  };

  const crayons = (n) => {
    const cols = ['#d8392b', '#2f6fc0', '#35994a', '#8e44ad', '#f2b029', '#e86f51'];
    for (let i = 0; i < n; i++) {
      const c = new THREE.Group();
      const col = new THREE.MeshStandardMaterial({ color: cols[i % 6], roughness: 0.5 });
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 2.2, 6), col);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.4, 6), col);
      tip.position.y = 1.3;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.9, 6), new THREE.MeshStandardMaterial({ color: '#f4e3c4', roughness: 0.8 }));
      c.add(body, tip, band);
      c.rotation.set(Math.PI / 2, 0, rand(0, 6));
      c.position.copy(besideRail(curve, 1.6, 12)); c.position.y = 0.16;
      add(c);
    }
  };

  const balls = (n) => {
    const ballTex = canvasTex(256, 128, (x, w, h) => PAINT.forEach((c, i) => { x.fillStyle = c; x.fillRect((i * w) / 4, 0, w / 4, h); }));
    for (let i = 0; i < n; i++) {
      const r = rand(0.8, 1.6);
      const b = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 20), new THREE.MeshStandardMaterial({ map: ballTex, roughness: 0.3 }));
      b.position.copy(besideRail(curve, 3, 14)); b.position.y = r; b.rotation.set(rand(0, 1), rand(0, 6), 0);
      add(b);
    }
  };

  const bookMat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 });
  const pages = new THREE.MeshStandardMaterial({ color: '#f6efe0', roughness: 0.9 });
  const coverCols = ['#2f6fc0', '#d8392b', '#35994a', '#f2b029', '#8e44ad', '#e86f51', '#1f8a8a'];

  const tunnels = (kind, ats) => {
    for (const at of ats) {
      const f = curve.frame(at);
      const yaw = Math.atan2(f.t.x, f.t.z);
      const tun = new THREE.Group();
      for (let k = -1; k <= 1; k++) {
        if (kind === 'books') {
          const cover = bookMat(coverCols[(k + 2 + Math.floor(at * 10)) % 7]);
          for (const sx of [-1, 1]) {
            const book = new THREE.Mesh(new THREE.BoxGeometry(0.35, 2.4, 1.7), [cover, cover, pages, pages, cover, cover]);
            book.position.set(sx * 1.0, 1.2, k * 1.75);
            tun.add(book);
          }
          const roof = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.35, 1.7), [pages, pages, cover, cover, cover, cover]);
          roof.position.set(0, 2.58, k * 1.75);
          tun.add(roof);
        } else if (kind === 'blocks') {
          for (const sx of [-1, 1]) for (let y = 0; y < 3; y++) {
            const b = atlasBlock(LETTERS[(y * 7 + k * 3 + 26) % 26], PAINT[(y + k + 4) % 4]);
            b.scale.setScalar(0.8); b.position.set(sx * 1.05, 0.4 + y * 0.8, k * 0.82);
            tun.add(b);
          }
          const roof = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.35, 0.8), new THREE.MeshStandardMaterial({ color: PAINT[(k + 3) % 4], roughness: 0.4 }));
          roof.position.set(0, 2.55, k * 0.82);
          tun.add(roof);
        } else {
          const card = new THREE.MeshStandardMaterial({ color: '#c79a62', roughness: 0.9 });
          const box = new THREE.Mesh(new THREE.BoxGeometry(3, 2.6, 1.9), card);
          box.position.set(0, 1.3, k * 1.9);
          // hollow it with an inner dark box so the train passes through a doorway
          const hole = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.05, 1.95), new THREE.MeshStandardMaterial({ color: '#4a3420', side: THREE.BackSide }));
          hole.position.set(0, 1.02, k * 1.9);
          tun.add(box, hole);
          box.material = [card, card, card, card, new THREE.MeshBasicMaterial({ visible: false }), new THREE.MeshBasicMaterial({ visible: false })];
        }
      }
      tun.position.copy(f.p); tun.position.y = 0; tun.rotation.y = yaw;
      add(tun);
    }
  };

  const shelves = (n) => {
    for (let i = 0; i < n; i++) {
      const base = besideRail(curve, 3, 13);
      const row = new THREE.Group();
      const count = Math.floor(rand(4, 9));
      let x = 0;
      for (let k = 0; k < count; k++) {
        const w = rand(0.35, 0.6), h = rand(1.8, 3.2), d = rand(1.3, 1.8);
        const cover = bookMat(pick(coverCols));
        const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [cover, cover, pages, pages, cover, cover]);
        b.position.set(x + w / 2, h / 2, 0); b.rotation.z = k === count - 1 ? -0.35 : 0;
        if (k === count - 1) b.position.x += 0.4;
        x += w + 0.02;
        row.add(b);
      }
      row.position.copy(base); row.rotation.y = rand(0, 6);
      add(row);
    }
  };

  const toys = (n) => {
    for (let i = 0; i < n; i++) {
      const p = besideRail(curve, 2.5, 13);
      const kind = i % 3;
      const g = new THREE.Group();
      if (kind === 0) { // drum
        const shell = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1.1, 32), new THREE.MeshStandardMaterial({ color: pick(PAINT), roughness: 0.35 }));
        const skin = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.02, 0.05, 32), new THREE.MeshStandardMaterial({ color: '#f7efe0' }));
        shell.position.y = 0.55; skin.position.y = 1.12;
        g.add(shell, skin);
      } else if (kind === 1) { // spinning top
        const body = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.6, 0.6], [0.9, 0.8], [0.15, 1.1], [0.1, 1.5], [0, 1.5]].map(([a, b]) => new THREE.Vector2(a, b)), 32), new THREE.MeshStandardMaterial({ color: pick(PAINT), roughness: 0.3 }));
        g.add(body); g.rotation.z = 0.25;
      } else { // stacking rings
        for (let k = 0; k < 5; k++) {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.75 - k * 0.12, 0.2, 14, 32), new THREE.MeshStandardMaterial({ color: PAINT[k % 4], roughness: 0.35 }));
          ring.rotation.x = Math.PI / 2; ring.position.y = 0.2 + k * 0.36;
          g.add(ring);
        }
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.2, 10), woodMat);
        pole.position.y = 1.1; g.add(pole);
      }
      g.position.copy(p); g.scale.setScalar(rand(0.9, 1.4));
      add(g);
    }
  };

  // each world has its own time of day
  const light = { rug: ['#fff6e6', 3.4, '#fff1d8'], blocks: ['#f4fbff', 3.6, '#ffffff'], books: ['#ffe2c0', 2.9, '#ffd29a'], toybox: ['#e6e4ff', 3.0, '#ffe7c4'] }[worldId];
  stage.hemi.color.set(light[0]); stage.sun.intensity = light[1]; stage.sun.color.set(light[2]);
  const T = { rug: [0.2, 0.45, 0.85], blocks: [0.12, 0.35, 0.85, 0.95], books: [0.12, 0.35, 0.82, 0.94], toybox: [0.2, 0.5, 0.8] }[worldId];
  stage.tunnelAts = T;
  if (worldId === 'rug') { crayons(34); balls(8); towers(30, 4); tunnels('books', T); }
  if (worldId === 'blocks') { towers(110, 8); balls(3); tunnels('blocks', T); }
  if (worldId === 'books') { shelves(60); crayons(12); tunnels('books', T); }
  if (worldId === 'toybox') { toys(45); balls(10); towers(20, 4); tunnels('box', T); }
  bake(dressing);
  dressing.add(rug);
}

export class Particles {
  constructor(scene) { this.scene = scene; this.live = []; }
  burst(pos, { count = 16, geo, mats, speed = 3, up = 2.5, gravity = 6, size = 1, life = 0.9, spin = 6 }) {
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mats[i % mats.length]);
      m.position.copy(pos);
      m.scale.setScalar(size * rand(0.6, 1.2));
      m.rotation.set(rand(0, 6), rand(0, 6), rand(0, 6));
      const v = new THREE.Vector3(rand(-1, 1), rand(0.2, 1), rand(-1, 1)).normalize().multiplyScalar(speed * rand(0.5, 1));
      v.y += up;
      this.scene.add(m);
      this.live.push({ m, v, gravity, life, age: 0, spin: rand(-spin, spin), s0: m.scale.x, floor: -99 });
    }
  }
  debris(mesh, v, floor, life = 1.8) {
    const wp = new THREE.Vector3(), wq = new THREE.Quaternion(), ws = new THREE.Vector3();
    mesh.updateWorldMatrix(true, false);
    mesh.matrixWorld.decompose(wp, wq, ws);
    this.scene.add(mesh);
    mesh.position.copy(wp); mesh.quaternion.copy(wq); mesh.scale.copy(ws);
    this.live.push({ m: mesh, v, gravity: 14, life, age: 0, spin: rand(-9, 9), s0: ws.x, s1: ws.clone(), floor, bounce: true });
  }
  update(dt) {
    this.live = this.live.filter((p) => {
      p.age += dt;
      p.v.y -= p.gravity * dt;
      p.m.position.addScaledVector(p.v, dt);
      if (p.bounce && p.m.position.y < p.floor) {
        p.m.position.y = p.floor; p.v.y *= -0.35; p.v.x *= 0.6; p.v.z *= 0.6; p.spin *= 0.5;
      }
      p.m.rotation.x += p.spin * dt; p.m.rotation.z += p.spin * 0.7 * dt;
      const k = p.age / p.life;
      const f = k > 0.7 ? Math.max(0, 1 - (k - 0.7) / 0.3) : 1;
      if (p.s1) p.m.scale.copy(p.s1).multiplyScalar(f); else p.m.scale.setScalar(p.s0 * f);
      if (k >= 1) { this.scene.remove(p.m); return false; }
      return true;
    });
  }
}
