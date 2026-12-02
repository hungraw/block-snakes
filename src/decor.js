import * as THREE from 'three';
import { canvasTex, rand, pick, PAINT, besideRail, atlasBlock, LETTERS, woodMat, bake } from './scene.js';

// Each world gets its own wallpaper, sky and furniture, plus toys that move by themselves.
const ROOMS = {
  rug: { paper: ['#f4dc98', '#efd189'], motif: 'star', ink: '#fff7e2', sky: ['#7cc3f0', '#fde7c8'], clouds: 0.9, curtain: '#e86f51', furniture: ['bed', 'chest', 'lamp'] },
  blocks: { paper: ['#c3e6d2', '#b5dec7'], motif: 'cloud', ink: '#f7fbf4', sky: ['#3f9be0', '#cfeeff'], clouds: 1, curtain: '#2f6fc0', furniture: ['wardrobe', 'chest', 'lamp'] },
  books: { paper: ['#e9b6a0', '#e2a991'], motif: 'dot', ink: '#f7efe0', sky: ['#e8794a', '#ffd27a'], sun: true, clouds: 0.5, curtain: '#35994a', furniture: ['bookcase', 'chair', 'lamp'] },
  toybox: { paper: ['#c8bfe8', '#bdb3e0'], motif: 'moon', ink: '#fff5c8', sky: ['#1d2552', '#4b3f8a'], stars: true, clouds: 0, curtain: '#8e44ad', furniture: ['bed', 'wardrobe', 'chest'] },
};

const star = (x, cx, cy, r) => { x.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } x.fill(); };
const moon = (x, cx, cy, r) => { x.beginPath(); x.arc(cx, cy, r, 0.5, 5.8); x.arc(cx + r * 0.45, cy - r * 0.1, r * 0.75, 5.5, 0.8, true); x.fill(); };
const cloud = (x, cx, cy, r) => { x.beginPath(); for (let i = 0; i < 4; i++) x.arc(cx + (i - 1.5) * r * 0.8, cy + Math.sin(i * 2) * r * 0.25, r * (i % 3 ? 0.7 : 0.55), 0, 7); x.fill(); };

const disposeAll = (g) => g.traverse((o) => {
  if (o.geometry) o.geometry.dispose();
  for (const m of [].concat(o.material || [])) { m.map?.dispose(); m.dispose(); }
});

export function dressRoom(stage, worldId) {
  const R = ROOMS[worldId], { scene, wall, curve } = stage;
  if (stage.live) { disposeAll(stage.live); scene.remove(stage.live); }
  const live = (stage.live = new THREE.Group());
  scene.add(live);
  const ticks = [];
  // still pieces are merged into a few meshes; anything that moves stays in live
  const still = new THREE.Group();
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });
  const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
  const shade = (o) => o.traverse((c) => { if (c.isMesh) c.castShadow = c.receiveShadow = true; });
  // put o against the wall at angle a, facing the middle of the room
  const atWall = (o, a, r, y = 0, to = still) => { o.position.set(Math.cos(a) * r, y, Math.sin(a) * r); o.lookAt(0, y, 0); to.add(o); return o; };

  // wallpaper
  wall.material.map?.dispose();
  wall.material.map = canvasTex(512, 512, (x, w, h) => {
    for (let i = 0; i < 8; i++) { x.fillStyle = R.paper[i % 2]; x.fillRect((i * w) / 8, 0, w / 8, h); }
    x.fillStyle = R.ink;
    for (let i = 0; i < 14; i++) {
      const cx = ((i % 4) + (Math.floor(i / 4) % 2) * 0.5) * (w / 4) + 32, cy = 40 + Math.floor(i / 4) * 110;
      if (R.motif === 'star') star(x, cx, cy, 16);
      else if (R.motif === 'cloud') cloud(x, cx, cy, 18);
      else if (R.motif === 'moon') (i % 2 ? moon : star)(x, cx, cy, 14);
      else { x.beginPath(); x.arc(cx, cy, 6, 0, 7); x.fill(); }
    }
    x.fillStyle = '#f7f3ea'; x.fillRect(0, h - 40, w, 40);
  });
  wall.material.map.wrapS = THREE.RepeatWrapping; wall.material.map.repeat.set(24, 1);
  wall.material.needsUpdate = true;
  scene.background.set(R.paper[1]).lerp(new THREE.Color('#ffffff'), 0.15);
  scene.fog.color.copy(scene.background);

  // windows: a sky, drifting clouds, a frame and swaying curtains
  const skyTex = canvasTex(512, 256, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, R.sky[0]); g.addColorStop(1, R.sky[1]);
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    if (R.sun) { x.fillStyle = '#ffe9a8'; x.beginPath(); x.arc(w * 0.62, h * 0.78, 46, 0, 7); x.fill(); }
    if (R.stars) { x.fillStyle = '#fff5c8'; for (let i = 0; i < 40; i++) star(x, rand(0, w), rand(0, h * 0.8), rand(2, 5)); moon(x, w * 0.75, h * 0.3, 30); }
  });
  const cloudTex = canvasTex(512, 256, (x, w) => {
    x.fillStyle = `rgba(255,255,255,${R.clouds})`;
    for (let i = 0; i < 5; i++) cloud(x, (i + 0.5) * (w / 5), rand(50, 170), rand(22, 34));
  });
  cloudTex.wrapS = THREE.RepeatWrapping;
  const frameMat = std('#f7f3ea'), curtainMat = std(R.curtain, { side: THREE.DoubleSide, roughness: 0.9 });
  const curtains = [];
  for (const [a, w, h] of [[0.4, 14, 11], [2.5, 24, 14], [4.4, 14, 11]]) {
    const g = new THREE.Group();
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: skyTex, fog: false }));
    const clouds = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: cloudTex, transparent: true, fog: false }));
    clouds.position.z = 0.05;
    g.add(sky, clouds);
    for (const [bw, bh, bx, by] of [[w + 1, 0.6, 0, h / 2], [w + 1, 1, 0, -h / 2], [0.6, h, -w / 2, 0], [0.6, h, w / 2, 0], [w, 0.35, 0, 0], [0.35, h, 0, 0]]) {
      const bar = box(bw, bh, 0.4, frameMat); bar.position.set(bx, by, 0.2); g.add(bar);
    }
    for (const sx of [-1, 1]) {
      const c = new THREE.Mesh(new THREE.PlaneGeometry(3.4, h + 3, 12, 1), curtainMat);
      c.position.set(sx * (w / 2 + 1.2), 0.5, 0.8);
      c.userData.x = Float32Array.from(c.geometry.attributes.position.array);
      g.add(c); curtains.push(c);
    }
    atWall(g, a, 77.4, 12, live);
  }
  let tt = 0;
  ticks.push((dt) => {
    tt += dt;
    cloudTex.offset.x += dt * 0.006;
    for (const [i, c] of curtains.entries()) {
      const p = c.geometry.attributes.position, b = c.userData.x;
      for (let k = 0; k < p.count; k++) p.setZ(k, Math.sin(b[k * 3] * 3.5 + i) * 0.22 + Math.sin(tt * 1.3 + b[k * 3] * 1.5 + i) * 0.12 * (1 - (b[k * 3 + 1] / 8 + 0.5)));
      p.needsUpdate = true;
    }
  });

  // furniture against the wall between the windows, and crayon drawings above it
  const furniture = {
    bed: () => {
      const g = new THREE.Group(), quilt = canvasTex(256, 256, (x, w) => { for (let i = 0; i < 16; i++) { x.fillStyle = PAINT[(i + Math.floor(i / 4)) % 4]; x.fillRect((i % 4) * w / 4, Math.floor(i / 4) * w / 4, w / 4, w / 4); } });
      const frame = box(14, 2.4, 22, woodMat); frame.position.y = 1.6;
      const top = box(14.4, 1.4, 20, new THREE.MeshStandardMaterial({ map: quilt, roughness: 0.9 })); top.position.set(0, 3.4, 1);
      const pillow = box(9, 1.4, 3.6, std('#f7f3ea')); pillow.position.set(0, 3.9, -8.4);
      const head = box(14, 8, 1, woodMat); head.position.set(0, 4, -11);
      g.add(frame, top, pillow, head); g.rotation.y = Math.PI / 2; return g;
    },
    wardrobe: () => {
      const g = new THREE.Group(), m = std('#e8d2ad');
      const body = box(14, 22, 6, m); body.position.y = 11;
      for (const sx of [-1, 1]) { const k = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 8), std('#c99a5e')); k.position.set(sx * 0.9, 11, 3.1); g.add(k); }
      const line = box(0.15, 21, 0.1, std('#b98a55')); line.position.set(0, 11, 3.05);
      g.add(body, line); return g;
    },
    chest: () => {
      const g = new THREE.Group(), m = std(pick(PAINT), { roughness: 0.4 });
      const body = box(12, 6, 6, m); body.position.y = 3;
      const lid = box(12.4, 1, 6.4, std('#f2b029')); lid.position.y = 6.5;
      for (let i = 0; i < 3; i++) { const b = atlasBlock(pick(LETTERS), PAINT[i]); b.scale.setScalar(2); b.position.set(-3 + i * 3, 8, 0); b.rotation.y = rand(-0.4, 0.4); g.add(b); }
      g.add(body, lid); return g;
    },
    lamp: () => {
      const g = new THREE.Group();
      const top = box(10, 0.6, 7, woodMat); top.position.y = 7;
      for (const [x, z] of [[-4.5, -3], [4.5, -3], [-4.5, 3], [4.5, 3]]) { const l = box(0.6, 7, 0.6, woodMat); l.position.set(x, 3.5, z); g.add(l); }
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.6, 4, 10), std('#c99a5e')); stem.position.set(2, 9.3, 0);
      const shadeM = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.4, 2.6, 20, 1, true), std('#fff1c8', { emissive: '#ffcf7a', emissiveIntensity: 0.9, side: THREE.DoubleSide }));
      shadeM.position.set(2, 12, 0);
      g.add(top, stem, shadeM); return g;
    },
    bookcase: () => {
      const g = new THREE.Group();
      const back = box(16, 20, 4, woodMat); back.position.y = 10; g.add(back);
      for (let r = 0; r < 4; r++) {
        let x = -7.2;
        while (x < 6.8) { const w = rand(0.5, 1.1), h = rand(2.6, 3.8); const b = box(w, h, 3, std(pick(['#2f6fc0', '#d8392b', '#35994a', '#f2b029', '#8e44ad']))); b.position.set(x + w / 2, 1 + r * 4.8 + h / 2, 0.8); g.add(b); x += w + 0.08; }
      }
      return g;
    },
    chair: () => {
      const g = new THREE.Group(), m = std('#c0503d', { roughness: 0.9 });
      const seat = box(9, 3, 8, m); seat.position.y = 2.5;
      const back = box(9, 7, 2, m); back.position.set(0, 6, -3.5);
      for (const sx of [-1, 1]) { const arm = box(1.6, 4.5, 8, m); arm.position.set(sx * 5, 3.5, 0); g.add(arm); }
      g.add(seat, back); return g;
    },
  };
  const drawings = [
    (x, w, h) => { x.fillStyle = '#7cc3f0'; x.fillRect(0, 0, w, h * 0.7); x.fillStyle = '#35994a'; x.fillRect(0, h * 0.7, w, h); x.fillStyle = '#f2b029'; x.beginPath(); x.arc(w * 0.78, h * 0.22, 24, 0, 7); x.fill(); x.fillStyle = '#d8392b'; x.fillRect(w * 0.25, h * 0.45, 70, 60); x.beginPath(); x.moveTo(w * 0.2, h * 0.46); x.lineTo(w * 0.25 + 35, h * 0.22); x.lineTo(w * 0.25 + 78, h * 0.46); x.fill(); },
    (x, w, h) => { x.fillStyle = '#fff7e2'; x.fillRect(0, 0, w, h); x.lineWidth = 16; x.lineCap = 'round'; ['#d8392b', '#f2b029', '#35994a', '#2f6fc0'].forEach((c, i) => { x.strokeStyle = c; x.beginPath(); x.arc(w / 2, h * 0.95, 100 - i * 18, Math.PI, 0); x.stroke(); }); },
    (x, w, h) => { x.fillStyle = '#fff7e2'; x.fillRect(0, 0, w, h); x.strokeStyle = '#35994a'; x.lineWidth = 22; x.lineCap = 'round'; x.beginPath(); for (let i = 0; i <= 20; i++) x.lineTo(30 + i * 9.8, h / 2 + Math.sin(i / 2.5) * 34); x.stroke(); x.fillStyle = '#222'; x.beginPath(); x.arc(222, h / 2 + Math.sin(8) * 34 - 4, 4, 0, 7); x.fill(); },
  ];
  R.furniture.forEach((kind, i) => {
    const a = [1.45, 3.45, 5.4][i];
    const f = furniture[kind](); shade(f); atWall(f, a, kind === 'bed' ? 66 : 72);
    const pic = new THREE.Group();
    pic.add(box(7.4, 6, 0.3, std(PAINT[i])), at(new THREE.Mesh(new THREE.PlaneGeometry(6.4, 5), new THREE.MeshStandardMaterial({ map: canvasTex(256, 200, drawings[i]), roughness: 0.9 })), 0, 0, 0.2));
    atWall(pic, a + 0.17, 77.3, 15);
  });

  // a wall clock that keeps real time
  const clock = new THREE.Group();
  const face = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 0.4, 40), std('#f7f3ea'));
  face.rotation.x = Math.PI / 2;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(3, 0.3, 10, 40), std('#d8392b'));
  const hands = [[0.25, 1.6, '#3a2410'], [0.16, 2.4, '#3a2410']].map(([w, l, c]) => { const p = new THREE.Group(), m = box(w, l, 0.1, std(c)); m.position.y = l / 2; p.add(m); p.position.z = 0.3; clock.add(p); return p; });
  clock.add(face, rim);
  atWall(clock, 0.95, 77.3, 18, live);
  ticks.push(() => { const d = new Date(), m = d.getMinutes() + d.getSeconds() / 60; hands[1].rotation.z = -m / 60 * Math.PI * 2; hands[0].rotation.z = -((d.getHours() % 12) + m / 60) / 12 * Math.PI * 2; });

  // a mobile hanging over the middle of the room
  const mobile = new THREE.Group();
  const thread = std('#f7f3ea');
  const shapes = [() => new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.9 : 2; return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r); })), { depth: 0.4, bevelEnabled: false }), std('#f2b029', { roughness: 0.4 })),
    () => new THREE.Mesh(new THREE.SphereGeometry(1.4, 20, 14), std('#d8392b', { roughness: 0.3 })),
    () => { const b = atlasBlock(pick(LETTERS), PAINT[2]); b.scale.setScalar(2.2); return b; },
    () => new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.45, 12, 24), std('#35994a', { roughness: 0.4 }))];
  const arms = [];
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group(), a = (i / 4) * Math.PI * 2, r = 9;
    const s = shapes[i](); s.position.y = -3;
    const str = box(0.06, 3, 0.06, thread); str.position.y = -1.5;
    arm.add(s, str); arm.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    mobile.add(arm); arms.push(s);
  }
  const bar1 = box(18.5, 0.25, 0.25, woodMat), bar2 = box(0.25, 0.25, 18.5, woodMat), top = box(0.06, 8, 0.06, thread);
  top.position.y = 4;
  mobile.add(bar1, bar2, top); mobile.position.set(0, 20, 0);
  live.add(mobile);
  ticks.push((dt) => { mobile.rotation.y += dt * 0.15; arms.forEach((s, i) => (s.rotation.y += dt * (0.4 + i * 0.15))); });

  // a toy plane circling high above the track
  const plane = new THREE.Group(), body = std('#d8392b', { roughness: 0.4 }), wing = std('#f2b029', { roughness: 0.4 });
  const fus = box(4, 1, 1, body), wings = box(1.2, 0.2, 6, wing), tail = box(0.8, 1.2, 0.2, wing), tailW = box(0.8, 0.15, 2.2, wing);
  tail.position.set(-1.8, 0.7, 0); tailW.position.set(-1.8, 0.2, 0);
  const prop = box(0.15, 2.4, 0.3, std('#3a2410')); prop.position.x = 2.1;
  plane.add(fus, wings, tail, tailW, prop); shade(plane);
  const pivot = new THREE.Group(); plane.position.set(0, 0, 34); plane.rotation.x = -0.3;
  pivot.add(plane); pivot.position.y = 10; live.add(pivot);
  ticks.push((dt) => { pivot.rotation.y += dt * 0.22; prop.rotation.x += dt * 30; plane.position.y = Math.sin(tt * 0.7) * 0.8; });

  // spinning tops and wind-up mice beside the track
  for (let i = 0; i < 3; i++) {
    const p = besideRail(curve, 3.5, 9), hold = new THREE.Group(), tilt = new THREE.Group();
    const top = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.6, 0.6], [0.9, 0.8], [0.15, 1.1], [0.1, 1.5], [0, 1.5]].map(([a, b]) => new THREE.Vector2(a, b)), 24), std(PAINT[i], { roughness: 0.3 }));
    tilt.rotation.z = 0.15; tilt.add(top); hold.add(tilt); hold.position.copy(p); shade(hold); live.add(hold);
    ticks.push((dt) => { top.rotation.y += dt * 14; hold.rotation.y += dt * 2; });
  }
  for (let i = 0; i < 2; i++) {
    const c = besideRail(curve, 6, 9), m = new THREE.Group(), grey = std('#9a948c'), pink = std('#f0a6a0');
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.6, 16, 12), grey); b.scale.set(1, 0.75, 1.5); b.position.y = 0.45;
    for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.06, 14), pink); e.rotation.x = Math.PI / 2; e.position.set(sx * 0.3, 0.95, 0.55); m.add(e); }
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), pink); nose.position.set(0, 0.45, 0.95);
    const key = new THREE.Group(); const kb = box(0.6, 0.35, 0.06, std('#f2b029')); kb.position.y = 0.2; key.add(kb); key.position.set(0, 0.85, -0.3);
    m.add(b, nose, key); shade(m); live.add(m);
    let a = rand(0, 6);
    ticks.push((dt) => { a += dt * 0.5; m.position.set(c.x + Math.cos(a) * 2.5, Math.abs(Math.sin(a * 12)) * 0.05, c.z + Math.sin(a) * 2.5); m.rotation.y = -a; key.rotation.z += dt * 4; });
  }

  // a little scatter on the floor: letter tiles and marbles
  const tiles = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.08, 0.5), std('#ffffff', { roughness: 0.5 }), 90);
  const marbles = new THREE.InstancedMesh(new THREE.SphereGeometry(0.14, 10, 8), std('#ffffff', { roughness: 0.15 }), 70);
  const o = new THREE.Object3D(), col = new THREE.Color();
  for (const [mesh, y] of [[tiles, 0.05], [marbles, 0.14]]) {
    for (let i = 0; i < mesh.count; i++) {
      o.position.copy(besideRail(curve, 1.4, 7)); o.position.y = y; o.rotation.set(0, rand(0, 6), 0); o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix); mesh.setColorAt(i, col.set(PAINT[i % 4]));
    }
    mesh.receiveShadow = true; live.add(mesh);
  }

  // one landmark scene per stretch of the lap, so each lap passes different things
  // inside (+1) is towards the middle of the loop; each piece is built with its front facing local -x
  const place = (kind, g, u, off, inside) => {
    const f = curve.frame(u);
    g.position.copy(f.p).addScaledVector(f.side, inside ? off : -off); g.position.y = 0;
    g.rotation.y = Math.atan2(f.t.x, f.t.z) + (inside ? Math.PI : 0);
    shade(g); (['marbles', 'globe', 'horse', 'desklamp'].includes(kind) ? live : still).add(g); return g;
  };
  const cyl = (rt, rb, h, m, seg = 16) => new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
  const L = {
    table: (col) => {
      const g = new THREE.Group();
      g.add(at(box(9, 0.4, 8, std(col, { roughness: 0.4 })), 0, 5.5, 0));
      for (const [x, z] of [[-3.5, -3.5], [3.5, -3.5], [-3.5, 3.5], [3.5, 3.5]]) g.add(at(box(0.5, 5.5, 0.5, woodMat), x, 2.75, z));
      return g;
    },
    crayons: () => {
      const g = new THREE.Group();
      const label = canvasTex(256, 192, (x, w, h) => { x.fillStyle = '#f2b029'; x.fillRect(0, 0, w, h); x.fillStyle = '#35994a'; x.fillRect(0, h * 0.62, w, h); x.fillStyle = '#d8392b'; x.font = '64px ABeeZee'; x.textAlign = 'center'; x.fillText('crayons', w / 2, h * 0.45); });
      const m = std('#f2b029');
      g.add(at(box(1.5, 3, 4, [new THREE.MeshStandardMaterial({ map: label }), m, m, m, m, m]), 0, 1.5, 0));
      g.children[0].material = [m, new THREE.MeshStandardMaterial({ map: label, roughness: 0.7 }), m, m, m, m];
      for (let i = 0; i < 8; i++) { const c = cyl(0.25, 0.25, 4, std(['#d8392b', '#2f6fc0', '#35994a', '#8e44ad'][i % 4]), 6); g.add(at(c, (i % 2) * 0.5 - 0.25, 3 + (i % 3) * 0.3, -1.6 + i * 0.45)); const tip = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.5, 6), c.material); g.add(at(tip, c.position.x, c.position.y + 2.25, c.position.z)); }
      return g;
    },
    dollhouse: (wallCol) => {
      const g = new THREE.Group(), paper = canvasTex(128, 128, (x, w, h) => { x.fillStyle = wallCol; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(255,255,255,0.6)'; for (let i = 0; i < 16; i++) { x.beginPath(); x.arc((i % 4) * 32 + 16, Math.floor(i / 4) * 32 + 16, 4, 0, 7); x.fill(); } });
      const inner = new THREE.MeshStandardMaterial({ map: paper, roughness: 0.8 }), outer = std('#f7f3ea'), roof = std('#d8392b', { roughness: 0.5 });
      g.add(at(box(0.3, 6, 6, inner), 1.5, 3, 0));
      for (const z of [-3, 3]) g.add(at(box(3, 6, 0.3, outer), 0, 3, z));
      g.add(at(box(3, 0.25, 6, woodMat), 0, 3, 0), at(box(3, 0.25, 6, woodMat), 0, 0.12, 0));
      for (const sz of [-1, 1]) { const r = box(4.4, 0.3, 4.6, roof); r.position.set(0, 7.1, sz * 1.6); r.rotation.x = sz * 0.75; g.add(r); }
      // tiny bed and table so the rooms look lived in
      g.add(at(box(1.6, 0.5, 1.2, std('#2f6fc0')), 0.3, 0.5, -1.6), at(box(1, 0.9, 1, woodMat), 0.4, 3.55, 1.4), at(box(1.4, 1.2, 1.8, std('#35994a')), 0.4, 0.75, 1.6));
      return g;
    },
    farm: () => {
      const g = new THREE.Group(), red = std('#d8392b', { roughness: 0.6 });
      g.add(at(box(3, 2.5, 3, red), 0, 1.25, 0));
      const roofM = cyl(1.9, 1.9, 3.2, std('#7a4a2a'), 3); roofM.rotation.set(0, 0, Math.PI / 2); roofM.rotation.order = 'ZYX'; g.add(at(roofM, 0, 3, 0));
      g.add(at(box(0.05, 1.4, 1.2, std('#f7f3ea')), -1.52, 0.7, 0));
      const white = std('#f7f3ea'), black = std('#3a2410');
      for (let i = 0; i < 6; i++) {
        const cow = new THREE.Group();
        cow.add(at(box(0.8, 0.5, 0.4, white), 0, 0.55, 0), at(box(0.3, 0.3, 0.3, white), 0.5, 0.75, 0), at(box(0.3, 0.2, 0.42, black), -0.1, 0.65, 0));
        for (const [x, z] of [[-0.3, -0.15], [0.3, -0.15], [-0.3, 0.15], [0.3, 0.15]]) cow.add(at(box(0.1, 0.3, 0.1, white), x, 0.15, z));
        cow.position.set(rand(2.2, 4.5), 0, rand(-5, 5)); cow.rotation.y = rand(0, 6); g.add(cow);
      }
      for (let i = 0; i < 12; i++) g.add(at(box(0.15, 0.7, 0.15, woodMat), 5.5, 0.35, -6 + i * 1.1));
      g.add(at(box(0.1, 0.12, 12.2, woodMat), 5.5, 0.55, 0));
      return g;
    },
    castle: () => {
      const g = new THREE.Group();
      for (const [x, z] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) {
        for (let k = 0; k < 5; k++) g.add(at(atlasBlock(pick(LETTERS), PAINT[(k + x + z + 8) % 4]), x, 0.5 + k, z));
        g.add(at(new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.6, 4), std('#2f6fc0', { roughness: 0.4 })), x, 5.8, z));
      }
      const wallM = std('#e8d2ad');
      g.add(at(box(0.8, 2.5, 3, wallM), 2, 1.25, 0), at(box(0.8, 2.5, 3, wallM), -2, 1.25, 0), at(box(3, 2.5, 0.8, wallM), 0, 1.25, 2), at(box(3, 2.5, 0.8, wallM), 0, 1.25, -2));
      g.add(at(box(0.05, 1.5, 1, std('#3a2410')), -2.42, 0.75, 0));
      return g;
    },
    city: () => {
      const g = new THREE.Group(), cols = ['#e8c46e', '#7a9fcf', '#d9796c', '#79b083', '#f7f3ea'];
      for (let i = 0; i < 36; i++) { const h = rand(1, 4), w = rand(0.8, 1.6); g.add(at(box(w, h, w, std(cols[i % 5], { roughness: 0.5 })), (i % 3) * 2.2 + rand(0, 0.6), h / 2, -12 + Math.floor(i / 3) * 2 + rand(-0.3, 0.3))); }
      return g;
    },
    marbles: () => {
      const g = new THREE.Group();
      g.add(at(box(0.4, 4.5, 0.4, woodMat), 0, 2.25, 0));
      const ramps = [];
      for (let i = 0; i < 3; i++) { const r = box(0.8, 0.15, 3, std(PAINT[i], { roughness: 0.4 })); r.position.set(-0.6, 3.8 - i * 1.3, 0); r.rotation.x = (i % 2 ? -1 : 1) * 0.35; g.add(r); ramps.push(r); }
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.25, 14, 10), std('#2f6fc0', { roughness: 0.1 })); g.add(ball);
      let k = 0;
      ticks.push((dt) => { k = (k + dt * 0.45) % 3; const i = Math.floor(k), f = k - i, dir = i % 2 ? -1 : 1; ball.position.set(-0.6, 3.8 - i * 1.3 + 0.3 - f * 1.0, dir * (1.4 - f * 2.8)); });
      return g;
    },
    picturebook: () => {
      const g = new THREE.Group();
      const page = (fn) => new THREE.MeshStandardMaterial({ map: canvasTex(256, 320, fn), roughness: 0.9 });
      const cover = std('#2f6fc0');
      const left = page((x, w, h) => { x.fillStyle = '#fff7e2'; x.fillRect(0, 0, w, h); x.fillStyle = '#35994a'; x.font = '120px ABeeZee'; x.textAlign = 'center'; x.fillText('Ss', w / 2, h * 0.42); x.strokeStyle = '#35994a'; x.lineWidth = 18; x.lineCap = 'round'; x.beginPath(); for (let i = 0; i <= 16; i++) x.lineTo(40 + i * 11, h * 0.72 + Math.sin(i / 2) * 26); x.stroke(); });
      const right = page((x, w, h) => { x.fillStyle = '#fff7e2'; x.fillRect(0, 0, w, h); x.fillStyle = '#d8392b'; x.beginPath(); x.arc(w / 2, h * 0.45, 70, 0, 7); x.fill(); x.fillStyle = '#35994a'; x.fillRect(w / 2 - 6, h * 0.45 - 100, 12, 34); x.fillStyle = '#3a2410'; x.font = '64px ABeeZee'; x.textAlign = 'center'; x.fillText('apple', w / 2, h * 0.85); });
      for (const [sz, m] of [[-1, left], [1, right]]) { const p = box(6, 0.3, 4, [cover, cover, m, cover, cover, cover]); p.position.set(0, 0.6 + 0.0, sz * 2.05); p.rotation.x = -sz * 0.15; p.rotation.y = 0; g.add(p); }
      g.rotation.z = 0; g.children.forEach((c) => (c.rotation.z = -0.5));
      return g;
    },
    desklamp: () => {
      const g = new THREE.Group(), m = std('#2f6fc0', { roughness: 0.3 });
      g.add(at(cyl(1.2, 1.3, 0.3, m), 0, 0.15, 0));
      const a1 = box(0.2, 4, 0.2, m); a1.position.set(0.5, 2, 0); a1.rotation.z = -0.25; g.add(a1);
      const a2 = box(0.2, 3, 0.2, m); a2.position.set(-0.3, 4.6, 0); a2.rotation.z = 1.0; g.add(a2);
      const sh = new THREE.Mesh(new THREE.ConeGeometry(1.5, 1.8, 20, 1, true), std('#2f6fc0', { side: THREE.DoubleSide })); sh.position.set(-1.8, 4.6, 0); sh.rotation.z = 0.6; g.add(sh);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 8), new THREE.MeshBasicMaterial({ color: '#fff1c0' })); bulb.position.set(-2.1, 4.0, 0); g.add(bulb);
      // a painted pool of light on the floor instead of a real light, which would recompile every material
      const pool = new THREE.Mesh(new THREE.CircleGeometry(3, 32), new THREE.MeshBasicMaterial({ map: canvasTex(128, 128, (x, w) => { const r = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); r.addColorStop(0, 'rgba(255,214,140,0.55)'); r.addColorStop(1, 'rgba(255,214,140,0)'); x.fillStyle = r; x.fillRect(0, 0, w, w); }), transparent: true, depthWrite: false }));
      pool.rotation.x = -Math.PI / 2; pool.position.set(-2.6, 0.03, 0); g.add(pool);
      return g;
    },
    bookstairs: () => {
      const g = new THREE.Group();
      for (let i = 0; i < 6; i++) g.add(at(box(3, 0.5, 2, std(['#2f6fc0', '#d8392b', '#35994a', '#f2b029', '#8e44ad', '#e86f51'][i])), 0, 0.25 + i * 0.5, -5 + i * 1.2));
      return g;
    },
    globe: () => {
      const g = new THREE.Group(), map = canvasTex(256, 128, (x, w, h) => { x.fillStyle = '#5fb0ea'; x.fillRect(0, 0, w, h); x.fillStyle = '#79b083'; for (let i = 0; i < 9; i++) { x.beginPath(); x.ellipse(rand(0, w), rand(20, h - 20), rand(12, 34), rand(10, 24), rand(0, 3), 0, 7); x.fill(); } });
      const ball = new THREE.Mesh(new THREE.SphereGeometry(1.5, 28, 18), new THREE.MeshStandardMaterial({ map, roughness: 0.4 }));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.08, 8, 32), std('#c99a5e')); ring.rotation.y = Math.PI / 2;
      const tilt = new THREE.Group(); tilt.rotation.z = 0.4; tilt.position.y = 3.4; tilt.add(ball, ring);
      g.add(tilt, at(cyl(0.12, 0.12, 2, std('#c99a5e')), 0, 1.2, 0), at(cyl(0.9, 1.1, 0.3, woodMat), 0, 0.15, 0));
      ticks.push((dt) => (ball.rotation.y += dt * 0.5));
      return g;
    },
    toychest: () => {
      const g = new THREE.Group(), m = std('#d8392b', { roughness: 0.4 });
      g.add(at(box(4, 3, 6, m), 0, 1.5, 0));
      const lid = new THREE.Group(); lid.add(at(box(4, 0.3, 6, std('#f2b029')), -2, 0, 0)); lid.position.set(2, 3, 0); lid.rotation.z = 1.2; g.add(lid);
      for (let i = 0; i < 3; i++) g.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.7, 18, 12), std(PAINT[i + 1], { roughness: 0.3 })), -2.6 - i * 0.4, 0.7, -1.5 + i * 1.4));
      return g;
    },
    tent: () => {
      const stripes = canvasTex(256, 64, (x, w, h) => { for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#f7f3ea' : '#d8392b'; x.fillRect((i * w) / 8, 0, w / 8, h); } });
      const g = new THREE.Group(), c = new THREE.Mesh(new THREE.ConeGeometry(3, 5, 4, 1, true), new THREE.MeshStandardMaterial({ map: stripes, side: THREE.DoubleSide, roughness: 0.9 }));
      c.position.y = 2.5; c.rotation.y = Math.PI / 4;
      g.add(c, at(new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.8, 6), std('#f2b029')), 0, 5.3, 0));
      return g;
    },
    horse: () => {
      const g = new THREE.Group(), rock = new THREE.Group(), m = std('#f7f3ea', { roughness: 0.5 }), mane = std('#d8392b');
      rock.add(at(box(0.8, 1.2, 3, m), 0, 2.2, 0), at(box(0.7, 1.4, 0.8, m), 0, 3.2, 1.5), at(box(0.72, 0.6, 1.1, m), 0, 3.6, 1.9), at(box(0.2, 1.4, 0.5, mane), 0, 3.4, 1.15));
      for (const [x, z] of [[-0.3, -1.1], [0.3, -1.1], [-0.3, 1.1], [0.3, 1.1]]) rock.add(at(box(0.25, 1.4, 0.25, m), x, 1, z));
      for (const x of [-0.35, 0.35]) { const r = new THREE.Mesh(new THREE.TorusGeometry(4, 0.12, 6, 24, 1.0), woodMat); r.rotation.set(0, Math.PI / 2, -Math.PI / 2 - 0.5); r.position.set(x, 4.3, 0); rock.add(r); }
      g.add(rock);
      ticks.push(() => (rock.rotation.x = Math.sin(tt * 1.8) * 0.12));
      return g;
    },
  };
  const scenes = {
    rug: [['table', 0.0, 0, 0, '#e86f51'], ['crayons', 0.1, 5, 0], ['dollhouse', 0.325, 6, 0, '#f6c9c0'], ['farm', 0.65, 5, 1]],
    blocks: [['castle', 0.235, 6, 0], ['table', 0.44, 0, 0, '#2f6fc0'], ['city', 0.65, 5, 1], ['marbles', 0.035, 5, 1]],
    books: [['picturebook', 0.23, 6, 0], ['desklamp', 0.44, 5, 1], ['bookstairs', 0.65, 4, 1], ['globe', 0.025, 6, 0]],
    toybox: [['toychest', 0.92, 7, 0], ['dollhouse', 0.09, 6, 0, '#c8bfe8'], ['tent', 0.34, 6, 1], ['horse', 0.655, 5, 1]],
  }[worldId];
  for (const [kind, u, off, inside, arg] of scenes) place(kind, L[kind](arg), u, off, inside);
  bake(still); live.add(still);

  stage.tick = (dt) => ticks.forEach((f) => f(dt));
}
