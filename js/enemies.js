import * as THREE from 'three';
import { toonMat, resolveCollisions } from './world.js';
import { findPath } from './nav.js';

const OUTLINE = new THREE.LineBasicMaterial({ color: 0x141a2a });

function addOutline(mesh, threshold = 25) {
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, threshold), OUTLINE);
  mesh.add(edges);
  return mesh;
}

const TYPES = {
  grunt: {
    hp: 60, speed: 3.6, dmg: 10, radius: 0.75, height: 1.9, score: 100, coins: 3,
    color: 0xff5d73, accent: 0xffe066, scale: 1.0, attackRange: 1.9, attackCd: 1.0,
  },
  runner: {
    hp: 35, speed: 6.2, dmg: 7, radius: 0.6, height: 1.5, score: 150, coins: 4,
    color: 0x9b7bff, accent: 0x7ee8ff, scale: 0.85, attackRange: 1.6, attackCd: 0.7,
  },
  brute: {
    hp: 220, speed: 2.4, dmg: 22, radius: 1.25, height: 2.9, score: 400, coins: 9,
    color: 0xff8a3d, accent: 0x3d2a1a, scale: 1.55, attackRange: 2.6, attackCd: 1.4,
  },
  boss: {
    hp: 1400, speed: 2.2, dmg: 26, radius: 1.25, height: 3.6, score: 2500, coins: 60,
    color: 0x8a4fff, accent: 0xffd166, scale: 2.1, attackRange: 3.2, attackCd: 1.6,
    boss: true,
  },
};

export class Enemy {
  constructor(scene, type, pos, wave) {
    this.scene = scene;
    this.type = type;
    const t = TYPES[type];
    this.cfg = t;
    const waveScale = t.boss ? 1 + Math.max(0, (wave - 5) / 5) * 0.45 : 1 + (wave - 1) * 0.16;
    this.maxHp = Math.round(t.hp * waveScale);
    this.hp = this.maxHp;
    this.speed = t.speed * (1 + Math.min(0.35, (wave - 1) * 0.03));
    this.dmg = t.dmg + Math.floor((wave - 1) * 1.2);
    this.radius = t.radius;
    this.height = t.height;
    this.alive = true;
    this.attackTimer = 0.4 + Math.random() * 0.4;
    this.hitFlash = 0;
    this.walkPhase = Math.random() * Math.PI * 2;
    this.knock = new THREE.Vector3();
    this.pos = new THREE.Vector3(pos.x, 0, pos.z);
    this.slowTimer = 0;
    this.slowFactor = 1;
    this.anchorPos = new THREE.Vector3(pos.x, 0, pos.z);
    this.anchorTimer = 0;
    this.path = null;
    this.pathTimer = 0;
    this.pathIndex = 0;

    this.group = new THREE.Group();
    this.group.position.copy(this.pos);
    this.buildModel(t);
    this.group.scale.setScalar(t.scale);
    scene.add(this.group);
  }

  buildModel(t) {
    const g = this.group;
    const bodyMat = toonMat(t.color);
    this.bodyMat = bodyMat;

    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.55, 0.75, 4, 10), bodyMat);
    body.position.y = 1.05;
    body.castShadow = true;
    addOutline(body, 40);
    g.add(body);
    this.body = body;

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), toonMat(t.accent));
    belly.position.set(0, 0.95, 0.36);
    belly.scale.set(1, 1.1, 0.55);
    g.add(belly);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10), bodyMat);
    head.position.y = 1.95;
    head.castShadow = true;
    addOutline(head, 40);
    g.add(head);
    this.head = head;

    // eyes
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x141a2a });
    for (const sx of [-0.19, 0.19]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), eyeMat);
      eye.position.set(sx, 2.02, 0.4);
      g.add(eye);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), pupilMat);
      pupil.position.set(sx * 0.9, 2.02, 0.5);
      g.add(pupil);
    }
    // brows
    for (const sx of [-1, 1]) {
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, 0.08), pupilMat);
      brow.position.set(sx * 0.2, 2.2, 0.44);
      brow.rotation.z = sx * 0.45;
      g.add(brow);
    }
    // horns (boss gets the crown instead)
    if (!t.boss) {
      const hornMat = toonMat(t.accent);
      for (const sx of [-1, 1]) {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.38, 6), hornMat);
        horn.position.set(sx * 0.3, 2.42, 0.05);
        horn.rotation.z = -sx * 0.35;
        addOutline(horn, 40);
        g.add(horn);
      }
    }
    // arms
    this.arms = [];
    for (const sx of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.5, 3, 6), bodyMat);
      arm.position.set(sx * 0.68, 1.25, 0.12);
      arm.rotation.z = sx * 0.25;
      arm.castShadow = true;
      addOutline(arm, 40);
      g.add(arm);
      this.arms.push(arm);
    }
    // legs
    this.legs = [];
    for (const sx of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.35, 3, 6), toonMat(t.accent));
      leg.position.set(sx * 0.26, 0.36, 0);
      leg.castShadow = true;
      addOutline(leg, 40);
      g.add(leg);
      this.legs.push(leg);
    }

    // boss extras: crown + shoulder pads
    if (t.boss) {
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.34, 8), toonMat(0xffd166));
      crown.position.y = 2.62;
      addOutline(crown, 40);
      g.add(crown);
      for (let i = 0; i < 5; i++) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.2, 5), toonMat(0xffd166));
        const a = (i / 5) * Math.PI * 2;
        spike.position.set(Math.cos(a) * 0.36, 2.86, Math.sin(a) * 0.36);
        g.add(spike);
      }
      for (const sx of [-1, 1]) {
        const pad = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), toonMat(0xffd166));
        pad.position.set(sx * 0.72, 1.62, 0.05);
        pad.scale.set(1, 0.7, 1);
        addOutline(pad, 40);
        g.add(pad);
      }
    }

    // health bar (hidden until damaged)
    const barBg = new THREE.Mesh(
      new THREE.PlaneGeometry(0.8, 0.1),
      new THREE.MeshBasicMaterial({ color: 0x141a2a, side: THREE.DoubleSide })
    );
    barBg.position.y = 2.9;
    const barFill = new THREE.Mesh(
      new THREE.PlaneGeometry(0.74, 0.06),
      new THREE.MeshBasicMaterial({ color: 0x6dff8a, side: THREE.DoubleSide })
    );
    barFill.position.set(0, 2.9, 0.01);
    this.barBg = barBg;
    this.barFill = barFill;
    this.barBg.visible = false;
    this.barFill.visible = false;
    g.add(barBg, barFill);
  }

  takeDamage(amount, fromDir, opts = {}) {
    if (!this.alive) return false;
    this.hp -= amount;
    this.hitFlash = 0.12;
    if (fromDir) {
      const k = (opts.knock ?? 3.2) / (this.cfg.boss ? 4 : 1);
      this.knock.x += fromDir.x * k;
      this.knock.z += fromDir.z * k;
    }
    if (opts.freeze) {
      this.slowTimer = 1.5;
      this.slowFactor = 0.65;
    }
    if (this.hp <= 0) {
      this.alive = false;
      return true;
    }
    return false;
  }

  // True if the straight line toward the player is blocked within a few metres.
  pathBlocked(nx, nz, colliders) {
    for (let k = 1; k <= 5; k++) {
      const px = this.pos.x + nx * k * (this.radius + 0.6);
      const pz = this.pos.z + nz * k * (this.radius + 0.6);
      for (const c of colliders) {
        if (Math.abs(px - c.x) < c.hx + this.radius * 0.9 &&
            Math.abs(pz - c.z) < c.hz + this.radius * 0.9) return true;
      }
    }
    return false;
  }

  avoidObstacles(nx, nz, colliders) {
    const probe = this.radius + 1.2;
    const blocked = (dx, dz) => {
      const px = this.pos.x + dx * probe;
      const pz = this.pos.z + dz * probe;
      for (const c of colliders) {
        if (Math.abs(px - c.x) < c.hx + this.radius * 0.9 &&
            Math.abs(pz - c.z) < c.hz + this.radius * 0.9) return true;
      }
      return false;
    };
    if (!blocked(nx, nz)) return { x: nx, z: nz };
    for (const a of [0.55, -0.55, 1.05, -1.05, 1.6, -1.6, 2.15, -2.15]) {
      const ca = Math.cos(a), sa = Math.sin(a);
      const dx = nx * ca - nz * sa;
      const dz = nx * sa + nz * ca;
      if (!blocked(dx, dz)) return { x: dx, z: dz };
    }
    return { x: nx, z: nz };
  }

  update(dt, playerPos, colliders, time) {
    if (!this.alive) return;
    const g = this.group;
    const dx = playerPos.x - this.pos.x;
    const dz = playerPos.z - this.pos.z;
    const dist = Math.hypot(dx, dz) || 0.0001;
    const nx = dx / dist, nz = dz / dist;

    const targetYaw = Math.atan2(nx, nz);
    let diff = targetYaw - g.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    g.rotation.y += diff * Math.min(1, dt * 8);

    this.attackTimer -= dt;
    if (this.slowTimer > 0) {
      this.slowTimer -= dt;
      if (this.slowTimer <= 0) this.slowFactor = 1;
    }

    const stopDist = this.radius + 2.4;
    let moving = false;
    if (dist > stopDist) {
      const sp = this.speed * this.slowFactor;

      // Path following: recompute a grid path when the direct line is blocked.
      this.pathTimer -= dt;
      if (this.pathTimer <= 0) {
        this.pathTimer = 0.7 + Math.random() * 0.3;
        if (this.pathBlocked(nx, nz, colliders)) {
          const p = findPath(this.pos.x, this.pos.z, playerPos.x, playerPos.z);
          this.path = p && p.length ? p : null;
          this.pathIndex = 0;
        } else {
          this.path = null;
        }
      }

      let steer;
      if (this.path && this.path.length) {
        // advance along the path; skip nodes we've reached
        while (this.pathIndex < this.path.length - 1) {
          const n = this.path[this.pathIndex];
          if (Math.hypot(n.x - this.pos.x, n.z - this.pos.z) < 0.9) this.pathIndex++;
          else break;
        }
        const target = this.path[Math.min(this.pathIndex, this.path.length - 1)];
        const tx = target.x - this.pos.x, tz = target.z - this.pos.z;
        const tl = Math.hypot(tx, tz) || 1;
        steer = this.avoidObstacles(tx / tl, tz / tl, colliders);
      } else {
        steer = this.avoidObstacles(nx, nz, colliders);
      }
      this.pos.x += steer.x * sp * dt;
      this.pos.z += steer.z * sp * dt;
      moving = true;
    }

    this.pos.x += this.knock.x * dt;
    this.pos.z += this.knock.z * dt;
    this.knock.multiplyScalar(Math.max(0, 1 - dt * 9));

    resolveCollisions(this.pos, this.radius, colliders, 0, this.height);

    const lim = 33.2;
    this.pos.x = Math.max(-lim, Math.min(lim, this.pos.x));
    this.pos.z = Math.max(-lim, Math.min(lim, this.pos.z));
    g.position.set(this.pos.x, 0, this.pos.z);

    if (moving) this.walkPhase += dt * (6 + this.speed);
    const swing = Math.sin(this.walkPhase) * 0.5;
    this.legs[0].rotation.x = swing;
    this.legs[1].rotation.x = -swing;
    this.arms[0].rotation.x = -swing * 0.8;
    this.arms[1].rotation.x = swing * 0.8;
    this.body.position.y = 1.05 + Math.abs(Math.sin(this.walkPhase)) * 0.06;
    this.head.position.y = 1.95 + Math.abs(Math.sin(this.walkPhase)) * 0.05;

    if (this.attackTimer < 0.18 && this.attackTimer > 0) {
      const k = 1 - this.attackTimer / 0.18;
      this.arms[0].rotation.x = -1.6 * k;
      this.arms[1].rotation.x = -1.6 * k;
    }

    if (this.hitFlash > 0) {
      this.hitFlash -= dt;
      this.bodyMat.emissive.setHex(0xffffff);
      this.bodyMat.emissiveIntensity = 0.8;
    } else {
      this.bodyMat.emissiveIntensity = 0;
    }
    // freeze tint
    if (this.slowTimer > 0) this.bodyMat.color.setHex(0x9fe8ff);
    else this.bodyMat.color.setHex(this.cfg.color);

    const ratio = Math.max(0, this.hp / this.maxHp);
    const showBar = ratio < 0.999 && !this.cfg.boss;
    this.barBg.visible = showBar;
    this.barFill.visible = showBar;
    if (showBar) {
      this.barFill.scale.x = Math.max(0.001, ratio);
      this.barFill.material.color.setHex(ratio > 0.5 ? 0x6dff8a : ratio > 0.25 ? 0xffd166 : 0xff5d5d);
      this.barBg.lookAt(playerPos.x, 2.9, playerPos.z);
      this.barFill.lookAt(playerPos.x, 2.9, playerPos.z);
      this.barFill.position.x = -(1 - ratio) * 0.37;
    }
  }

  dispose() {
    this.scene.remove(this.group);
    this.group.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material && o.material.dispose) o.material.dispose();
    });
  }
}

export function pickEnemyType(wave) {
  const r = Math.random();
  if (wave >= 4 && r < 0.12 + Math.min(0.12, wave * 0.015)) return 'brute';
  if (wave >= 2 && r < 0.45) return 'runner';
  return 'grunt';
}
