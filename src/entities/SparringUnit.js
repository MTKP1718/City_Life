import * as THREE from 'three';

/**
 * Interactive Oakwood Security / Sparring Bot Unit for Stage 8 Combat & Missions.
 * Supports full NPC combat states (NORMAL, ALERT, DEFENSIVE, FLEEING, DEFEATED),
 * single-hit attack-ID protection, telegraphing, health bar glow, and safe sparring behavior.
 * Kept strictly separate from residential family & child NPCs.
 */
export class SparringUnit {
  constructor(scene, collisionSystem, config) {
    this.scene = scene;
    this.collisionSystem = collisionSystem;

    this.id = config.id;
    this.name = config.name || 'Training Bot';
    this.homePos = config.position.clone();
    this.position = config.position.clone();
    this.velocity = new THREE.Vector3();
    this.facingYaw = config.yaw ?? Math.PI;
    this.radius = 0.42;
    this.height = 1.78;

    this.isHostile = Boolean(config.isHostile);
    this.canFleeLowHp = config.canFleeLowHp !== undefined ? config.canFleeLowHp : true;
    this.maxHealth = config.maxHealth || 100;
    this.health = this.maxHealth;
    this.attackDamage = config.attackDamage || (this.isHostile ? 11 : 7);
    this.attackCooldown = 0;
    this.windupTimer = 0;

    // Explicit Stage 8 Combat States
    // 'NORMAL' | 'ALERT' | 'DEFENSIVE' | 'FLEEING' | 'DEFEATED'
    this.combatState = 'NORMAL';
    this.stateTimer = 0;
    this.hitStunTimer = 0;
    this.respawnTimer = 0;
    this.autoRespawn = config.autoRespawn !== undefined ? config.autoRespawn : true;
    this.missionOnly = Boolean(config.missionOnly);
    this.active = !this.missionOnly;

    this._lastHitAttackId = -1;
    this._animTime = Math.random() * 6;
    this._flashTimer = 0;

    this._buildMesh(config.accentColor || (this.isHostile ? 0xf97316 : 0x38bdf8));
    this.mesh.position.copy(this.position);
    this.visualPivot.rotation.y = this.facingYaw;
    this.mesh.visible = this.active;
    this.scene.add(this.mesh);
  }

  _buildMesh(accentHex) {
    this.mesh = new THREE.Group();
    this.visualPivot = new THREE.Group();
    this.mesh.add(this.visualPivot);

    const chassisMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.42,
      metalness: 0.65
    });
    const armorMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.35,
      metalness: 0.3
    });
    this.accentMat = new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 0.9,
      roughness: 0.25
    });

    this.torsoGroup = new THREE.Group();
    this.torsoGroup.position.y = 0.98;
    this.visualPivot.add(this.torsoGroup);

    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 0.24), armorMat);
    chest.position.y = 0.24;
    chest.castShadow = true;
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.26, 12), this.accentMat);
    core.rotation.x = Math.PI / 2;
    core.position.set(0, 0.28, 0);
    this.torsoGroup.add(chest, core);

    this.headGroup = new THREE.Group();
    this.headGroup.position.y = 0.56;
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 12), armorMat);
    helm.scale.set(0.95, 1.08, 1.05);
    helm.castShadow = true;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.075, 0.14), this.accentMat);
    visor.position.set(0, 0.02, 0.085);
    this.headGroup.add(helm, visor);
    this.torsoGroup.add(this.headGroup);

    const makeArm = (x) => {
      const arm = new THREE.Group();
      arm.position.set(x, 0.44, 0);
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.42, 10), chassisMat);
      upper.position.y = -0.2;
      upper.castShadow = true;
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.055, 0.09, 10), this.accentMat);
      cuff.position.y = -0.39;
      arm.add(upper, cuff);
      this.torsoGroup.add(arm);
      return arm;
    };
    this.leftArmPivot = makeArm(0.27);
    this.rightArmPivot = makeArm(-0.27);

    const makeLeg = (x) => {
      const leg = new THREE.Group();
      leg.position.set(x, 0.92, 0);
      const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.058, 0.86, 10), chassisMat);
      limb.position.y = -0.43;
      limb.castShadow = true;
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, 0.22), armorMat);
      foot.position.set(0, -0.87, 0.04);
      leg.add(limb, foot);
      this.visualPivot.add(leg);
      return leg;
    };
    this.leftLegPivot = makeLeg(0.115);
    this.rightLegPivot = makeLeg(-0.115);

    // Compact world-space floating health bar above head
    const barBg = new THREE.Mesh(
      new THREE.PlaneGeometry(0.72, 0.09),
      new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide })
    );
    barBg.position.set(0, 1.98, 0);
    this.healthBarFill = new THREE.Mesh(
      new THREE.PlaneGeometry(0.68, 0.055),
      new THREE.MeshBasicMaterial({ color: accentHex, side: THREE.DoubleSide })
    );
    this.healthBarFill.position.set(0, 1.98, 0.005);
    this.healthBarGroup = new THREE.Group();
    this.healthBarGroup.add(barBg, this.healthBarFill);
    this.mesh.add(this.healthBarGroup);
  }

  resetForMission(pos = null, active = true) {
    if (pos) {
      this.homePos.copy(pos);
    }
    this.position.copy(this.homePos);
    this.velocity.set(0, 0, 0);
    this.health = this.maxHealth;
    this.combatState = active ? 'ALERT' : 'NORMAL';
    this.active = active;
    this.respawnTimer = 0;
    this.hitStunTimer = 0;
    this.windupTimer = 0;
    this.attackCooldown = 0.8;
    this._lastHitAttackId = -1;
    this.visualPivot.rotation.set(0, this.facingYaw, 0);
    this.visualPivot.position.set(0, 0, 0);
    this.mesh.position.copy(this.position);
    this.mesh.visible = active;
    this._updateHealthBar();
  }

  receiveDamage(amount, sourcePos, knockback = 3.5, attackId = -1) {
    if (!this.active || this.combatState === 'DEFEATED') return { hit: false };
    if (attackId >= 0 && this._lastHitAttackId === attackId) {
      return { hit: false, duplicate: true };
    }
    if (attackId >= 0) {
      this._lastHitAttackId = attackId;
    }

    const blocked = this.combatState === 'DEFENSIVE';
    const finalDamage = blocked ? Math.max(4, Math.round(amount * 0.45)) : Math.round(amount);

    this.health = Math.max(0, this.health - finalDamage);
    this._flashTimer = 0.16;
    this.hitStunTimer = blocked ? 0.18 : 0.34;
    this.windupTimer = 0;

    if (sourcePos) {
      const kx = this.position.x - sourcePos.x;
      const kz = this.position.z - sourcePos.z;
      const len = Math.max(0.01, Math.hypot(kx, kz));
      const kbScale = blocked ? knockback * 0.45 : knockback;
      this.velocity.x += (kx / len) * kbScale;
      this.velocity.z += (kz / len) * kbScale;
      this.facingYaw = Math.atan2(sourcePos.x - this.position.x, sourcePos.z - this.position.z);
    }

    if (this.health <= 0) {
      this.combatState = 'DEFEATED';
      this.respawnTimer = this.autoRespawn ? 12.0 : 99999;
      this._updateHealthBar();
      return { hit: true, blocked, damage: finalDamage, defeated: true };
    }

    if (this.canFleeLowHp && !this.isHostile && this.health <= this.maxHealth * 0.25) {
      this.combatState = 'FLEEING';
      this.stateTimer = 5.0;
    } else if (!blocked && Math.random() < 0.36) {
      this.combatState = 'DEFENSIVE';
      this.stateTimer = 1.65;
    } else {
      this.combatState = 'ALERT';
      this.stateTimer = 6.0;
    }

    this._updateHealthBar();
    return { hit: true, blocked, damage: finalDamage, defeated: false };
  }

  _updateHealthBar() {
    const ratio = Math.max(0, Math.min(1, this.health / this.maxHealth));
    this.healthBarFill.scale.x = Math.max(0.001, ratio);
    this.healthBarFill.position.x = -(1 - ratio) * 0.34;
    this.healthBarGroup.visible = this.combatState !== 'DEFEATED' && this.health < this.maxHealth;
    this.accentMat.color.setHex(
      this.combatState === 'DEFEATED'
        ? 0x475569
        : this.combatState === 'DEFENSIVE'
          ? 0xfacc15
          : this.isHostile
            ? 0xf97316
            : 0x38bdf8
    );
  }

  update(dt, player, cameraPos, onStrikePlayer) {
    if (!this.active) return;

    if (this._flashTimer > 0) {
      this._flashTimer = Math.max(0, this._flashTimer - dt);
      this.accentMat.emissiveIntensity = 3.2;
    } else {
      this.accentMat.emissiveIntensity = this.combatState === 'DEFEATED' ? 0.15 : 0.9;
    }

    if (this.combatState === 'DEFEATED') {
      this.visualPivot.rotation.x = THREE.MathUtils.lerp(
        this.visualPivot.rotation.x,
        -Math.PI * 0.48,
        1 - Math.exp(-8 * dt)
      );
      this.visualPivot.position.y = THREE.MathUtils.lerp(
        this.visualPivot.position.y,
        0.16,
        1 - Math.exp(-8 * dt)
      );
      if (this.autoRespawn) {
        this.respawnTimer -= dt;
        if (this.respawnTimer <= 0) {
          this.resetForMission(null, true);
          this.combatState = 'NORMAL';
        }
      }
      return;
    }

    this.visualPivot.rotation.x = THREE.MathUtils.lerp(this.visualPivot.rotation.x, 0, 1 - Math.exp(-10 * dt));
    this.visualPivot.position.y = THREE.MathUtils.lerp(this.visualPivot.position.y, 0, 1 - Math.exp(-10 * dt));

    if (cameraPos) {
      this.healthBarGroup.lookAt(cameraPos);
    }

    this.hitStunTimer = Math.max(0, this.hitStunTimer - dt);
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    this.stateTimer = Math.max(0, this.stateTimer - dt);

    const playerOnFoot = player && !player.currentVehicle && player.health > 0;
    const dx = player ? player.position.x - this.position.x : 0;
    const dz = player ? player.position.z - this.position.z : 0;
    const dist = Math.hypot(dx, dz);

    if (this.combatState === 'DEFENSIVE' && this.stateTimer <= 0) {
      this.combatState = 'ALERT';
      this.stateTimer = 4.0;
      this._updateHealthBar();
    } else if (this.combatState === 'FLEEING' && this.stateTimer <= 0) {
      this.combatState = 'NORMAL';
      this._updateHealthBar();
    } else if (this.combatState === 'NORMAL' && this.isHostile && playerOnFoot && dist < 13.0) {
      this.combatState = 'ALERT';
      this.stateTimer = 6.0;
    }

    let moveX = 0;
    let moveZ = 0;

    if (this.hitStunTimer <= 0 && playerOnFoot) {
      if (this.combatState === 'FLEEING') {
        const len = Math.max(0.01, dist);
        moveX = (-dx / len) * 3.4;
        moveZ = (-dz / len) * 3.4;
        this.facingYaw = Math.atan2(moveX, moveZ);
      } else if (this.combatState === 'ALERT' && this.isHostile) {
        if (dist > 1.7 && dist < 18.0) {
          const len = Math.max(0.01, dist);
          moveX = (dx / len) * 2.9;
          moveZ = (dz / len) * 2.9;
          this.facingYaw = Math.atan2(dx, dz);
        } else if (dist <= 1.85) {
          this.facingYaw = Math.atan2(dx, dz);
          if (this.attackCooldown <= 0 && this.windupTimer <= 0) {
            this.windupTimer = 0.48; // Clear telegraph before strike
          }
        }
      }
    }

    if (this.windupTimer > 0) {
      this.windupTimer -= dt;
      if (this.windupTimer <= 0) {
        this.attackCooldown = 1.85;
        if (playerOnFoot && dist < 2.25) {
          onStrikePlayer?.(this.attackDamage, this.position);
        }
      }
    }

    const blend = 1 - Math.exp(-8 * dt);
    this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, moveX, blend);
    this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, moveZ, blend);

    const prevY = this.position.y;
    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.z * dt;
    const { supportY } = this.collisionSystem.resolvePlayer(
      this.position,
      this.radius,
      this.height,
      0.35,
      prevY
    );
    this.position.y = supportY;

    this.mesh.position.copy(this.position);
    this.visualPivot.rotation.y = this.facingYaw;

    // Articulated pose animation
    const speed = Math.hypot(this.velocity.x, this.velocity.z);
    const animBlend = 1 - Math.exp(-12 * dt);
    this._animTime += dt * (speed > 0.3 ? 9.5 : 2.2);

    if (this.combatState === 'DEFENSIVE') {
      this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, -1.25, animBlend);
      this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, -1.25, animBlend);
      this.leftArmPivot.rotation.z = THREE.MathUtils.lerp(this.leftArmPivot.rotation.z, 0.38, animBlend);
      this.rightArmPivot.rotation.z = THREE.MathUtils.lerp(this.rightArmPivot.rotation.z, -0.38, animBlend);
    } else if (this.windupTimer > 0) {
      this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, -2.1, animBlend);
      this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, -0.7, animBlend);
      this.leftArmPivot.rotation.z = 0;
      this.rightArmPivot.rotation.z = 0;
    } else if (speed > 0.3) {
      const swing = Math.sin(this._animTime) * 0.65;
      this.leftLegPivot.rotation.x = swing;
      this.rightLegPivot.rotation.x = -swing;
      this.leftArmPivot.rotation.x = -swing * 0.8;
      this.rightArmPivot.rotation.x = swing * 0.8;
      this.leftArmPivot.rotation.z = 0;
      this.rightArmPivot.rotation.z = 0;
    } else {
      const idleBob = Math.sin(this._animTime) * 0.05;
      this.leftLegPivot.rotation.x = THREE.MathUtils.lerp(this.leftLegPivot.rotation.x, 0, animBlend);
      this.rightLegPivot.rotation.x = THREE.MathUtils.lerp(this.rightLegPivot.rotation.x, 0, animBlend);
      this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, -0.15 + idleBob, animBlend);
      this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, -0.15 - idleBob, animBlend);
      this.leftArmPivot.rotation.z = 0;
      this.rightArmPivot.rotation.z = 0;
    }
  }
}
