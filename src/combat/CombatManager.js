import * as THREE from 'three';
import { WEAPON_CATALOG } from './WeaponCatalog.js';
import { buildWeaponMesh } from './WeaponModelFactory.js';
import { SparringUnit } from '../entities/SparringUnit.js';

/**
 * Central Stage 8 Combat, Pickup, Pooled Projectile & VFX Manager.
 * Coordinates melee/kick hit detection (with single-hit attack-ID enforcement),
 * camera-ray aimed projectiles, pooled impact flashes, world weapon pickups,
 * training/sparring units, and safe civilian danger broadcasts.
 */
export class CombatManager {
  constructor({ scene, collisionSystem, combatAudio, onToast, onHitFeedback }) {
    this.scene = scene;
    this.collisionSystem = collisionSystem;
    this.combatAudio = combatAudio;
    this.onToast = onToast || (() => {});
    this.onHitFeedback = onHitFeedback || (() => {});

    this.pedestrianSystem = null;
    this.missionManager = null;

    this.pickups = [];
    this.sparringUnits = [];
    this.projectilePool = [];
    this.impactPool = [];

    this._attackCounter = 1;
    this._ray = new THREE.Ray();
    this._tmpVec = new THREE.Vector3();
    this._hitBox = new THREE.Box3();
    this._tmpStart = new THREE.Vector3();
    this._tmpEnd = new THREE.Vector3();

    this._initPools();
    this._initWorldPickups();
    this._initSparringUnits();
  }

  attachWorldSystems({ pedestrianSystem, missionManager }) {
    this.pedestrianSystem = pedestrianSystem || null;
    this.missionManager = missionManager || null;
  }

  _initPools() {
    // 24 pooled energy bolts (zero runtime geometry allocation during combat)
    const boltGeo = new THREE.CapsuleGeometry(0.045, 0.42, 4, 8);
    boltGeo.rotateX(Math.PI / 2);
    const boltMatCyan = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const boltMatViolet = new THREE.MeshBasicMaterial({ color: 0xc084fc });

    for (let i = 0; i < 24; i++) {
      const mesh = new THREE.Mesh(boltGeo, i % 4 === 0 ? boltMatViolet : boltMatCyan);
      mesh.visible = false;
      this.scene.add(mesh);
      this.projectilePool.push({
        active: false,
        mesh,
        pos: new THREE.Vector3(),
        dir: new THREE.Vector3(),
        speed: 50,
        damage: 20,
        knockback: 2.5,
        distTraveled: 0,
        maxRange: 55,
        attackId: 0
      });
    }

    // 16 pooled impact sparks / shockwave rings
    const flashGeo = new THREE.RingGeometry(0.08, 0.34, 16);
    const flashMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide
    });
    for (let i = 0; i < 16; i++) {
      const mesh = new THREE.Mesh(flashGeo, flashMat.clone());
      mesh.visible = false;
      this.scene.add(mesh);
      this.impactPool.push({
        active: false,
        mesh,
        timer: 0,
        duration: 0.28,
        maxScale: 2.2
      });
    }
  }

  _initWorldPickups() {
    // Open, paved sidewalk & plaza spots verified clear of vehicles, driveways, trees, and bushes
    const specs = [
      { id: 'shock_baton', x: 11.2, z: -7.1, label: 'Shock Baton' },
      { id: 'pulse_pistol', x: 6.5, z: 59.5, label: 'Pulse Pistol' },
      { id: 'stun_carbine', x: 8.5, z: -59.5, label: 'Stun Carbine' },
      { id: 'arc_emitter', x: 154.5, z: 9.5, label: 'Arc Pulse Emitter' }
    ];

    for (const s of specs) {
      const group = new THREE.Group();
      const basePos = new THREE.Vector3(s.x, 0.14, s.z);
      const accentHex = s.id === 'arc_emitter' ? 0xa855f7 : 0x38bdf8;

      const pedestal = new THREE.Mesh(
        new THREE.CylinderGeometry(0.44, 0.52, 0.24, 16),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.48, metalness: 0.62 })
      );
      pedestal.position.y = 0.12;
      const glowRing = new THREE.Mesh(
        new THREE.RingGeometry(0.33, 0.45, 20),
        new THREE.MeshBasicMaterial({
          color: accentHex,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.85
        })
      );
      glowRing.rotation.x = -Math.PI / 2;
      glowRing.position.y = 0.245;

      // Tall vertical beacon column + floating halo ring so pickups stand out clearly across plazas
      const beaconBeam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.34, 0.42, 2.35, 16, 1, true),
        new THREE.MeshBasicMaterial({
          color: accentHex,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.18,
          depthWrite: false
        })
      );
      beaconBeam.position.y = 1.42;

      const haloRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.56, 0.032, 8, 28),
        new THREE.MeshBasicMaterial({
          color: accentHex,
          transparent: true,
          opacity: 0.88
        })
      );
      haloRing.position.y = 0.92;

      const { root: model } = buildWeaponMesh(s.id);
      model.scale.setScalar(1.38);
      model.position.y = 0.92;

      group.position.copy(basePos);
      group.add(pedestal, glowRing, beaconBeam, haloRing, model);
      this.scene.add(group);

      const pickup = {
        weaponId: s.id,
        position: basePos,
        group,
        model,
        beaconBeam,
        haloRing,
        respawnTimer: 0,
        active: true
      };
      this.pickups.push(pickup);

      this.collisionSystem.registerInteractable({
        position: basePos,
        prompt: `Pick up ${s.label}`,
        priority: 1,
        isEnabled: () => pickup.active,
        onInteract: (player) => {
          const msg = player.weaponManager.pickupWeapon(s.id);
          player.syncEquippedWeaponMesh();
          this.combatAudio.playPickup();
          pickup.active = false;
          pickup.model.visible = false;
          pickup.beaconBeam.visible = false;
          pickup.haloRing.visible = false;
          pickup.respawnTimer = 25.0;
          return msg;
        }
      });
    }
  }

  _initSparringUnits() {
    // Oakwood Community Park + Market Security Sparring Bots
    const configs = [
      {
        id: 'bot_park_1',
        name: 'Sparring Bot Alpha',
        position: new THREE.Vector3(-4.5, 0.14, 62.5),
        yaw: Math.PI,
        isHostile: false,
        canFleeLowHp: false,
        maxHealth: 100
      },
      {
        id: 'bot_park_2',
        name: 'Sparring Drone Beta',
        position: new THREE.Vector3(-8.0, 0.14, 64.5),
        yaw: 0.3,
        isHostile: true,
        canFleeLowHp: true,
        maxHealth: 90,
        attackDamage: 9
      },
      {
        id: 'bot_market_guard',
        name: 'Rogue Security Bot',
        position: new THREE.Vector3(-8.5, 0.14, -62.0),
        yaw: 0,
        isHostile: true,
        canFleeLowHp: true,
        maxHealth: 110,
        attackDamage: 11
      },
      {
        id: 'bot_mission_1',
        name: 'Overclocked Drone 01',
        position: new THREE.Vector3(-6.2, 0.14, 63.8),
        yaw: 0,
        isHostile: true,
        canFleeLowHp: false,
        maxHealth: 85,
        attackDamage: 10,
        autoRespawn: false,
        missionOnly: true
      },
      {
        id: 'bot_mission_2',
        name: 'Overclocked Drone 02',
        position: new THREE.Vector3(6.8, 0.14, 64.2),
        yaw: -0.4,
        isHostile: true,
        canFleeLowHp: false,
        maxHealth: 85,
        attackDamage: 10,
        autoRespawn: false,
        missionOnly: true
      }
    ];

    for (const cfg of configs) {
      this.sparringUnits.push(new SparringUnit(this.scene, this.collisionSystem, cfg));
    }
  }

  spawnImpactEffect(pos, colorHex = 0x38bdf8, scale = 1.8) {
    const fx = this.impactPool.find((p) => !p.active);
    if (!fx) return;
    fx.active = true;
    fx.timer = fx.duration;
    fx.maxScale = scale;
    fx.mesh.material.color.setHex(colorHex);
    fx.mesh.material.opacity = 0.9;
    fx.mesh.position.copy(pos);
    fx.mesh.rotation.set(-Math.PI / 2, 0, Math.random() * Math.PI);
    fx.mesh.scale.setScalar(0.35);
    fx.mesh.visible = true;
  }

  /**
   * Executes a single-registration melee strike / punch / kick cone check.
   */
  performMeleeAttack(player, { kind = 'punch', damage = 14, range = 2.2, knockback = 3.5 }) {
    const attackId = this._attackCounter++;
    const fwdX = Math.sin(player.facingYaw);
    const fwdZ = Math.cos(player.facingYaw);
    const origin = player.position;

    this.combatAudio.playSwing(kind === 'heavy' || kind === 'kick');
    this.pedestrianSystem?.notifyCombatDanger(origin, 0.55);

    let landedAny = false;
    for (const unit of this.sparringUnits) {
      if (!unit.active || unit.combatState === 'DEFEATED') continue;
      const dx = unit.position.x - origin.x;
      const dz = unit.position.z - origin.z;
      const dist = Math.hypot(dx, dz);
      if (dist > range + unit.radius) continue;

      const dot = dist > 0.05 ? (dx * fwdX + dz * fwdZ) / dist : 1;
      if (dot < 0.12 && dist > 0.95) continue;

      const res = unit.receiveDamage(damage, origin, knockback, attackId);
      if (res.hit) {
        landedAny = true;
        this.combatAudio.playHit(kind === 'heavy' || kind === 'kick', res.blocked);
        this.spawnImpactEffect(
          new THREE.Vector3(unit.position.x, unit.position.y + 1.15, unit.position.z),
          res.blocked ? 0xfacc15 : 0x38bdf8,
          kind === 'heavy' ? 2.4 : 1.7
        );
        this.onHitFeedback(res);
      }
    }

    // Also allow friendly non-harming awareness alert on nearby adult NPCs (NEVER damages children or families!)
    this._alertPeacefulCiviliansSafely(origin, 14.0, 0.45);
    return { attackId, landedAny };
  }

  /**
   * Fires a ranged energy weapon using the exact camera-center aim ray,
   * or triggers an Arc Pulse Emitter kinetic cone.
   */
  fireRangedWeapon(player, weaponDef, aimOrigin, aimDir) {
    const attackId = this._attackCounter++;
    this.combatAudio.playFire(weaponDef.id);
    this.pedestrianSystem?.notifyCombatDanger(player.position, 0.95);
    this._alertPeacefulCiviliansSafely(player.position, 22.0, 0.9);

    const muzzlePos = player.getWeaponMuzzleWorldPosition();

    // Arc Pulse Emitter fires a localized non-lethal shockwave pulse ahead of the player
    if (weaponDef.isAreaPulse) {
      const pulseCenter = player.position
        .clone()
        .add(new THREE.Vector3(aimDir.x, 0, aimDir.z).normalize().multiplyScalar(3.4));
      pulseCenter.y += 0.55;
      this.spawnImpactEffect(pulseCenter, 0xc084fc, 5.2);

      let hits = 0;
      for (const unit of this.sparringUnits) {
        if (!unit.active || unit.combatState === 'DEFEATED') continue;
        const d = unit.position.distanceTo(pulseCenter);
        if (d <= weaponDef.aoeRadius) {
          const res = unit.receiveDamage(weaponDef.damage, player.position, weaponDef.knockback, attackId);
          if (res.hit) {
            hits += 1;
            this.onHitFeedback(res);
          }
        }
      }
      return { attackId, hits };
    }

    // Raycast camera aim line to locate accurate crosshair convergence point
    const worldAimTarget = this._findAimConvergencePoint(aimOrigin, aimDir, weaponDef.range, player);
    const boltDir = worldAimTarget.clone().sub(muzzlePos).normalize();
    if (weaponDef.spread > 0) {
      boltDir.x += (Math.random() - 0.5) * weaponDef.spread;
      boltDir.y += (Math.random() - 0.5) * weaponDef.spread;
      boltDir.z += (Math.random() - 0.5) * weaponDef.spread;
      boltDir.normalize();
    }

    const bolt = this.projectilePool.find((p) => !p.active);
    if (bolt) {
      bolt.active = true;
      bolt.pos.copy(muzzlePos);
      bolt.dir.copy(boltDir);
      bolt.speed = weaponDef.projectileSpeed || 54;
      bolt.damage = weaponDef.damage;
      bolt.knockback = weaponDef.knockback || 2.5;
      bolt.distTraveled = 0;
      bolt.maxRange = weaponDef.range || 55;
      bolt.attackId = attackId;
      bolt.mesh.position.copy(muzzlePos);
      bolt.mesh.lookAt(muzzlePos.clone().add(boltDir));
      bolt.mesh.visible = true;
    }

    return { attackId, projectileSpawned: Boolean(bolt) };
  }

  _findAimConvergencePoint(aimOrigin, aimDir, maxRange, player) {
    let bestT = maxRange;
    const endPos = this._tmpEnd.copy(aimOrigin).addScaledVector(aimDir, maxRange);
    this._ray.set(aimOrigin, aimDir);

    // Check buildings / solid boxes along camera ray
    const colliders = this.collisionSystem.colliders;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (c.tag === 'sidewalk' || c.maxY <= 0.25) continue;
      this._hitBox.min.set(c.minX, c.minY, c.minZ);
      this._hitBox.max.set(c.maxX, c.maxY, c.maxZ);
      const hitPt = this._ray.intersectBox(this._hitBox, this._tmpVec);
      if (hitPt) {
        const d = hitPt.distanceTo(aimOrigin);
        if (d > 1.2 && d < bestT) {
          bestT = d;
        }
      }
    }

    // Check active sparring units
    for (const unit of this.sparringUnits) {
      if (!unit.active || unit.combatState === 'DEFEATED') continue;
      this._hitBox.min.set(unit.position.x - 0.45, unit.position.y, unit.position.z - 0.45);
      this._hitBox.max.set(unit.position.x + 0.45, unit.position.y + 1.85, unit.position.z + 0.45);
      const hitPt = this._ray.intersectBox(this._hitBox, this._tmpVec);
      if (hitPt) {
        const d = hitPt.distanceTo(aimOrigin);
        if (d > 1.0 && d < bestT) {
          bestT = d;
        }
      }
    }

    void player;
    return endPos.copy(aimOrigin).addScaledVector(aimDir, bestT);
  }

  _alertPeacefulCiviliansSafely(sourcePos, radius, intensity) {
    const npcs = this.collisionSystem.npcs || [];
    for (let i = 0; i < npcs.length; i++) {
      const npc = npcs[i];
      if (!npc.active) continue;
      const d = Math.hypot(npc.position.x - sourcePos.x, npc.position.z - sourcePos.z);
      if (d <= radius && typeof npc.notifyDanger === 'function') {
        npc.notifyDanger(sourcePos, intensity);
      }
    }
  }

  /**
   * Activates or queries mission-specific sparring waves for Stage 8 mission objectives.
   */
  activateMissionTargets(targetIds = ['bot_mission_1', 'bot_mission_2']) {
    for (const id of targetIds) {
      const unit = this.sparringUnits.find((u) => u.id === id);
      if (unit) {
        unit.resetForMission(null, true);
      }
    }
  }

  areTargetsDefeated(targetIds = ['bot_mission_1', 'bot_mission_2']) {
    return targetIds.every((id) => {
      const u = this.sparringUnits.find((unit) => unit.id === id);
      return !u || !u.active || u.combatState === 'DEFEATED';
    });
  }

  update(dt, elapsedSec, player, cameraPos) {
    // 1. Animate & respawn pickups
    for (const p of this.pickups) {
      if (p.active) {
        const bobY = 0.92 + Math.sin(elapsedSec * 2.8) * 0.08;
        p.model.rotation.y = elapsedSec * 1.6;
        p.model.position.y = bobY;
        if (p.haloRing) {
          p.haloRing.rotation.y = -elapsedSec * 1.25;
          p.haloRing.rotation.x = Math.sin(elapsedSec * 1.4) * 0.28;
          p.haloRing.position.y = bobY;
        }
        if (p.beaconBeam) {
          p.beaconBeam.rotation.y = elapsedSec * 0.8;
        }
      } else {
        p.respawnTimer -= dt;
        if (p.respawnTimer <= 0) {
          p.active = true;
          p.model.visible = true;
          if (p.beaconBeam) p.beaconBeam.visible = true;
          if (p.haloRing) p.haloRing.visible = true;
        }
      }
    }

    // 2. Update pooled projectiles
    for (let i = 0; i < this.projectilePool.length; i++) {
      const b = this.projectilePool[i];
      if (!b.active) continue;

      const step = b.speed * dt;
      this._tmpStart.copy(b.pos);
      b.pos.addScaledVector(b.dir, step);
      b.distTraveled += step;
      b.mesh.position.copy(b.pos);

      let collided = b.distTraveled >= b.maxRange || b.pos.y <= 0.05;

      // Segment-based hit check against active sparring units (prevents high-speed tunneling)
      if (!collided) {
        const segDx = b.pos.x - this._tmpStart.x;
        const segDy = b.pos.y - this._tmpStart.y;
        const segDz = b.pos.z - this._tmpStart.z;
        const segLenSq = Math.max(1e-6, segDx * segDx + segDy * segDy + segDz * segDz);

        for (const unit of this.sparringUnits) {
          if (!unit.active || unit.combatState === 'DEFEATED') continue;
          const t = THREE.MathUtils.clamp(
            ((unit.position.x - this._tmpStart.x) * segDx +
              (unit.position.y + 1.0 - this._tmpStart.y) * segDy +
              (unit.position.z - this._tmpStart.z) * segDz) /
              segLenSq,
            0,
            1
          );
          const cx = this._tmpStart.x + segDx * t;
          const cy = this._tmpStart.y + segDy * t;
          const cz = this._tmpStart.z + segDz * t;

          const dx = cx - unit.position.x;
          const dz = cz - unit.position.z;
          if (
            dx * dx + dz * dz < (unit.radius + 0.28) ** 2 &&
            cy >= unit.position.y - 0.15 &&
            cy <= unit.position.y + unit.height + 0.15
          ) {
            const res = unit.receiveDamage(b.damage, this._tmpStart, b.knockback, b.attackId);
            if (res.hit) {
              this.combatAudio.playHit(false, res.blocked);
              this.spawnImpactEffect(
                new THREE.Vector3(cx, cy, cz),
                res.blocked ? 0xfacc15 : 0x38bdf8,
                1.8
              );
              this.onHitFeedback(res);
              collided = true;
              break;
            }
          }
        }
      }

      // Check solid building / obstacle impact
      if (!collided) {
        const cols = this.collisionSystem.colliders;
        for (let cIdx = 0; cIdx < cols.length; cIdx++) {
          const c = cols[cIdx];
          if (c.tag === 'sidewalk' || c.maxY <= 0.25) continue;
          if (
            b.pos.x >= c.minX &&
            b.pos.x <= c.maxX &&
            b.pos.y >= c.minY &&
            b.pos.y <= c.maxY &&
            b.pos.z >= c.minZ &&
            b.pos.z <= c.maxZ
          ) {
            this.combatAudio.playHit(false, true);
            this.spawnImpactEffect(b.pos, 0x94a3b8, 1.3);
            collided = true;
            break;
          }
        }
      }

      if (collided) {
        b.active = false;
        b.mesh.visible = false;
      }
    }

    // 3. Update impact flashes
    for (let i = 0; i < this.impactPool.length; i++) {
      const fx = this.impactPool[i];
      if (!fx.active) continue;
      fx.timer -= dt;
      if (fx.timer <= 0) {
        fx.active = false;
        fx.mesh.visible = false;
      } else {
        const progress = 1 - fx.timer / fx.duration;
        fx.mesh.scale.setScalar(0.35 + progress * fx.maxScale);
        fx.mesh.material.opacity = (1 - progress) * 0.9;
      }
    }

    // 4. Update Sparring Units
    for (const unit of this.sparringUnits) {
      unit.update(dt, player, cameraPos, (dmg, sourcePos) => {
        if (!player) return;
        const result = player.applyDamage(dmg, sourcePos);
        if (result.blocked) {
          this.combatAudio.playHit(false, true);
          this.spawnImpactEffect(
            player.position.clone().add(new THREE.Vector3(0, 1.2, 0)),
            0xfacc15,
            1.6
          );
        } else if (result.dodged) {
          this.onToast('Dodged incoming strike!', 1500);
        } else if (result.taken > 0) {
          this.combatAudio.playPlayerHurt();
        }
      });
    }
  }

  getStats() {
    return {
      activeTargets: this.sparringUnits.filter((u) => u.active && u.combatState !== 'DEFEATED').length,
      availablePickups: this.pickups.filter((p) => p.active).length
    };
  }
}
