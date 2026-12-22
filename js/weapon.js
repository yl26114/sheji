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

// Builds a chunky cartoon blaster parented to the camera.
export function createWeapon(camera) {
  const root = new THREE.Group();
  root.position.set(0.3, -0.26, -0.78);
  root.scale.setScalar(0.62);
  camera.add(root);

  const body = part(new THREE.BoxGeometry(0.2, 0.2, 0.62), 0xffd166, [0, 0, 0]);
  root.add(body);

  const barrel = part(new THREE.CylinderGeometry(0.075, 0.09, 0.5, 10), 0x4f6bd8, [0, 0.02, -0.5], [Math.PI / 2, 0, 0]);
  root.add(barrel);

  const muzzle = part(new THREE.CylinderGeometry(0.11, 0.11, 0.1, 10), 0xff6fa5, [0, 0.02, -0.76], [Math.PI / 2, 0, 0]);
  root.add(muzzle);

  const grip = part(new THREE.BoxGeometry(0.13, 0.28, 0.16), 0x3d4a6b, [0, -0.2, 0.16], [0.22, 0, 0]);
  root.add(grip);

  const sight = part(new THREE.BoxGeometry(0.06, 0.08, 0.12), 0x141a2a, [0, 0.15, 0.1]);
  root.add(sight);

  const tank = part(new THREE.CapsuleGeometry(0.055, 0.16, 4, 8), 0x6dff8a, [0, 0.12, 0.24]);
  root.add(tank);

  // muzzle flash sprite
  const flashMat = new THREE.MeshBasicMaterial({ color: 0xfff3a0, transparent: true, opacity: 0, depthTest: false });
  const flash = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), flashMat);
  flash.position.set(0, 0.02, -0.86);
  flash.renderOrder = 10;
  root.add(flash);

  const state = {
    root, flash, flashMat,
    recoil: 0,
    swayX: 0, swayY: 0,
    bob: 0,
    basePos: new THREE.Vector3(0.3, -0.26, -0.78),
  };

  state.kick = () => { state.recoil = 1; state.flashMat.opacity = 1; };
  state.update = (dt, moving, reloading, reloadT) => {
    state.recoil = Math.max(0, state.recoil - dt * 9);
    state.flashMat.opacity = Math.max(0, state.flashMat.opacity - dt * 14);
    state.flash.scale.setScalar(0.6 + state.flashMat.opacity * 0.9);

    // bob while moving
    if (moving) state.bob += dt * 9;
    const bobY = moving ? Math.sin(state.bob) * 0.012 : 0;
    const bobX = moving ? Math.cos(state.bob * 0.5) * 0.008 : 0;

    // reload dip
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

  return state;
}
