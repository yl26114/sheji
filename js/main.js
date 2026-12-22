import * as THREE from 'three';
import { createWorld, resolveCollisions, groundHeightAt, ARENA } from './world.js';
import { createWeaponView, WEAPONS, weaponById } from './weapons.js';
import { Enemy, pickEnemyType } from './enemies.js';
import { initAudio, resumeAudio, sfx } from './audio.js';
import { buildNav } from './nav.js';
import {
  loadSave, writeSave, SHOP_ITEMS, shopLevel, buyShopItem,
  UPGRADES, rollUpgrades,
} from './meta.js';

// ---------------------------------------------------------------- setup
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(78, window.innerWidth / window.innerHeight, 0.05, 420);
camera.rotation.order = 'YXZ';
scene.add(camera);

const world = createWorld(scene);
buildNav(world.colliders);
const weaponView = createWeaponView(camera);

// ---------------------------------------------------------------- dom
const $ = id => document.getElementById(id);
const dom = {
  hud: $('hud'),
  score: $('score'), wave: $('wave'), enemiesLeft: $('enemiesLeft'), combo: $('combo'),
  hpFill: $('hpFill'), shieldFill: $('shieldFill'), hpText: $('hpText'), dashFill: $('dashFill'),
  coinHud: $('coinHud'), weaponName: $('weaponName'), weaponSlots: $('weaponSlots'),
  ammo: $('ammo'), ammoNow: $('ammoNow'), ammoMax: $('ammoMax'), reloadHint: $('reloadHint'),
  crosshair: $('crosshair'), hitmarker: $('hitmarker'), vignette: $('damageVignette'),
  numberLayer: $('numberLayer'), announce: $('announce'), waveBanner: $('waveBanner'),
  bossBar: $('bossBar'), bossFill: $('bossFill'),
  menu: $('menu'), pause: $('pause'), gameover: $('gameover'), upgrade: $('upgrade'),
  help: $('help'), shop: $('shop'),
  bestScore: $('bestScore'), bestSub: $('bestSub'),
  sensSlider: $('sensSlider'), sensValue: $('sensValue'),
  shopCoins: $('shopCoins'), shopGrid: $('shopGrid'),
  upgradeCards: $('upgradeCards'), upWave: $('upWave'),
  finalScore: $('finalScore'), finalWave: $('finalWave'), finalKills: $('finalKills'),
  finalCoins: $('finalCoins'), newRecord: $('newRecord'),
};

// ---------------------------------------------------------------- save
const save = loadSave();

// ---------------------------------------------------------------- state
const PLAYER = {
  radius: 0.45, eye: 1.72, speed: 7.2, sprint: 10.4, jump: 8.6, gravity: 22,
  maxHp: 100, dashSpeed: 17, dashTime: 0.16, dashCooldown: 1.6,
};

const state = {
  mode: 'menu', // menu | playing | paused | gameover | upgrade
  time: 0,
  score: 0, kills: 0, combo: 1, comboTimer: 0,
  wave: 0, toSpawn: 0, spawnTimer: 0, waveDelay: 0, waveActive: false,
  boss: null,
  reloading: false, reloadT: 0, fireCooldown: 0,
  hp: PLAYER.maxHp, shield: 0, shieldTimer: 0,
  dashCd: 0, dashT: 0, dashDir: new THREE.Vector3(), dashBoostT: 0,
  shake: 0, bob: 0,
  coinsEarned: 0,
  shotsFired: 0, shotsHit: 0,
  currentWeapon: 'pistol',
  weaponAmmo: {},      // id -> ammo in mag
  weaponMags: {},      // id -> mag size (computed per run)
  pendingUpgrades: [],
};

// run stats (reset per run, modified by upgrades + shop)
let run = null;

const player = {
  pos: new THREE.Vector3(0, 0, 16),
  vel: new THREE.Vector3(),
  yaw: 0, pitch: 0,
  onGround: true,
};

const keys = Object.create(null);
const enemies = [];
const pickups = [];
const coins = [];
const particles = [];
const tmpV = new THREE.Vector3();
const tmpV2 = new THREE.Vector3();
const tmpRay = new THREE.Vector3();
let shooting = false;

// ---------------------------------------------------------------- run init
function makeRunStats() {
  const s = {
    damageMul: 1, fireRateMul: 1, magMul: 1, reloadMul: 1, speedMul: 1,
    maxHp: PLAYER.maxHp, critAdd: 0, pierce: 0, explodeOnKill: 0, lifesteal: 0,
    dashCdMul: 1, dashBoost: false, coinMul: 1, maxShield: 0, extraShots: 0,
    freeze: 0, waveNuke: 0,
  };
  // permanent shop bonuses
  s.maxHp += shopLevel(save, 'hp') * 20;
  s.damageMul *= 1 + shopLevel(save, 'damage') * 0.08;
  s.reloadMul *= Math.pow(0.9, shopLevel(save, 'reload'));
  s.dashCdMul *= Math.pow(0.88, shopLevel(save, 'dash'));
  s.critAdd += shopLevel(save, 'crit') * 0.06;
  s.coinMul *= 1 + shopLevel(save, 'coin') * 0.15;
  s.maxShield += shopLevel(save, 'shield') * 15;
  return s;
}

function computeMags() {
  state.weaponMags = {};
  for (const w of WEAPONS) {
    state.weaponMags[w.id] = Math.max(1, Math.round(w.mag * run.magMul));
  }
}

function ownedWeapons() {
  return WEAPONS.filter(w => save.unlocked.includes(w.id));
}

// ---------------------------------------------------------------- input
window.addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.code === 'Space') e.preventDefault();

  if (state.mode === 'menu') {
    if (e.code === 'Enter') startGame();
    return;
  }
  if (state.mode === 'upgrade') {
    if (e.code === 'Digit1') pickUpgrade(0);
    if (e.code === 'Digit2') pickUpgrade(1);
    if (e.code === 'Digit3') pickUpgrade(2);
    return;
  }
  if (state.mode === 'playing') {
    if (e.code === 'KeyR') startReload();
    if (e.code === 'Escape') {
      setMode('paused');
      if (document.pointerLockElement === canvas) document.exitPointerLock();
    }
    if (e.code === 'Digit1') switchWeapon('pistol');
    if (e.code === 'Digit2') switchWeapon('shotgun');
    if (e.code === 'Digit3') switchWeapon('rifle');
    if (e.code === 'Digit4') switchWeapon('rocket');
  } else if (state.mode === 'paused' && e.code === 'Escape') {
    resumeGame();
  }
});
window.addEventListener('keyup', e => { keys[e.code] = false; });

document.addEventListener('mousemove', e => {
  if (state.mode !== 'playing') return;
  const base = document.pointerLockElement === canvas ? 0.0022 : 0.0032;
  const sens = base * (save.sensitivity || 1);
  player.yaw -= e.movementX * sens;
  player.pitch -= e.movementY * sens;
  player.pitch = Math.max(-1.45, Math.min(1.45, player.pitch));
  weaponView.swayX -= e.movementX * 0.0012;
  weaponView.swayY += e.movementY * 0.0012;
});

canvas.addEventListener('mousedown', e => {
  if (state.mode === 'playing' && e.button === 0) shooting = true;
});
window.addEventListener('mouseup', e => { if (e.button === 0) shooting = false; });

document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement !== canvas && state.mode === 'playing') {
    setMode('paused');
  }
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------------------------------------------------------------- UI helpers
function setMode(mode) {
  state.mode = mode;
  dom.menu.classList.toggle('hidden', mode !== 'menu');
  dom.pause.classList.toggle('hidden', mode !== 'paused');
  dom.gameover.classList.toggle('hidden', mode !== 'gameover');
  dom.upgrade.classList.toggle('hidden', mode !== 'upgrade');
  dom.help.classList.toggle('hidden', true);
  dom.shop.classList.toggle('hidden', true);
  dom.hud.classList.toggle('hidden', mode === 'menu' || mode === 'gameover');
  if (mode !== 'playing') shooting = false;
  if (mode === 'menu') refreshMenu();
}

function announce(text) {
  dom.announce.textContent = text;
  dom.announce.classList.remove('show');
  void dom.announce.offsetWidth;
  dom.announce.classList.add('show');
}
function banner(text) {
  dom.waveBanner.textContent = text;
  dom.waveBanner.classList.remove('show');
  void dom.waveBanner.offsetWidth;
  dom.waveBanner.classList.add('show');
}
function flashHitmarker(kill) {
  dom.hitmarker.classList.remove('show', 'kill');
  void dom.hitmarker.offsetWidth;
  dom.hitmarker.classList.add('show');
  if (kill) dom.hitmarker.classList.add('kill');
}
function floatNumber(worldPos, text, cls) {
  tmpV.copy(worldPos).project(camera);
  if (tmpV.z > 1) return;
  const x = (tmpV.x * 0.5 + 0.5) * window.innerWidth;
  const y = (-tmpV.y * 0.5 + 0.5) * window.innerHeight;
  const el = document.createElement('div');
  el.className = 'dmg ' + (cls || '');
  el.textContent = text;
  el.style.left = x + 'px';
  el.style.top = y + 'px';
  dom.numberLayer.appendChild(el);
  setTimeout(() => el.remove(), 680);
}

// ---------------------------------------------------------------- menu / shop UI
function refreshMenu() {
  dom.bestScore.textContent = save.bestScore || 0;
  dom.bestSub.textContent = `第 ${save.bestWave || 0} 波 · 命中率 ${Math.round((save.bestAccuracy || 0) * 100)}%`;
  dom.sensSlider.value = save.sensitivity || 1;
  dom.sensValue.textContent = Number(save.sensitivity || 1).toFixed(2);
}

function renderShop() {
  dom.shopCoins.textContent = save.coins;
  dom.shopGrid.innerHTML = '';
  for (const item of SHOP_ITEMS) {
    const lv = shopLevel(save, item.id);
    const maxed = lv >= item.max;
    const cost = item.cost(lv);
    const el = document.createElement('div');
    el.className = 'shop-item' + (maxed ? ' maxed' : '');
    el.innerHTML = `
      <div class="ico">${item.icon}</div>
      <div class="info">
        <div class="name">${item.name}<span class="lv">${item.max > 1 ? `Lv.${lv}/${item.max}` : (maxed ? '已解锁' : '')}</span></div>
        <div class="desc">${item.desc}</div>
      </div>
      <button class="buy" ${maxed ? 'disabled' : ''}>${maxed ? '已满级' : `<i class="coin-ico"></i> ${cost}`}</button>`;
    const btn = el.querySelector('.buy');
    if (!maxed) {
      btn.addEventListener('click', () => {
        const res = buyShopItem(save, item.id);
        if (res.ok) { sfx.pickup(); renderShop(); refreshMenu(); }
        else if (res.reason === 'poor') { btn.textContent = '金币不足'; setTimeout(renderShop, 700); }
      });
    }
    dom.shopGrid.appendChild(el);
  }
}

// ---------------------------------------------------------------- particles
const particleGeo = new THREE.SphereGeometry(0.09, 6, 5);
const particleMats = {
  hit: new THREE.MeshBasicMaterial({ color: 0xffe066 }),
  crit: new THREE.MeshBasicMaterial({ color: 0xff6fa5 }),
  death: new THREE.MeshBasicMaterial({ color: 0xff8a5c }),
  dust: new THREE.MeshBasicMaterial({ color: 0xffffff }),
  boom: new THREE.MeshBasicMaterial({ color: 0xff9f43 }),
};
function spawnParticles(pos, count, kind, power = 5) {
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(particleGeo, particleMats[kind] || particleMats.hit);
    m.position.copy(pos);
    m.scale.setScalar(0.6 + Math.random() * 0.9);
    scene.add(m);
    particles.push({
      mesh: m,
      vel: new THREE.Vector3(
        (Math.random() - 0.5) * power,
        Math.random() * power * 0.9 + 1.5,
        (Math.random() - 0.5) * power
      ),
      life: 0.45 + Math.random() * 0.3,
    });
  }
}
function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    p.vel.y -= 16 * dt;
    p.mesh.position.addScaledVector(p.vel, dt);
    p.mesh.scale.multiplyScalar(Math.max(0, 1 - dt * 2.2));
    if (p.life <= 0 || p.mesh.position.y < 0.02) {
      scene.remove(p.mesh);
      particles.splice(i, 1);
    }
  }
}

// ---------------------------------------------------------------- pickups & coins
const pickupGeo = new THREE.OctahedronGeometry(0.32, 0);
const pickupMat = new THREE.MeshBasicMaterial({ color: 0x6dff8a });
function dropPickup(pos) {
  const m = new THREE.Mesh(pickupGeo, pickupMat);
  m.position.set(pos.x, 1.0, pos.z);
  scene.add(m);
  pickups.push({ mesh: m, life: 14, t: Math.random() * 6 });
}
function updatePickups(dt) {
  for (let i = pickups.length - 1; i >= 0; i--) {
    const p = pickups[i];
    p.life -= dt; p.t += dt;
    p.mesh.rotation.y += dt * 2.4;
    p.mesh.position.y = 1.0 + Math.sin(p.t * 3) * 0.18;
    const d = Math.hypot(p.mesh.position.x - player.pos.x, p.mesh.position.z - player.pos.z);
    if (d < 1.3 && state.hp < run.maxHp) {
      state.hp = Math.min(run.maxHp, state.hp + 20);
      sfx.pickup();
      floatNumber(p.mesh.position, '+20', 'crit');
      scene.remove(p.mesh); pickups.splice(i, 1);
      continue;
    }
    if (p.life <= 0) { scene.remove(p.mesh); pickups.splice(i, 1); }
  }
}

const coinGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.08, 10);
const coinMat = new THREE.MeshBasicMaterial({ color: 0xffd166 });
function spawnCoins(pos, amount) {
  const n = Math.min(6, Math.max(1, Math.round(amount / 3)));
  const per = amount / n;
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(coinGeo, coinMat);
    m.position.set(pos.x + (Math.random() - 0.5) * 0.8, 1.0, pos.z + (Math.random() - 0.5) * 0.8);
    m.rotation.x = Math.PI / 2;
    scene.add(m);
    coins.push({ mesh: m, value: per, t: Math.random() * 6, delay: 0.25 + i * 0.05 });
  }
}
function updateCoins(dt) {
  for (let i = coins.length - 1; i >= 0; i--) {
    const c = coins[i];
    c.t += dt;
    c.delay -= dt;
    c.mesh.rotation.z += dt * 6;
    const dx = player.pos.x - c.mesh.position.x;
    const dz = player.pos.z - c.mesh.position.z;
    const d = Math.hypot(dx, dz);
    if (c.delay <= 0) {
      // home toward the player
      const sp = Math.min(26, 8 + (1 / Math.max(0.4, d)) * 12);
      c.mesh.position.x += (dx / (d || 1)) * sp * dt;
      c.mesh.position.z += (dz / (d || 1)) * sp * dt;
      c.mesh.position.y += (1.2 - c.mesh.position.y) * Math.min(1, dt * 6);
    } else {
      c.mesh.position.y = 1.0 + Math.sin(c.t * 4) * 0.15;
    }
    if (d < 1.1) {
      const v = Math.max(1, Math.round(c.value));
      state.coinsEarned += v;
      scene.remove(c.mesh);
      coins.splice(i, 1);
    }
  }
}

// ---------------------------------------------------------------- shooting
function currentWeapon() { return weaponById(state.currentWeapon); }
function currentAmmo() { return state.weaponAmmo[state.currentWeapon] ?? 0; }
function currentMag() { return state.weaponMags[state.currentWeapon] ?? 1; }

function switchWeapon(id) {
  if (!save.unlocked.includes(id)) return;
  if (id === state.currentWeapon) return;
  state.currentWeapon = id;
  state.reloading = false;
  state.reloadT = 0;
  state.fireCooldown = Math.max(state.fireCooldown, 0.18);
  weaponView.setWeapon(id);
  sfx.reload();
  updateWeaponSlots();
}

function startReload() {
  if (state.reloading) return;
  if (currentAmmo() >= currentMag()) return;
  state.reloading = true;
  state.reloadT = 0;
  sfx.reload();
}

function rayAABB(origin, dir, c) {
  let tmin = -Infinity, tmax = Infinity;
  for (const axis of ['x', 'y', 'z']) {
    const o = origin[axis], d = dir[axis];
    const min = axis === 'x' ? c.x - c.hx : axis === 'y' ? c.y0 : c.z - c.hz;
    const max = axis === 'x' ? c.x + c.hx : axis === 'y' ? c.y1 : c.z + c.hz;
    if (Math.abs(d) < 1e-8) {
      if (o < min || o > max) return Infinity;
    } else {
      let t1 = (min - o) / d, t2 = (max - o) / d;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
      if (tmin > tmax) return Infinity;
    }
  }
  return tmax >= 0 ? Math.max(0, tmin) : Infinity;
}

function raySphere(origin, dir, center, radius) {
  const oc = tmpRay.copy(origin).sub(center);
  const b = oc.dot(dir);
  const c = oc.dot(oc) - radius * radius;
  const disc = b * b - c;
  if (disc < 0) return Infinity;
  const t = -b - Math.sqrt(disc);
  return t > 0 ? t : Infinity;
}

function fire() {
  if (state.reloading || state.fireCooldown > 0) return;
  const w = currentWeapon();
  if (currentAmmo() <= 0) { sfx.dryFire(); startReload(); return; }

  state.weaponAmmo[state.currentWeapon] = currentAmmo() - 1;
  state.fireCooldown = w.fireRate * run.fireRateMul;
  state.shotsFired++;
  weaponView.kick();
  sfx.shoot();
  dom.crosshair.classList.add('firing');
  setTimeout(() => dom.crosshair.classList.remove('firing'), 70);
  state.shake = Math.min(1, state.shake + (w.id === 'rocket' ? 0.5 : 0.12));

  const origin = camera.position.clone();
  const baseDir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
  const shots = w.pellets + run.extraShots;

  for (let s = 0; s < shots; s++) {
    const dir = baseDir.clone();
    dir.x += (Math.random() - 0.5) * w.spread * 2;
    dir.y += (Math.random() - 0.5) * w.spread * 2;
    dir.z += (Math.random() - 0.5) * w.spread * 2;
    dir.normalize();

    // nearest wall
    let wallT = w.range;
    for (const c of world.colliders) {
      const t = rayAABB(origin, dir, c);
      if (t < wallT) wallT = t;
    }

    // collect enemy hits along the ray
    const hits = [];
    for (const e of enemies) {
      if (!e.alive) continue;
      const sc = e.cfg.scale;
      const headC = new THREE.Vector3(e.pos.x, 1.95 * sc, e.pos.z);
      const bodyC = new THREE.Vector3(e.pos.x, 1.05 * sc, e.pos.z);
      const tHead = raySphere(origin, dir, headC, 0.46 * sc);
      const tBody = raySphere(origin, dir, bodyC, 0.66 * sc);
      let t = Infinity, crit = false;
      if (tHead < t) { t = tHead; crit = true; }
      if (tBody < t) { t = tBody; crit = false; }
      if (t < wallT) hits.push({ e, t, crit });
    }
    hits.sort((a, b) => a.t - b.t);

    const maxHits = 1 + run.pierce;
    const hitList = hits.slice(0, maxHits);

    if (hitList.length) {
      state.shotsHit++;
      for (const h of hitList) {
        const dmg = Math.round(w.damage * run.damageMul * (h.crit ? (w.critMul + run.critAdd) : 1));
        const hitPos = origin.clone().addScaledVector(dir, h.t);
        const killed = h.e.takeDamage(dmg, dir, { knock: w.knock, freeze: run.freeze > 0 });
        spawnParticles(hitPos, h.crit ? 7 : 4, h.crit ? 'crit' : 'hit', 4.5);
        floatNumber(hitPos, (h.crit ? '暴击 ' : '') + dmg, h.crit ? 'crit' : '');
        if (h.crit) sfx.crit(); else sfx.hit();
        if (killed) onEnemyKilled(h.e);
      }
      flashHitmarker(hitList.some(h => !h.e.alive));
    } else if (wallT < w.range) {
      const hitPos = origin.clone().addScaledVector(dir, wallT);
      spawnParticles(hitPos, 3, 'dust', 3);
    }

    // rocket explosion on first impact
    if (w.explosive) {
      const t = hitList.length ? hitList[0].t : wallT;
      const pos = origin.clone().addScaledVector(dir, Math.min(t, w.range));
      explode(pos, w.blastRadius, w.blastDamage * run.damageMul);
    }
  }

  if (currentAmmo() <= 0) startReload();
}

function explode(pos, radius, damage) {
  spawnParticles(pos, 14, 'boom', 9);
  sfx.kill();
  state.shake = Math.min(1.6, state.shake + 0.7);
  for (const e of [...enemies]) {
    if (!e.alive) continue;
    const d = Math.hypot(e.pos.x - pos.x, e.pos.z - pos.z);
    if (d < radius + e.radius) {
      const falloff = 1 - Math.min(1, d / (radius + e.radius)) * 0.5;
      const dmg = Math.round(damage * falloff);
      const killed = e.takeDamage(dmg, null, { knock: 6 });
      floatNumber(new THREE.Vector3(e.pos.x, 2.2 * e.cfg.scale, e.pos.z), '' + dmg, 'crit');
      if (killed) onEnemyKilled(e);
    }
  }
}

function onEnemyKilled(e) {
  const base = e.cfg.score;
  state.combo = Math.min(10, state.combo + 1);
  state.comboTimer = 3.2;
  const pts = base * state.combo;
  state.score += pts;
  state.kills++;
  sfx.kill();
  spawnParticles(new THREE.Vector3(e.pos.x, 1.1 * e.cfg.scale, e.pos.z), 12, 'death', 7);
  floatNumber(new THREE.Vector3(e.pos.x, 2.4 * e.cfg.scale, e.pos.z), '+' + pts, 'kill');

  // coins
  const coinVal = Math.max(1, Math.round(e.cfg.coins * run.coinMul));
  spawnCoins(e.pos, coinVal);

  // lifesteal
  if (run.lifesteal > 0) {
    state.hp = Math.min(run.maxHp, state.hp + run.lifesteal);
  }
  // heal pickup
  if (Math.random() < 0.18) dropPickup(e.pos);
  // explode on kill
  if (run.explodeOnKill > 0) {
    const p = new THREE.Vector3(e.pos.x, 1.0, e.pos.z);
    explode(p, 3.2, 35 * run.explodeOnKill * run.damageMul);
  }
  if (e === state.boss) {
    state.boss = null;
    dom.bossBar.classList.add('hidden');
    announce('首领击破！');
  }

  e.dispose();
  const idx = enemies.indexOf(e);
  if (idx >= 0) enemies.splice(idx, 1);
}

// ---------------------------------------------------------------- waves
function startWave(n) {
  state.wave = n;
  state.waveActive = true;
  const isBoss = n % 5 === 0;
  state.toSpawn = isBoss ? 3 + Math.floor(n / 5) * 2 : 4 + n * 2;
  state.spawnTimer = 0.4;
  state.waveDelay = 0;
  banner(isBoss ? `第 ${n} 波 · 首领来袭` : `第 ${n} 波`);
  sfx.wave();

  // wave-start nuke upgrade
  if (run.waveNuke > 0) {
    for (const e of [...enemies]) {
      if (!e.alive) continue;
      const killed = e.takeDamage(run.waveNuke, null, {});
      if (killed) onEnemyKilled(e);
    }
  }
}

function spawnOne() {
  const pts = world.spawnPoints;
  let p = null, bestD = -1;
  for (let i = 0; i < 5; i++) {
    const c = pts[Math.floor(Math.random() * pts.length)];
    const d = c.distanceTo(player.pos);
    if (d > bestD && d > 12) { bestD = d; p = c; }
  }
  if (!p) p = pts[Math.floor(Math.random() * pts.length)];

  const isBossWave = state.wave % 5 === 0;
  let type;
  if (isBossWave && state.toSpawn === 1) type = 'boss';
  else type = pickEnemyType(state.wave);

  const e = new Enemy(scene, type, p, state.wave);
  enemies.push(e);
  spawnParticles(new THREE.Vector3(p.x, 0.6, p.z), 6, 'dust', 4);
  if (type === 'boss') {
    state.boss = e;
    dom.bossBar.classList.remove('hidden');
    announce('👑 果冻大王出现！');
  }
}

function updateWaves(dt) {
  if (!state.waveActive) {
    state.waveDelay -= dt;
    if (state.waveDelay <= 0) startWave(state.wave + 1);
    return;
  }
  if (state.toSpawn > 0) {
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnOne();
      state.toSpawn--;
      state.spawnTimer = Math.max(0.35, 1.15 - state.wave * 0.07);
    }
  } else if (enemies.length === 0) {
    state.waveActive = false;
    const bonus = 250 * state.wave;
    state.score += bonus;
    announce('波次清除  +' + bonus);
    state.hp = Math.min(run.maxHp, state.hp + 15);
    openUpgrade();
  }
}

// ---------------------------------------------------------------- upgrades
function openUpgrade() {
  state.pendingUpgrades = rollUpgrades(run.upgrades, 3);
  if (!state.pendingUpgrades.length) {
    state.waveDelay = 2.2;
    return;
  }
  dom.upWave.textContent = state.wave;
  dom.upgradeCards.innerHTML = '';
  state.pendingUpgrades.forEach((u, i) => {
    const lv = run.upgrades[u.id] || 0;
    const card = document.createElement('div');
    card.className = 'up-card';
    card.style.setProperty('--c', u.color);
    card.innerHTML = `
      <span class="key">${i + 1}</span>
      <span class="rarity">${u.rarity}</span>
      <div class="ico">${u.icon}</div>
      <div class="name">${u.name}</div>
      <div class="desc">${u.desc}</div>
      <div class="lv">${lv > 0 ? `已强化 ×${lv} → ×${lv + 1}` : '新强化'}</div>`;
    card.addEventListener('click', () => pickUpgrade(i));
    dom.upgradeCards.appendChild(card);
  });
  if (document.pointerLockElement === canvas) document.exitPointerLock();
  setMode('upgrade');
}

function pickUpgrade(i) {
  if (state.mode !== 'upgrade') return;
  const u = state.pendingUpgrades[i];
  if (!u) return;
  run.upgrades[u.id] = (run.upgrades[u.id] || 0) + 1;
  const before = { maxHp: run.maxHp, shield: run.maxShield };
  u.apply(run);
  if (run.healOnPick) { state.hp = Math.min(run.maxHp, state.hp + run.healOnPick); run.healOnPick = 0; }
  if (run.maxHp > before.maxHp) state.hp = Math.min(run.maxHp, state.hp + (run.maxHp - before.maxHp));
  if (run.shield !== undefined) state.shield = Math.min(run.maxShield, state.shield + (run.maxShield - before.shield));
  if (run.refillOnPick) { run.refillOnPick = false; computeMags(); for (const w of WEAPONS) state.weaponAmmo[w.id] = state.weaponMags[w.id]; }
  sfx.pickup();
  announce(`${u.icon} ${u.name}`);
  state.pendingUpgrades = [];
  state.waveDelay = 2.0;
  lockPointer();
  setMode('playing');
}

// ---------------------------------------------------------------- player
function damagePlayer(amount) {
  if (state.mode !== 'playing') return;
  state.shieldTimer = 0;
  if (state.shield > 0) {
    const absorbed = Math.min(state.shield, amount);
    state.shield -= absorbed;
    amount -= absorbed;
  }
  if (amount > 0) state.hp -= amount;
  state.shake = Math.min(1.4, state.shake + 0.55);
  state.combo = 1; state.comboTimer = 0;
  sfx.hurt();
  dom.vignette.classList.add('hit');
  setTimeout(() => dom.vignette.classList.remove('hit'), 90);
  if (state.hp <= 0) {
    state.hp = 0;
    gameOver();
  }
}

function gameOver() {
  sfx.gameover();
  const acc = state.shotsFired > 0 ? state.shotsHit / state.shotsFired : 0;
  save.coins += state.coinsEarned;
  let record = false;
  if (state.score > (save.bestScore || 0)) { save.bestScore = state.score; record = true; }
  if (state.wave > (save.bestWave || 0)) save.bestWave = state.wave;
  if (acc > (save.bestAccuracy || 0)) save.bestAccuracy = acc;
  writeSave(save);

  dom.finalScore.textContent = state.score;
  dom.finalWave.textContent = state.wave;
  dom.finalKills.textContent = state.kills;
  dom.finalCoins.innerHTML = '<i class="coin-ico"></i> ' + state.coinsEarned;
  dom.newRecord.textContent = record ? '🏆 新纪录！' : '';
  setMode('gameover');
  if (document.pointerLockElement === canvas) document.exitPointerLock();
}

function updatePlayer(dt) {
  camera.rotation.y = player.yaw;
  camera.rotation.x = player.pitch;

  let ix = 0, iz = 0;
  if (keys['KeyW'] || keys['ArrowUp']) iz -= 1;
  if (keys['KeyS'] || keys['ArrowDown']) iz += 1;
  if (keys['KeyA'] || keys['ArrowLeft']) ix -= 1;
  if (keys['KeyD'] || keys['ArrowRight']) ix += 1;
  const len = Math.hypot(ix, iz);
  if (len > 0) { ix /= len; iz /= len; }

  const sin = Math.sin(player.yaw), cos = Math.cos(player.yaw);
  const wx = ix * cos + iz * sin;
  const wz = -ix * sin + iz * cos;

  const sprinting = (keys['ShiftLeft'] || keys['ShiftRight']) && len > 0;
  let speed = (sprinting ? PLAYER.sprint : PLAYER.speed) * run.speedMul;
  if (state.dashBoostT > 0) { state.dashBoostT -= dt; speed *= 1.25; }

  state.dashCd = Math.max(0, state.dashCd - dt);
  if (state.dashT > 0) {
    state.dashT -= dt;
    player.vel.x = state.dashDir.x * PLAYER.dashSpeed;
    player.vel.z = state.dashDir.z * PLAYER.dashSpeed;
  } else {
    const tx = wx * speed, tz = wz * speed;
    const accel = player.onGround ? 14 : 5;
    player.vel.x += (tx - player.vel.x) * Math.min(1, dt * accel);
    player.vel.z += (tz - player.vel.z) * Math.min(1, dt * accel);
    if (keys['ShiftLeft'] && len > 0 && state.dashCd <= 0 && player.onGround) {
      if (!state.shiftHeld) {
        state.dashT = PLAYER.dashTime;
        state.dashCd = PLAYER.dashCooldown * run.dashCdMul;
        state.dashDir.set(wx, 0, wz).normalize();
        if (run.dashBoost) state.dashBoostT = 1.0;
        sfx.dash();
      }
    }
  }
  state.shiftHeld = !!(keys['ShiftLeft'] || keys['ShiftRight']);

  if (keys['Space'] && player.onGround) {
    player.vel.y = PLAYER.jump;
    player.onGround = false;
    sfx.jump();
  }

  player.vel.y -= PLAYER.gravity * dt;
  player.pos.x += player.vel.x * dt;
  player.pos.z += player.vel.z * dt;
  player.pos.y += player.vel.y * dt;

  const lim = ARENA - 0.7;
  player.pos.x = Math.max(-lim, Math.min(lim, player.pos.x));
  player.pos.z = Math.max(-lim, Math.min(lim, player.pos.z));

  resolveCollisions(player.pos, PLAYER.radius, world.colliders, player.pos.y, player.pos.y + 1.8);

  const g = groundHeightAt(player.pos.x, player.pos.z, PLAYER.radius, player.pos.y, world.colliders);
  if (player.pos.y <= g) {
    if (!player.onGround && player.vel.y < -6) sfx.jump();
    player.pos.y = g;
    player.vel.y = 0;
    player.onGround = true;
  } else if (player.pos.y > g + 0.05) {
    player.onGround = false;
  }

  const moving = Math.hypot(player.vel.x, player.vel.z) > 1.2 && player.onGround;
  if (moving) state.bob += dt * (sprinting ? 13 : 10);
  const bobY = moving ? Math.abs(Math.sin(state.bob)) * 0.07 : 0;

  camera.position.set(player.pos.x, player.pos.y + PLAYER.eye + bobY, player.pos.z);

  if (state.shake > 0) {
    state.shake = Math.max(0, state.shake - dt * 3.2);
    const s = state.shake * 0.05;
    camera.position.x += (Math.random() - 0.5) * s;
    camera.position.y += (Math.random() - 0.5) * s;
    camera.rotation.z = (Math.random() - 0.5) * s * 0.6;
  } else {
    camera.rotation.z = 0;
  }

  weaponView.update(dt, moving, state.reloading, state.reloadT / (currentWeapon().reloadTime * run.reloadMul));
  weaponView.swayX *= Math.max(0, 1 - dt * 8);
  weaponView.swayY *= Math.max(0, 1 - dt * 8);

  // shield regen after 4s out of combat
  if (run.maxShield > 0) {
    state.shieldTimer += dt;
    if (state.shieldTimer > 4 && state.shield < run.maxShield) {
      state.shield = Math.min(run.maxShield, state.shield + 12 * dt);
    }
  }

  // fire / reload
  state.fireCooldown = Math.max(0, state.fireCooldown - dt);
  if (state.reloading) {
    state.reloadT += dt;
    if (state.reloadT >= currentWeapon().reloadTime * run.reloadMul) {
      state.reloading = false;
      state.weaponAmmo[state.currentWeapon] = currentMag();
    }
  }
  if (shooting) fire();
}

// ---------------------------------------------------------------- enemies update
function updateEnemies(dt) {
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    e.update(dt, player.pos, world.colliders, state.time);

    for (let j = i - 1; j >= 0; j--) {
      const o = enemies[j];
      const dx = e.pos.x - o.pos.x, dz = e.pos.z - o.pos.z;
      const d = Math.hypot(dx, dz);
      const minD = e.radius + o.radius;
      if (d > 0.001 && d < minD) {
        const push = (minD - d) * 0.5;
        const nx = dx / d, nz = dz / d;
        e.pos.x += nx * push; e.pos.z += nz * push;
        o.pos.x -= nx * push; o.pos.z -= nz * push;
      }
    }

    const dx = player.pos.x - e.pos.x, dz = player.pos.z - e.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < e.cfg.attackRange + 1.8 && e.attackTimer <= 0) {
      e.attackTimer = e.cfg.attackCd;
      damagePlayer(e.dmg);
    }
  }
}

// ---------------------------------------------------------------- HUD
let hudAcc = 0;
function updateWeaponSlots() {
  dom.weaponSlots.innerHTML = '';
  for (const w of WEAPONS) {
    const owned = save.unlocked.includes(w.id);
    const el = document.createElement('div');
    el.className = 'wslot' + (w.id === state.currentWeapon ? ' active' : '') + (owned ? '' : ' locked');
    el.innerHTML = `<span class="num">${w.key}</span><span>${owned ? w.name : '🔒 未解锁'}</span>`;
    dom.weaponSlots.appendChild(el);
  }
}

function updateHUD(dt) {
  hudAcc += dt;
  if (hudAcc < 0.05) return;
  hudAcc = 0;

  dom.score.textContent = state.score;
  dom.wave.textContent = Math.max(1, state.wave);
  dom.enemiesLeft.textContent = '剩余 ' + (enemies.length + state.toSpawn);
  dom.combo.textContent = '×' + state.combo;

  const hpRatio = Math.max(0, state.hp / run.maxHp);
  dom.hpFill.style.width = (hpRatio * 100) + '%';
  dom.hpFill.className = hpRatio > 0.5 ? '' : hpRatio > 0.25 ? 'mid' : 'low';
  dom.hpText.textContent = Math.ceil(state.hp);
  const shRatio = run.maxShield > 0 ? Math.max(0, state.shield / run.maxShield) : 0;
  dom.shieldFill.style.width = (shRatio * 100) + '%';

  const dashRatio = 1 - state.dashCd / (PLAYER.dashCooldown * run.dashCdMul);
  dom.dashFill.style.width = Math.max(0, Math.min(1, dashRatio) * 100) + '%';
  dom.coinHud.innerHTML = '<i class="coin-ico"></i> ' + state.coinsEarned;

  const w = currentWeapon();
  dom.weaponName.textContent = w.name;
  dom.ammoNow.textContent = currentAmmo();
  dom.ammoMax.textContent = '/ ' + currentMag();
  dom.ammo.classList.toggle('empty', currentAmmo() === 0);
  dom.reloadHint.classList.toggle('show', state.reloading || currentAmmo() === 0);
  dom.reloadHint.textContent = state.reloading ? '换弹中…' : 'R 换弹';

  if (state.boss) {
    dom.bossFill.style.width = Math.max(0, state.boss.hp / state.boss.maxHp * 100) + '%';
  }
}

// ---------------------------------------------------------------- loop
function tickGame(dt) {
  state.time += dt;
  updatePlayer(dt);
  updateEnemies(dt);
  updateWaves(dt);
  updatePickups(dt);
  updateCoins(dt);
  updateParticles(dt);
  if (state.comboTimer > 0) {
    state.comboTimer -= dt;
    if (state.comboTimer <= 0) state.combo = 1;
  }
  updateHUD(dt);
  weaponView.root.visible = true;
}

let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  if (state.mode === 'playing') {
    tickGame(dt);
  } else if (state.mode === 'menu' || state.mode === 'help' || state.mode === 'shop') {
    state.time += dt;
    const a = state.time * 0.1;
    camera.position.set(Math.sin(a) * 30, 13, Math.cos(a) * 30);
    camera.lookAt(0, 3, 0);
    weaponView.root.visible = false;
    updateParticles(dt);
  }

  renderer.render(scene, camera);
}

// ---------------------------------------------------------------- start / reset
function resetGame() {
  for (const e of enemies) e.dispose();
  enemies.length = 0;
  for (const p of pickups) scene.remove(p.mesh);
  pickups.length = 0;
  for (const c of coins) scene.remove(c.mesh);
  coins.length = 0;
  for (const p of particles) scene.remove(p.mesh);
  particles.length = 0;
  dom.numberLayer.innerHTML = '';
  dom.bossBar.classList.add('hidden');

  run = makeRunStats();
  run.upgrades = {};
  run.shield = 0;

  state.score = 0; state.kills = 0; state.combo = 1; state.comboTimer = 0;
  state.wave = 0; state.toSpawn = 0; state.spawnTimer = 0; state.waveDelay = 0.8; state.waveActive = false;
  state.boss = null;
  state.reloading = false; state.reloadT = 0; state.fireCooldown = 0;
  state.hp = run.maxHp;
  state.shield = run.maxShield;
  state.shieldTimer = 99;
  state.dashCd = 0; state.dashT = 0; state.dashBoostT = 0; state.shake = 0; state.bob = 0;
  state.time = 0;
  state.coinsEarned = 0;
  state.shotsFired = 0; state.shotsHit = 0;
  state.pendingUpgrades = [];

  computeMags();
  for (const w of WEAPONS) state.weaponAmmo[w.id] = state.weaponMags[w.id];
  state.currentWeapon = 'pistol';
  weaponView.setWeapon('pistol');
  updateWeaponSlots();

  player.pos.set(0, 0, 16);
  player.vel.set(0, 0, 0);
  player.yaw = 0; player.pitch = 0;
  player.onGround = true;
  camera.rotation.z = 0;
  updateHUD(1);
}

function lockPointer() {
  if (document.pointerLockElement === canvas) return;
  try {
    const p = canvas.requestPointerLock();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch (err) { /* pointer lock unavailable: game still playable */ }
}

function startGame() {
  initAudio();
  resumeAudio();
  resetGame();
  lockPointer();
  setMode('playing');
  announce('准备战斗');
}

function resumeGame() {
  resumeAudio();
  lockPointer();
  setMode('playing');
}

// ---------------------------------------------------------------- events
$('startBtn').addEventListener('click', startGame);
$('restartBtn').addEventListener('click', startGame);
$('resumeBtn').addEventListener('click', resumeGame);
$('quitBtn').addEventListener('click', startGame);
$('toShopBtn').addEventListener('click', () => {
  setMode('menu');
  dom.shop.classList.remove('hidden');
  renderShop();
});

$('helpBtn').addEventListener('click', () => { dom.help.classList.remove('hidden'); });
$('helpClose').addEventListener('click', () => { dom.help.classList.add('hidden'); });
$('shopBtn').addEventListener('click', () => { renderShop(); dom.shop.classList.remove('hidden'); });
$('shopClose').addEventListener('click', () => { dom.shop.classList.add('hidden'); refreshMenu(); });

dom.sensSlider.addEventListener('input', () => {
  save.sensitivity = Number(dom.sensSlider.value);
  dom.sensValue.textContent = save.sensitivity.toFixed(2);
  writeSave(save);
});

dom.pause.addEventListener('click', e => { if (e.target === dom.pause) resumeGame(); });
canvas.addEventListener('click', () => { if (state.mode === 'paused') resumeGame(); });

// ---------------------------------------------------------------- boot
resetGame();
setMode('menu');
requestAnimationFrame(loop);

// debug hook (used for automated testing; harmless in play)
window.__toon = {
  state, player, enemies, camera, world, fire, startGame, damagePlayer,
  get run() { return run; },
  get save() { return save; },
  pickUpgrade, switchWeapon, explode, spawnOne,
  // advance the simulation without waiting on rAF (used by automated tests)
  step(dt = 1 / 60, n = 1) {
    for (let i = 0; i < n; i++) if (state.mode === 'playing') tickGame(dt);
    return state.mode;
  },
  render() { renderer.render(scene, camera); },
};
