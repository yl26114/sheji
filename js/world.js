import * as THREE from 'three';

export const ARENA = 34; // half-size of playable floor

export function toonMat(color, opts = {}) {
  return new THREE.MeshToonMaterial({ color, ...opts });
}

const OUTLINE = new THREE.LineBasicMaterial({ color: 0x141a2a });

function outline(mesh, threshold = 30) {
  const e = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, threshold), OUTLINE);
  mesh.add(e);
  return mesh;
}

function checkerTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#ffe9c9';
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#ffd9a8';
  g.fillRect(0, 0, 128, 128);
  g.fillRect(128, 128, 128, 128);
  g.strokeStyle = 'rgba(180,120,60,.22)';
  g.lineWidth = 4;
  g.strokeRect(2, 2, 252, 252);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(17, 17);
  tex.magFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addBox(scene, colliders, { x, z, w, h, d, y = 0, color, edges = true, collide = true }) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geo, toonMat(color));
  mesh.position.set(x, y + h / 2, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);
  if (edges) outline(mesh);
  if (collide) colliders.push({ x, z, hx: w / 2, hz: d / 2, y0: y, y1: y + h });
  return mesh;
}

// ---------------------------------------------------------------- props
function addCrate(scene, colliders, x, z, w, h, d, color) {
  const m = addBox(scene, colliders, { x, z, w, h, d, color });
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.06, 0.3, d + 0.06),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 })
  );
  stripe.position.y = h / 2 - 0.45;
  m.add(stripe);
  return m;
}

function addGift(scene, colliders, x, z, s, color, ribbon) {
  const g = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), toonMat(color));
  box.castShadow = true; box.receiveShadow = true;
  outline(box);
  g.add(box);
  const r1 = new THREE.Mesh(new THREE.BoxGeometry(s * 1.04, s * 1.04, s * 0.16), toonMat(ribbon));
  g.add(r1);
  const r2 = new THREE.Mesh(new THREE.BoxGeometry(s * 0.16, s * 1.04, s * 1.04), toonMat(ribbon));
  g.add(r2);
  // bow
  for (const sx of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(s * 0.16, s * 0.05, 6, 10), toonMat(ribbon));
    loop.position.set(sx * s * 0.16, s * 0.58, 0);
    loop.rotation.y = Math.PI / 2;
    g.add(loop);
  }
  g.position.set(x, s / 2, z);
  g.rotation.y = Math.random() * 0.6 - 0.3;
  scene.add(g);
  colliders.push({ x, z, hx: s / 2, hz: s / 2, y0: 0, y1: s });
  return g;
}

function addTree(scene, colliders, x, z, scale = 1, leafColor = 0x5fbf8f) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.3 * scale, 0.42 * scale, 2.2 * scale, 8), toonMat(0xb07a4a));
  trunk.position.y = 1.1 * scale;
  trunk.castShadow = true;
  outline(trunk);
  g.add(trunk);
  const blobs = [[0, 3.0, 0, 1.5], [0.9, 2.6, 0.2, 1.0], [-0.8, 2.7, -0.2, 1.05], [0.1, 3.7, 0.1, 0.95]];
  for (const [bx, by, bz, br] of blobs) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(br * scale, 10, 8), toonMat(leafColor));
    leaf.position.set(bx * scale, by * scale, bz * scale);
    leaf.castShadow = true;
    outline(leaf, 40);
    g.add(leaf);
  }
  g.position.set(x, 0, z);
  scene.add(g);
  colliders.push({ x, z, hx: 0.6 * scale, hz: 0.6 * scale, y0: 0, y1: 2.4 * scale });
  return g;
}

function addLollipop(scene, colliders, x, z, color, h = 6) {
  const g = new THREE.Group();
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, h, 8), toonMat(0xffffff));
  stick.position.y = h / 2;
  stick.castShadow = true;
  outline(stick);
  g.add(stick);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.28, 20), toonMat(color));
  disc.position.y = h + 1.2;
  disc.rotation.x = Math.PI / 2;
  disc.castShadow = true;
  outline(disc, 40);
  g.add(disc);
  // swirl
  const swirl = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.14, 6, 20), toonMat(0xffffff));
  swirl.position.set(0, h + 1.2, 0.2);
  g.add(swirl);
  const swirl2 = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.12, 6, 16), toonMat(0xffffff));
  swirl2.position.set(0, h + 1.2, 0.22);
  g.add(swirl2);
  g.position.set(x, 0, z);
  scene.add(g);
  colliders.push({ x, z, hx: 0.35, hz: 0.35, y0: 0, y1: h });
  return g;
}

function addHouse(scene, colliders, x, z, w, h, d, wallColor, roofColor, rotY = 0) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), toonMat(wallColor));
  body.position.y = h / 2;
  body.castShadow = true; body.receiveShadow = true;
  outline(body);
  g.add(body);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.82, h * 0.62, 4), toonMat(roofColor));
  roof.position.y = h + h * 0.31;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  outline(roof, 20);
  g.add(roof);

  // door + windows on the front (+z)
  const door = new THREE.Mesh(new THREE.BoxGeometry(w * 0.22, h * 0.42, 0.12), toonMat(0x3d4a6b));
  door.position.set(0, h * 0.21, d / 2 + 0.06);
  g.add(door);
  for (const sx of [-1, 1]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(w * 0.2, h * 0.22, 0.12), new THREE.MeshBasicMaterial({ color: 0x9fe8ff }));
    win.position.set(sx * w * 0.3, h * 0.62, d / 2 + 0.06);
    g.add(win);
  }
  // chimney
  const chim = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.4, 0.7), toonMat(0xff8a5c));
  chim.position.set(w * 0.25, h + h * 0.5, -d * 0.15);
  g.add(chim);

  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  scene.add(g);
  // approximate collider (axis-aligned)
  const half = Math.max(w, d) / 2;
  colliders.push({ x, z, hx: half, hz: half, y0: 0, y1: h });
  return g;
}

function addFountain(scene, colliders, x, z) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 0.9, 16), toonMat(0x7ee8ff));
  base.position.y = 0.45;
  base.castShadow = true; base.receiveShadow = true;
  outline(base, 40);
  g.add(base);
  const water = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.8, 0.12, 16), new THREE.MeshBasicMaterial({ color: 0x4fc3ff }));
  water.position.y = 0.92;
  g.add(water);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.6, 2.6, 10), toonMat(0xffe066));
  stem.position.y = 2.1;
  stem.castShadow = true;
  outline(stem);
  g.add(stem);
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 0.8, 0.5, 12), toonMat(0xff6fa5));
  bowl.position.y = 3.5;
  bowl.castShadow = true;
  outline(bowl, 40);
  g.add(bowl);
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), new THREE.MeshBasicMaterial({ color: 0x9be7ff }));
  top.position.y = 4.1;
  g.add(top);
  g.position.set(x, 0, z);
  scene.add(g);
  colliders.push({ x, z, hx: 3.4, hz: 3.4, y0: 0, y1: 1.0 });
  return g;
}

function addClockTower(scene, colliders, x, z) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(5, 14, 5), toonMat(0xffe9c9));
  body.position.y = 7;
  body.castShadow = true; body.receiveShadow = true;
  outline(body);
  g.add(body);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(4.4, 5, 4), toonMat(0xff5d73));
  roof.position.y = 16.5;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  outline(roof, 20);
  g.add(roof);
  // clock face
  const face = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 0.2, 20), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  face.rotation.x = Math.PI / 2;
  face.position.set(0, 10.5, 2.6);
  g.add(face);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.16, 8, 24), toonMat(0xffd166));
  rim.position.set(0, 10.5, 2.7);
  g.add(rim);
  const hand1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.1, 0.1), toonMat(0x141a2a));
  hand1.position.set(0, 10.9, 2.75);
  g.add(hand1);
  const hand2 = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.14, 0.1), toonMat(0x141a2a));
  hand2.position.set(0.35, 10.5, 2.75);
  g.add(hand2);
  // door
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.6, 0.2), toonMat(0x3d4a6b));
  door.position.set(0, 1.3, 2.55);
  g.add(door);
  g.position.set(x, 0, z);
  scene.add(g);
  colliders.push({ x, z, hx: 2.6, hz: 2.6, y0: 0, y1: 14 });
  return g;
}

function addBunting(scene, x1, z1, x2, z2, y, count = 12) {
  const colors = [0xff6fa5, 0xffd166, 0x7ee8ff, 0x6dff8a, 0xb48cff];
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const px = x1 + (x2 - x1) * t;
    const pz = z1 + (z2 - z1) * t;
    const sag = Math.sin(t * Math.PI) * 1.6;
    const flag = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.7, 4), new THREE.MeshBasicMaterial({ color: colors[i % colors.length] }));
    flag.position.set(px, y - sag, pz);
    flag.rotation.x = Math.PI;
    scene.add(flag);
  }
}

// ---------------------------------------------------------------- world
export function createWorld(scene) {
  const colliders = [];

  // lights
  const hemi = new THREE.HemisphereLight(0xdff3ff, 0x8a7a6a, 1.25);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff3d6, 2.2);
  sun.position.set(26, 42, 18);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -44; sc.right = 44; sc.top = 44; sc.bottom = -44;
  sc.near = 1; sc.far = 130;
  sun.shadow.bias = -0.0006;
  scene.add(sun);
  scene.add(sun.target);

  // sky
  scene.background = new THREE.Color(0x9fe0ff);
  scene.fog = new THREE.Fog(0x9fe0ff, 80, 170);

  // sun disc
  const sunDisc = new THREE.Mesh(new THREE.CircleGeometry(8, 32), new THREE.MeshBasicMaterial({ color: 0xffe98a, fog: false }));
  sunDisc.position.set(54, 58, -90);
  sunDisc.lookAt(0, 0, 0);
  scene.add(sunDisc);

  // clouds
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
  const cloudSpots = [
    [-46, 36, -66, 1.5], [34, 44, -76, 2.0], [68, 32, -44, 1.2],
    [-78, 40, -34, 1.7], [12, 48, -96, 2.3], [-22, 32, -86, 1.1],
  ];
  for (const [x, y, z, s] of cloudSpots) {
    const c = new THREE.Group();
    const puffs = [[0, 0, 0, 4], [4, .6, 0, 3.2], [-4, .4, 0, 3], [1.6, 1.8, 0, 2.6], [-2, 1.5, 0, 2.2]];
    for (const [px, py, pz, r] of puffs) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), cloudMat);
      m.position.set(px, py, pz);
      c.add(m);
    }
    c.position.set(x, y, z);
    c.scale.setScalar(s);
    scene.add(c);
  }

  // hills
  const hillColors = [0x7ad6a0, 0x63c48e, 0x8fe0b0];
  const hills = [
    [-60, -82, 28, 24], [-16, -104, 36, 32], [32, -92, 30, 26],
    [76, -66, 26, 22], [-88, -48, 24, 20], [92, -22, 22, 18],
    [-70, 60, 26, 20], [70, 66, 28, 22], [0, 96, 34, 26],
  ];
  hills.forEach(([x, z, r, h], i) => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), toonMat(hillColors[i % 3]));
    m.position.set(x, h / 2 - 1, z);
    m.rotation.y = i * 0.7;
    scene.add(m);
  });

  // floor
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(ARENA * 2 + 6, ARENA * 2 + 6),
    toonMat(0xffffff, { map: checkerTexture() })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // plaza rings
  for (const [r, c, w] of [[7.5, 0xffd166, 0.6], [15, 0xff6fa5, 0.45], [23, 0x7ee8ff, 0.45]]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(r, r + w, 64), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    scene.add(ring);
  }

  // boundary walls (low garden hedge + fence look)
  const wallH = 6;
  const wallT = 1.6;
  const sides = [
    { x: 0, z: -(ARENA + wallT / 2), w: ARENA * 2 + wallT * 2, d: wallT },
    { x: 0, z: ARENA + wallT / 2, w: ARENA * 2 + wallT * 2, d: wallT },
    { x: -(ARENA + wallT / 2), z: 0, w: wallT, d: ARENA * 2 + wallT * 2 },
    { x: ARENA + wallT / 2, z: 0, w: wallT, d: ARENA * 2 + wallT * 2 },
  ];
  for (const s of sides) {
    addBox(scene, colliders, { ...s, h: wallH, color: 0x6fbf8f });
    const cap = new THREE.Mesh(new THREE.BoxGeometry(s.w + 0.4, 0.45, s.d + 0.4), new THREE.MeshBasicMaterial({ color: 0xffd166 }));
    cap.position.set(s.x, wallH + 0.22, s.z);
    scene.add(cap);
  }

  // ---- centerpiece: fountain + clock tower
  addFountain(scene, colliders, 0, 0);
  addClockTower(scene, colliders, 0, -27);

  // ---- toy houses around the plaza
  const houses = [
    [-24, -20, 9, 5, 8, 0xffe9c9, 0xff5d73, 0.15],
    [24, -20, 9, 5, 8, 0xd9f3ff, 0x4fc3ff, -0.15],
    [-26, 18, 8, 4.5, 8, 0xffe0ec, 0xff6fa5, 0.3],
    [26, 18, 8, 4.5, 8, 0xfff3c9, 0xffb020, -0.3],
    [-30, -2, 7, 4, 9, 0xe6ffe9, 0x6dff8a, 1.55],
    [30, -2, 7, 4, 9, 0xffe9c9, 0xb48cff, -1.55],
  ];
  for (const h of houses) addHouse(scene, colliders, ...h);

  // ---- crates / cover
  const crateColors = [0xff8a5c, 0xffd166, 0x9b7bff, 0x5ad1ff, 0xff6fa5];
  const crates = [
    [-11, -9, 4, 3, 4, 0], [11, -9, 4, 3, 4, 1],
    [-11, 9, 4, 3, 4, 2], [11, 9, 4, 3, 4, 3],
    [0, -17, 6, 2.4, 3, 4], [0, 17, 6, 2.4, 3, 0],
    [-20, 0, 3, 4.2, 6, 1], [20, 0, 3, 4.2, 6, 2],
    [-18, -18, 3.4, 2.2, 3.4, 3], [18, -18, 3.4, 2.2, 3.4, 4],
    [-18, 18, 3.4, 2.2, 3.4, 0], [18, 18, 3.4, 2.2, 3.4, 1],
    [-6, -24, 3, 1.4, 3, 2], [6, 24, 3, 1.4, 3, 3],
    [24, -11, 3, 3, 3, 4], [-24, 11, 3, 3, 3, 0],
    [8, 0, 2.2, 1.1, 2.2, 1], [-8, 0, 2.2, 1.1, 2.2, 1],
  ];
  crates.forEach(([x, z, w, h, d, ci]) => addCrate(scene, colliders, x, z, w, h, d, crateColors[ci]));

  // ---- gift boxes
  const gifts = [
    [-14, 14, 2.2, 0x6dff8a, 0xff6fa5], [14, -14, 2.2, 0xff6fa5, 0xffe066],
    [22, 6, 1.8, 0x7ee8ff, 0xff8a5c], [-22, -6, 1.8, 0xffd166, 0x9b7bff],
    [5, -12, 1.6, 0xb48cff, 0x6dff8a], [-5, 12, 1.6, 0xff8a5c, 0x7ee8ff],
  ];
  for (const g of gifts) addGift(scene, colliders, ...g);

  // ---- trees
  const trees = [
    [-28, -12, 1.1, 0x5fbf8f], [28, 12, 1.1, 0x5fbf8f],
    [-16, 26, 1.0, 0x7ad6a0], [16, -26, 1.0, 0x7ad6a0],
    [-31, 26, 1.2, 0x5fbf8f], [31, -26, 1.2, 0x5fbf8f],
    [12, 28, 0.95, 0xff9ecb], [-12, -28, 0.95, 0xff9ecb],
    [-26, -28, 1.0, 0x7ad6a0], [26, 28, 1.0, 0x7ad6a0],
  ];
  for (const t of trees) addTree(scene, colliders, ...t);

  // ---- lollipops
  const lollies = [
    [-19, -14, 0xff6fa5, 6], [19, 14, 0x7ee8ff, 6],
    [-7, 22, 0xffd166, 5.5], [7, -22, 0xb48cff, 5.5],
    [26, 4, 0x6dff8a, 6.5], [-26, -4, 0xff8a5c, 6.5],
  ];
  for (const l of lollies) addLollipop(scene, colliders, ...l);

  // ---- bunting between poles
  addBunting(scene, -26, -14, 26, -14, 7.5, 18);
  addBunting(scene, -26, 14, 26, 14, 7.5, 18);
  addBunting(scene, -14, -26, -14, 26, 7.5, 18);
  addBunting(scene, 14, -26, 14, 26, 7.5, 18);

  // ---- spawn ring
  const spawnPoints = [];
  const R = 29;
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    const p = new THREE.Vector3(Math.cos(a) * R, 0, Math.sin(a) * R);
    const blocked = colliders.some(c =>
      Math.abs(p.x - c.x) < c.hx + 1.6 && Math.abs(p.z - c.z) < c.hz + 1.6);
    if (!blocked) spawnPoints.push(p);
  }

  return { colliders, spawnPoints, sun };
}

// Convenience: does a circle at (x,z) with radius r overlap any collider?
export function circleBlocked(x, z, r, colliders) {
  for (const c of colliders) {
    if (Math.abs(x - c.x) < c.hx + r && Math.abs(z - c.z) < c.hz + r) return true;
  }
  return false;
}

// Resolve a circle (x,z,r) against all colliders, mutating pos. Returns true if collided.
export function resolveCollisions(pos, r, colliders, feetY, headY) {
  let hit = false;
  for (const c of colliders) {
    if (feetY >= c.y1 - 0.05) continue;
    if (headY <= c.y0) continue;
    const dx = pos.x - c.x;
    const dz = pos.z - c.z;
    const px = c.hx + r - Math.abs(dx);
    const pz = c.hz + r - Math.abs(dz);
    if (px > 0 && pz > 0) {
      hit = true;
      if (px < pz) pos.x += Math.sign(dx || 1) * px;
      else pos.z += Math.sign(dz || 1) * pz;
    }
  }
  return hit;
}

export function groundHeightAt(x, z, r, feetY, colliders) {
  let g = 0;
  for (const c of colliders) {
    if (c.y1 > feetY + 0.35) continue;
    if (Math.abs(x - c.x) < c.hx + r * 0.6 && Math.abs(z - c.z) < c.hz + r * 0.6) {
      if (c.y1 > g) g = c.y1;
    }
  }
  return g;
}
