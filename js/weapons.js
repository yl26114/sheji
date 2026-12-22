// Weapon definitions + procedural cartoon gun models.
import * as THREE from 'three';
import { toonMat } from './world.js';

const OUTLINE = new THREE.LineBasicMaterial({ color: 0x141a2a });

function part(geo, color, pos, rot) {
  const m = new THREE.Mesh(geo, toonMat(color));
  m.position.set(...pos);
  if (rot) m.rotation.set(...rot);
  const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), OUTLINE);
  m.add(e);
  return m;
}

export const WEAPONS = [
  {
    id: 'pistol', name: '泡泡手枪', icon: '🔫', key: '1',
    mag: 12, damage: 26, fireRate: 0.115, auto: true, reloadTime: 1.05,
    spread: 0.006, pellets: 1, critMul: 1.8, range: 120, knock: 3.2,
    desc: '均衡可靠，爆头利器',
  },
  {
    id: 'shotgun', name: '散弹泡泡枪', icon: '💥', key: '2',
    mag: 6, damage: 13, fireRate: 0.62, auto: true, reloadTime: 1.35,
    spread: 0.075, pellets: 8, critMul: 1.5, range: 40, knock: 5.5,
    desc: '近距离一枪一片',
  },
  {
    id: 'rifle', name: '连发水枪', icon: '🌊', key: '3',
    mag: 36, damage: 14, fireRate: 0.07, auto: true, reloadTime: 1.4,
    spread: 0.018, pellets: 1, critMul: 1.6, range: 120, knock: 1.6,
    desc: '高射速持续输出',
  },
  {
    id: 'rocket', name: '火箭筒', icon: '🚀', key: '4',
    mag: 4, damage: 90, fireRate: 0.95, auto: true, reloadTime: 1.9,
    spread: 0.01, pellets: 1, critMul: 1.2, range: 120, knock: 9,
    explosive: true, blastRadius: 5.5, blastDamage: 70,
    desc: '范围爆炸，清场利器',
  },
];

export function weaponById(id) {
  return WEAPONS.find(w => w.id === id) || WEAPONS[0];
}

// Build a distinct cartoon model per weapon, parented to the camera.
export function createWeaponView(camera) {
  const root = new THREE.Group();
  root.position.set(0.3, -0.26, -0.78);
  camera.add(root);

  const models = {};
  for (const w of WEAPONS) models[w.id] = buildModel(w.id);
  for (const id in models) { models[id].visible = false; root.add(models[id]); }

  const flashMat = new THREE.MeshBasicMaterial({ color: 0xfff3a0, transparent: true, opacity: 0, depthTest: false });
  const flash = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), flashMat);
  flash.renderOrder = 10;
  root.add(flash);

  const state = {
    root, flash, flashMat, models,
    recoil: 0, swayX: 0, swayY: 0, bob: 0,
    basePos: new THREE.Vector3(0.3, -0.26, -0.78),
    current: 'pistol',
  };

  state.setWeapon = id => {
    for (const k in models) models[k].visible = k === id;
    state.current = id;
    const m = models[id];
    flash.position.set(m.userData.muzzle[0], m.userData.muzzle[1], m.userData.muzzle[2]);
  };

  state.kick = () => { state.recoil = 1; state.flashMat.opacity = 1; };

  state.update = (dt, moving, reloading, reloadT) => {
    state.recoil = Math.max(0, state.recoil - dt * 9);
    state.flashMat.opacity = Math.max(0, state.flashMat.opacity - dt * 14);
    state.flash.scale.setScalar(0.6 + state.flashMat.opacity * 0.9);

    if (moving) state.bob += dt * 9;
    const bobY = moving ? Math.sin(state.bob) * 0.012 : 0;
    const bobX = moving ? Math.cos(state.bob * 0.5) * 0.008 : 0;

    let reloadDip = 0, reloadRot = 0;
    if (reloading) {
      const p = Math.sin(Math.min(1, reloadT) * Math.PI);
      reloadDip = -0.22 * p;
      reloadRot = 0.7 * p;
    }

    root.position.set(
      state.basePos.x + bobX + state.swayX * 0.04,
      state.basePos.y + bobY + state.swayY * 0.03 + reloadDip,
      state.basePos.z + state.recoil * 0.12
    );
    root.rotation.set(
      state.recoil * 0.22 + reloadRot + state.swayY * 0.05,
      state.swayX * 0.08,
      0
    );
  };

  state.setWeapon('pistol');
  return state;
}

function buildModel(id) {
  const g = new THREE.Group();
  g.scale.setScalar(0.62);
  let muzzle = [0, 0.02, -0.86];

  if (id === 'pistol') {
    g.add(part(new THREE.BoxGeometry(0.2, 0.2, 0.62), 0xffd166, [0, 0, 0]));
    g.add(part(new THREE.CylinderGeometry(0.075, 0.09, 0.5, 10), 0x4f6bd8, [0, 0.02, -0.5], [Math.PI / 2, 0, 0]));
    g.add(part(new THREE.CylinderGeometry(0.11, 0.11, 0.1, 10), 0xff6fa5, [0, 0.02, -0.76], [Math.PI / 2, 0, 0]));
    g.add(part(new THREE.BoxGeometry(0.13, 0.28, 0.16), 0x3d4a6b, [0, -0.2, 0.16], [0.22, 0, 0]));
    g.add(part(new THREE.BoxGeometry(0.06, 0.08, 0.12), 0x141a2a, [0, 0.15, 0.1]));
    g.add(part(new THREE.CapsuleGeometry(0.055, 0.16, 4, 8), 0x6dff8a, [0, 0.12, 0.24]));
  } else if (id === 'shotgun') {
    g.add(part(new THREE.BoxGeometry(0.26, 0.22, 0.7), 0xff8a5c, [0, 0, 0]));
    g.add(part(new THREE.CylinderGeometry(0.1, 0.12, 0.62, 10), 0x9b7bff, [0, 0.04, -0.6], [Math.PI / 2, 0, 0]));
    g.add(part(new THREE.CylinderGeometry(0.14, 0.14, 0.12, 10), 0xffe066, [0, 0.04, -0.9], [Math.PI / 2, 0, 0]));
    g.add(part(new THREE.BoxGeometry(0.16, 0.3, 0.2), 0x3d4a6b, [0, -0.22, 0.2], [0.25, 0, 0]));
    g.add(part(new THREE.BoxGeometry(0.2, 0.1, 0.34), 0x6dff8a, [0, -0.16, -0.3]));
    muzzle = [0, 0.04, -1.0];
  } else if (id === 'rifle') {
    g.add(part(new THREE.BoxGeometry(0.22, 0.24, 0.8), 0x4fc3ff, [0, 0, 0]));
    g.add(part(new THREE.CylinderGeometry(0.06, 0.07, 0.7, 10), 0x2b6fd8, [0, 0.03, -0.72], [Math.PI / 2, 0, 0]));
    g.add(part(new THREE.CylinderGeometry(0.1, 0.1, 0.1, 10), 0xff6fa5, [0, 0.03, -1.06], [Math.PI / 2, 0, 0]));
    g.add(part(new THREE.BoxGeometry(0.14, 0.3, 0.18), 0x3d4a6b, [0, -0.22, 0.18], [0.22, 0, 0]));
    g.add(part(new THREE.CapsuleGeometry(0.09, 0.34, 4, 8), 0x6dff8a, [0, -0.06, 0.02], [Math.PI / 2, 0, 0]));
    g.add(part(new THREE.BoxGeometry(0.08, 0.1, 0.2), 0xffe066, [0, 0.17, 0.05]));
    muzzle = [0, 0.03, -1.16];
  } else if (id === 'rocket') {
    g.add(part(new THREE.CylinderGeometry(0.16, 0.16, 0.9, 12), 0xff5d73, [0, 0.02, -0.1], [Math.PI / 2, 0, 0]));
    g.add(part(new THREE.CylinderGeometry(0.2, 0.16, 0.16, 12), 0xffe066, [0, 0.02, -0.58], [Math.PI / 2, 0, 0]));
    g.add(part(new THREE.CylinderGeometry(0.19, 0.19, 0.1, 12), 0x3d4a6b, [0, 0.02, 0.38], [Math.PI / 2, 0, 0]));
    g.add(part(new THREE.BoxGeometry(0.14, 0.3, 0.2), 0x3d4a6b, [0, -0.24, 0.16], [0.2, 0, 0]));
    g.add(part(new THREE.BoxGeometry(0.1, 0.12, 0.3), 0x7ee8ff, [0, 0.2, -0.1]));
    muzzle = [0, 0.02, -0.72];
  }

  g.userData.muzzle = muzzle;
  return g;
}
