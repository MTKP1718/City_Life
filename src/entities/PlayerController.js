import * as THREE from 'three';
import { buildRealisticCharacter } from './CharacterMeshBuilder.js';
import { WeaponManager } from '../combat/WeaponManager.js';
import { WEAPON_SLOT_ORDER } from '../combat/WeaponCatalog.js';
import { buildWeaponMesh } from '../combat/WeaponModelFactory.js';

/**
 * Third-person player character with articulated elbow/knee rig, smooth
 * camera-relative locomotion, coyote-time jumping, swept ground collision,
 * procedural Idle/Walk/Run/Jump/Land & Stage 8 combat/weapon animations, and vehicle mounting.
 */
export class PlayerController {
  constructor(scene, collisionSystem, onInteractFeedback) {
    this.scene = scene;
    this.collisionSystem = collisionSystem;
    this.onInteractFeedback = onInteractFeedback;
    this.combatManager = null;
    this.cameraController = null;
    this.onCombatFeedback = null;

    this.spawnPosition = new THREE.Vector3(0, 0.14, 7.1);
    this.position = this.spawnPosition.clone();
    this.velocity = new THREE.Vector3();

    this.radius = 0.38;
    this.height = 1.8;

    this.walkSpeed = 5.2;
    this.sprintSpeed = 9.2;
    this.acceleration = 18.0;
    this.deceleration = 15.0;
    this.airControl = 0.42;
    this.turnRate = 10.5;
    this.gravity = -24.0;
    this.jumpSpeed = 8.8;

    this.isGrounded = true;
    this.isSwimming = false;
    this.swimBobTime = 0;
    this._swimReenterCooldown = 0;
    this.coyoteTimer = 0.1;
    this.jumpBufferTimer = 0;
    this._exitJumpCooldown = 0;
    this.landingTimer = 0;
    this.landingStrength = 0;
    this.peakFallSpeed = 0;

    this.facingYaw = Math.PI;
    this.animTime = 0;
    this.moveSpeed = 0;

    this.health = 100;
    this.maxHealth = 100;
    this.stamina = 100;
    this.maxStamina = 100;
    this.statusText = 'Idle';
    this.currentZone = 'OAKWOOD · MAPLE AVE';

    // Stage 8 Combat & Weapon State
    this.weaponManager = new WeaponManager();
    this.weaponMeshes = {};
    this.weaponMuzzles = {};
    this.combatAction = null; // null | 'attack' | 'heavy' | 'kick' | 'dodge' | 'fire' | 'reload' | 'defeated'
    this.combatActionTimer = 0;
    this.combatActionDuration = 0;
    this.comboStep = 0;
    this.comboWindowTimer = 0;
    this._pendingStrikeSpec = null;
    this._dodgeDir = new THREE.Vector3();
    this.dodgeCooldown = 0;
    this.invulnTimer = 0;
    this.isBlocking = false;
    this.isAiming = false;
    this.firePoseTimer = 0;
    this.combatEngagedTimer = 0;
    this.damageFlashTimer = 0;
    this.timeSinceDamage = 10;
    this.defeatTimer = 0;
    this._lastCameraYaw = 0;
    this._aimOriginTmp = new THREE.Vector3();
    this._aimDirTmp = new THREE.Vector3();
    this._muzzleTmp = new THREE.Vector3();

    this.currentVehicle = null;
    this.nearbyInteractable = null;

    this._moveDir = new THREE.Vector3();
    this._forward = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._targetHorizontalVel = new THREE.Vector3();

    const rig = buildRealisticCharacter();
    this.visualPivot = rig.visualPivot;
    this.torsoGroup = rig.torsoGroup;
    this.torsoBaseY = rig.torsoBaseY;
    this.headGroup = rig.headGroup;
    this.leftArmPivot = rig.leftArmPivot;
    this.leftElbowPivot = rig.leftElbowPivot;
    this.rightArmPivot = rig.rightArmPivot;
    this.rightElbowPivot = rig.rightElbowPivot;
    this.leftLegPivot = rig.leftLegPivot;
    this.leftKneePivot = rig.leftKneePivot;
    this.rightLegPivot = rig.rightLegPivot;
    this.rightKneePivot = rig.rightKneePivot;

    this.rightHandMount = new THREE.Group();
    this.rightHandMount.position.set(0, -0.285, 0.012);
    this.rightElbowPivot.add(this.rightHandMount);
    this._initWeaponMeshes();

    this.seatbeltMesh = null;
    this.bikeHelmetGroup = null;
    this.pilotHeadsetGroup = null;
    this._initVehicleAccessories();

    this.mesh = rig.root;
    this.mesh.position.copy(this.position);
    this.scene.add(this.mesh);
  }

  attachCombatSystem(combatManager, cameraController = null, onCombatFeedback = null) {
    this.combatManager = combatManager;
    this.cameraController = cameraController;
    this.onCombatFeedback = onCombatFeedback;
  }

  _initWeaponMeshes() {
    for (const id of WEAPON_SLOT_ORDER) {
      const { root, muzzleAnchor } = buildWeaponMesh(id);
      if (id === 'shock_baton') {
        // Shaft extends forward out of fist (+Z thumb side) for clean swings
        root.rotation.x = Math.PI * 0.52;
        root.position.set(0, 0.015, 0.015);
      } else {
        // Rotate model (+Z barrel, +Y sights) by +90deg X so barrel aligns with -Y forearm (+Z world when aiming) and sights align with +Z thumb (+Y world up)
        root.rotation.x = Math.PI / 2;
        root.position.set(0, -0.015, -0.025);
      }
      root.visible = false;
      this.rightHandMount.add(root);
      this.weaponMeshes[id] = root;
      this.weaponMuzzles[id] = muzzleAnchor;
    }
  }

  _initVehicleAccessories() {
    // 1. Diagonal car/bus seatbelt strap across chest
    const beltMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.72,
      metalness: 0.15
    });
    this.seatbeltMesh = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.46, 0.022), beltMat);
    this.seatbeltMesh.position.set(0, 0.28, 0.124);
    this.seatbeltMesh.rotation.set(-0.06, 0, -0.62);
    this.seatbeltMesh.visible = false;
    this.torsoGroup.add(this.seatbeltMesh);

    // 2. Motorbike full-face helmet + tinted visor
    const helmetGroup = new THREE.Group();
    const shellMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.22,
      metalness: 0.55
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.55,
      metalness: 0.25
    });
    const visorMat = new THREE.MeshStandardMaterial({
      color: 0x0b1320,
      roughness: 0.08,
      metalness: 0.85,
      transparent: true,
      opacity: 0.8,
      side: THREE.DoubleSide
    });
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(0.114, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.68),
      shellMat
    );
    shell.scale.set(0.96, 1.04, 1.12);
    shell.position.set(0, 0.118, -0.004);
    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.105, 0.107, 0.072, 14, 1, true, -Math.PI * 0.42, Math.PI * 0.84),
      visorMat
    );
    visor.position.set(0, 0.11, 0.012);
    const chinRim = new THREE.Mesh(new THREE.TorusGeometry(0.096, 0.012, 6, 16), trimMat);
    chinRim.rotation.x = Math.PI / 2 - 0.12;
    chinRim.position.set(0, 0.068, 0.006);
    helmetGroup.add(shell, visor, chinRim);
    helmetGroup.visible = false;
    this.headGroup.add(helmetGroup);
    this.bikeHelmetGroup = helmetGroup;

    // 3. Aviation pilot headset (headband, earcups, boom mic)
    const headsetGroup = new THREE.Group();
    const headsetMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.45,
      metalness: 0.35
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.3,
      metalness: 0.75
    });
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.0085, 6, 14, Math.PI), headsetMat);
    band.position.set(0, 0.125, -0.004);
    headsetGroup.add(band);
    for (const sx of [-0.084, 0.084]) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.022, 10), headsetMat);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(sx, 0.095, -0.004);
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.025, 10), accentMat);
      ring.rotation.z = Math.PI / 2;
      ring.position.set(sx, 0.095, -0.004);
      headsetGroup.add(cup, ring);
    }
    const micBoom = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.006, 0.092), accentMat);
    micBoom.position.set(0.072, 0.065, 0.045);
    micBoom.rotation.y = 0.28;
    micBoom.rotation.x = 0.16;
    const micFoam = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 6), headsetMat);
    micFoam.position.set(0.046, 0.048, 0.094);
    headsetGroup.add(micBoom, micFoam);
    headsetGroup.visible = false;
    this.headGroup.add(headsetGroup);
    this.pilotHeadsetGroup = headsetGroup;
  }

  _setVehicleAccessories({ seatbelt = false, helmet = false, headset = false } = {}) {
    if (this.seatbeltMesh) this.seatbeltMesh.visible = seatbelt;
    if (this.bikeHelmetGroup) this.bikeHelmetGroup.visible = helmet;
    if (this.pilotHeadsetGroup) this.pilotHeadsetGroup.visible = headset;
  }

  syncEquippedWeaponMesh() {
    const equippedId = this.weaponManager.equippedId;
    for (const id of WEAPON_SLOT_ORDER) {
      if (this.weaponMeshes[id]) {
        this.weaponMeshes[id].visible = id === equippedId;
      }
    }
  }

  getWeaponMuzzleWorldPosition() {
    const activeMuzzle = this.weaponMuzzles[this.weaponManager.equippedId];
    if (activeMuzzle) {
      this.mesh.updateMatrixWorld(true);
      return activeMuzzle.getWorldPosition(this._muzzleTmp).clone();
    }
    return new THREE.Vector3(this.position.x, this.position.y + 1.42, this.position.z);
  }

  getCameraCombatState() {
    const def = this.weaponManager.getEquippedDef();
    return {
      isAiming: this.isAiming && !this.currentVehicle && this.combatAction !== 'defeated',
      aimFov: def.aimFov || 48,
      isBlocking: this.isBlocking
    };
  }

  applyDamage(amount, sourcePos = null) {
    if (this.combatAction === 'defeated' || this.currentVehicle) {
      return { taken: 0, blocked: false, dodged: false };
    }
    if (this.invulnTimer > 0) {
      return { taken: 0, blocked: false, dodged: true };
    }

    const blocked = this.isBlocking;
    const finalDmg = blocked ? Math.max(2, Math.round(amount * 0.25)) : Math.round(amount);
    this.health = Math.max(0, this.health - finalDmg);
    this.damageFlashTimer = blocked ? 0.14 : 0.36;
    this.timeSinceDamage = 0;
    this.combatEngagedTimer = 5.0;

    if (sourcePos) {
      const kx = this.position.x - sourcePos.x;
      const kz = this.position.z - sourcePos.z;
      const len = Math.max(0.01, Math.hypot(kx, kz));
      const kb = blocked ? 1.8 : 4.2;
      this.velocity.x += (kx / len) * kb;
      this.velocity.z += (kz / len) * kb;
    }

    if (this.health <= 0) {
      this._enterDefeatedState();
    }

    this.onCombatFeedback?.({ type: 'damage', taken: finalDmg, blocked });
    return { taken: finalDmg, blocked, dodged: false };
  }

  _enterDefeatedState() {
    this.combatAction = 'defeated';
    this.defeatTimer = 2.6;
    this.isBlocking = false;
    this.isAiming = false;
    this._pendingStrikeSpec = null;
    this.weaponManager.cancelReload();
    this.statusText = 'Defeated';
    this.onInteractFeedback?.('Knocked out! Recovering back on Maple Ave...');
  }

  _respawnFromDefeat() {
    this.combatAction = null;
    this.combatActionTimer = 0;
    this.health = this.maxHealth;
    this.stamina = this.maxStamina;
    this.invulnTimer = 1.5;
    this.damageFlashTimer = 0;
    this.combatEngagedTimer = 0;
    this.position.copy(this.spawnPosition);
    this.velocity.set(0, 0, 0);
    this.isSwimming = false;
    this._swimReenterCooldown = 0;
    this._setVehicleAccessories();
    this._resetJointRotations();
    this.mesh.position.copy(this.position);
    this.mesh.scale.set(1, 1, 1);
    this.syncEquippedWeaponMesh();
    this.statusText = 'Idle';
    this.onInteractFeedback?.('Respawned safely at Maple Avenue.');
  }

  enterVehicle(vehicle) {
    if (this.currentVehicle || this.combatAction === 'defeated') return;
    this.currentVehicle = vehicle;
    vehicle.setOccupied(true);
    this.velocity.set(0, 0, 0);
    this.jumpBufferTimer = 0;
    this.nearbyInteractable = null;
    this.combatAction = null;
    this.combatActionTimer = 0;
    this._pendingStrikeSpec = null;
    this.isBlocking = false;
    this.isAiming = false;
    this.isSwimming = false;
    this._swimReenterCooldown = 0;
    this.weaponManager.cancelReload();
    for (const id of WEAPON_SLOT_ORDER) {
      if (this.weaponMeshes[id]) this.weaponMeshes[id].visible = false;
    }

    if (vehicle.type === 'bike') {
      const bikeAnchor = vehicle.riderAnchor || vehicle.driverAnchor || vehicle.mesh;
      bikeAnchor.add(this.mesh);
      this.mesh.position.set(0, 0.05, 0);
      this.mesh.rotation.set(0, 0, 0);
      this.mesh.scale.set(1, 1, 1);
      this.visualPivot.rotation.set(0, 0, 0);
      this.visualPivot.position.set(0, 0, 0);
      this.torsoGroup.rotation.set(0.28, 0, 0);
      this.headGroup.rotation.set(-0.16, 0, 0);
      this.leftArmPivot.rotation.set(-0.95, 0, -0.18);
      this.rightArmPivot.rotation.set(-0.95, 0, 0.18);
      this.leftElbowPivot.rotation.set(-0.35, 0, 0);
      this.rightElbowPivot.rotation.set(-0.35, 0, 0);
      this.leftLegPivot.rotation.set(-0.85, 0, 0.28);
      this.rightLegPivot.rotation.set(-0.85, 0, -0.28);
      this.leftKneePivot.rotation.set(0.95, 0, 0);
      this.rightKneePivot.rotation.set(0.95, 0, 0);
      this._setVehicleAccessories({ helmet: true });
    } else if (vehicle.type === 'helicopter') {
      const heliAnchor = vehicle.pilotAnchor || vehicle.driverAnchor || vehicle.riderAnchor;
      if (heliAnchor) {
        heliAnchor.add(this.mesh);
        this.mesh.position.set(0, 0, 0);
      } else {
        vehicle.mesh.add(this.mesh);
        this.mesh.position.set(0.32, 0.35, 0.55);
      }
      this.mesh.rotation.set(0, 0, 0);
      this.mesh.scale.set(1, 1, 1);
      this.visualPivot.rotation.set(0, 0, 0);
      this.visualPivot.position.set(0, 0, 0);
      this.torsoGroup.rotation.set(-0.1, 0, 0);
      this.headGroup.rotation.set(0.08, 0, 0);
      this.leftArmPivot.rotation.set(-0.72, 0, 0.12);
      this.leftElbowPivot.rotation.set(-0.62, 0, 0);
      this.rightArmPivot.rotation.set(-0.98, 0, 0.16);
      this.rightElbowPivot.rotation.set(-0.58, 0, 0);
      this.leftLegPivot.rotation.set(-1.32, 0, 0.08);
      this.rightLegPivot.rotation.set(-1.32, 0, -0.08);
      this.leftKneePivot.rotation.set(1.36, 0, 0);
      this.rightKneePivot.rotation.set(1.36, 0, 0);
      this._setVehicleAccessories({ headset: true });
    } else if (vehicle.type === 'airplane') {
      const planeAnchor = vehicle.pilotAnchor || vehicle.driverAnchor || vehicle.riderAnchor;
      if (planeAnchor) {
        planeAnchor.add(this.mesh);
        this.mesh.position.set(0, -0.06, 0);
        this.mesh.scale.setScalar(0.86);
      } else {
        vehicle.mesh.add(this.mesh);
        this.mesh.position.set(0.32, 1.35, 5.2);
        this.mesh.scale.setScalar(0.86);
      }
      this.mesh.rotation.set(0, 0, 0);
      this.visualPivot.rotation.set(0, 0, 0);
      this.visualPivot.position.set(0, 0, 0);
      this.torsoGroup.rotation.set(-0.12, 0, 0);
      this.headGroup.rotation.set(0.1, 0, 0);
      this.leftArmPivot.rotation.set(-1.02, 0, -0.16);
      this.rightArmPivot.rotation.set(-1.02, 0, 0.16);
      this.leftElbowPivot.rotation.set(-0.52, 0, 0);
      this.rightElbowPivot.rotation.set(-0.52, 0, 0);
      this.leftLegPivot.rotation.set(-1.32, 0, 0.04);
      this.rightLegPivot.rotation.set(-1.32, 0, -0.04);
      this.leftKneePivot.rotation.set(1.38, 0, 0);
      this.rightKneePivot.rotation.set(1.38, 0, 0);
      this._setVehicleAccessories({ headset: true });
    } else if (vehicle.type === 'ship') {
      const helmAnchor = vehicle.helmAnchor || vehicle.driverAnchor || vehicle.riderAnchor;
      if (helmAnchor) {
        helmAnchor.add(this.mesh);
        this.mesh.position.set(0, 0, 0);
      } else {
        vehicle.mesh.add(this.mesh);
        this.mesh.position.set(0, 3.0, 2.0);
      }
      this.mesh.rotation.set(0, 0, 0);
      this.mesh.scale.set(1, 1, 1);
      this.visualPivot.rotation.set(0, 0, 0);
      this.visualPivot.position.set(0, 0, 0);
      this.torsoGroup.rotation.set(0.06, 0, 0);
      this.headGroup.rotation.set(-0.04, 0, 0);
      this.leftArmPivot.rotation.set(-1.12, 0, -0.16);
      this.rightArmPivot.rotation.set(-1.12, 0, 0.16);
      this.leftElbowPivot.rotation.set(-0.48, 0, 0);
      this.rightElbowPivot.rotation.set(-0.48, 0, 0);
      this.leftLegPivot.rotation.set(-0.04, 0, 0.08);
      this.rightLegPivot.rotation.set(0.04, 0, -0.08);
      this.leftKneePivot.rotation.set(0.08, 0, 0);
      this.rightKneePivot.rotation.set(0.08, 0, 0);
      this._setVehicleAccessories({});
    } else if (vehicle.variant === 'bus' || vehicle.type === 'bus') {
      if (vehicle.driverAnchor) {
        vehicle.driverAnchor.add(this.mesh);
        this.mesh.position.set(0, -0.08, 0);
        this.mesh.scale.setScalar(0.84);
      } else {
        vehicle.mesh.add(this.mesh);
        this.mesh.position.set(0.7, 0.5, 3.4);
        this.mesh.scale.setScalar(0.84);
      }
      this.mesh.rotation.set(0, 0, 0);
      this.visualPivot.rotation.set(0, 0, 0);
      this.visualPivot.position.set(0, 0, 0);
      this.torsoGroup.rotation.set(-0.08, 0, 0);
      this.headGroup.rotation.set(0.06, 0, 0);
      this.leftArmPivot.rotation.set(-1.08, 0, -0.16);
      this.rightArmPivot.rotation.set(-1.08, 0, 0.16);
      this.leftElbowPivot.rotation.set(-0.52, 0, 0);
      this.rightElbowPivot.rotation.set(-0.52, 0, 0);
      this.leftLegPivot.rotation.set(-1.32, 0, 0);
      this.rightLegPivot.rotation.set(-1.32, 0, 0);
      this.leftKneePivot.rotation.set(1.38, 0, 0);
      this.rightKneePivot.rotation.set(1.38, 0, 0);
      this._setVehicleAccessories({ seatbelt: true });
    } else {
      if (vehicle.driverAnchor) {
        vehicle.driverAnchor.add(this.mesh);
        this.mesh.position.set(0, -0.22, 0);
        this.mesh.scale.setScalar(0.74);
      } else {
        vehicle.mesh.add(this.mesh);
        this.mesh.position.set(0.4, 0.22, 0.15);
        this.mesh.scale.setScalar(0.74);
      }
      this.mesh.rotation.set(0, 0, 0);
      this.visualPivot.rotation.set(0, 0, 0);
      this.visualPivot.position.set(0, 0, 0);
      this.torsoGroup.rotation.set(-0.16, 0, 0);
      this.headGroup.rotation.set(0.14, 0, 0);
      this.leftArmPivot.rotation.set(-1.05, 0, -0.18);
      this.rightArmPivot.rotation.set(-1.05, 0, 0.18);
      this.leftElbowPivot.rotation.set(-0.55, 0, 0);
      this.rightElbowPivot.rotation.set(-0.55, 0, 0);
      this.leftLegPivot.rotation.set(-1.35, 0, 0);
      this.rightLegPivot.rotation.set(-1.35, 0, 0);
      this.leftKneePivot.rotation.set(1.42, 0, 0);
      this.rightKneePivot.rotation.set(1.42, 0, 0);
      this._setVehicleAccessories({ seatbelt: true });
    }
    this.mesh.visible = true;
  }

  exitVehicle() {
    if (!this.currentVehicle) return;
    const vehicle = this.currentVehicle;
    const exitPos = vehicle.getExitPosition();

    vehicle.setOccupied(false);
    this.currentVehicle = null;

    this.scene.add(this.mesh);
    this.mesh.visible = true;
    this.mesh.rotation.set(0, 0, 0);
    this.mesh.scale.set(1, 1, 1);
    this.isBlocking = false;
    this.isAiming = false;
    this.combatAction = null;
    this.combatActionTimer = 0;
    this.firePoseTimer = 0;
    this._pendingStrikeSpec = null;
    this.isSwimming = false;
    this._swimReenterCooldown = 0;
    this._setVehicleAccessories();
    this._resetJointRotations();

    this.position.copy(exitPos);
    this.velocity.set(0, 0, 0);
    this.isGrounded = true;
    this.coyoteTimer = 0.1;
    this.jumpBufferTimer = 0;
    this._exitJumpCooldown = 0.25;
    this.peakFallSpeed = 0;
    this.facingYaw = vehicle.yaw;
    this.statusText = 'Idle';
    this.mesh.position.copy(this.position);
    this.syncEquippedWeaponMesh();

    this.onInteractFeedback?.(`Exited ${vehicle.modelName}.`);
  }

  _resetJointRotations() {
    this.visualPivot.rotation.set(0, 0, 0);
    this.visualPivot.position.set(0, 0, 0);
    this.torsoGroup.rotation.set(0, 0, 0);
    this.torsoGroup.position.set(0, this.torsoBaseY, 0);
    this.headGroup.rotation.set(0, 0, 0);
    this.leftArmPivot.rotation.set(0, 0, 0);
    this.rightArmPivot.rotation.set(0, 0, 0);
    this.leftElbowPivot.rotation.set(0, 0, 0);
    this.rightElbowPivot.rotation.set(0, 0, 0);
    this.leftLegPivot.rotation.set(0, 0, 0);
    this.rightLegPivot.rotation.set(0, 0, 0);
    this.leftKneePivot.rotation.set(0, 0, 0);
    this.rightKneePivot.rotation.set(0, 0, 0);
  }

  teleportTo(x, y, z, message) {
    if (this.currentVehicle) {
      this.exitVehicle();
    }
    this.position.set(x, y, z);
    this.velocity.set(0, 0, 0);
    this.isGrounded = true;
    this.isBlocking = false;
    this.isAiming = false;
    this.combatAction = null;
    this.combatActionTimer = 0;
    this.firePoseTimer = 0;
    this._pendingStrikeSpec = null;
    this.isSwimming = false;
    this._swimReenterCooldown = 0;
    this.landingTimer = 0;
    this._setVehicleAccessories();
    this._resetJointRotations();
    this.mesh.scale.set(1, 1, 1);
    this.mesh.position.copy(this.position);
    this.syncEquippedWeaponMesh();
    if (message) {
      this.onInteractFeedback?.(message);
    }
  }

  resetPosition() {
    if (this.currentVehicle) {
      this.exitVehicle();
    }
    this.position.copy(this.spawnPosition);
    this.velocity.set(0, 0, 0);
    this.facingYaw = Math.PI;
    this.health = this.maxHealth;
    this.stamina = this.maxStamina;
    this.isBlocking = false;
    this.isAiming = false;
    this.combatAction = null;
    this.combatActionTimer = 0;
    this.firePoseTimer = 0;
    this._pendingStrikeSpec = null;
    this.isSwimming = false;
    this._swimReenterCooldown = 0;
    this.landingTimer = 0;
    this._setVehicleAccessories();
    this._resetJointRotations();
    this.mesh.scale.set(1, 1, 1);
    this.mesh.position.copy(this.position);
    this.syncEquippedWeaponMesh();
  }

  update(dt, input, cameraYaw) {
    this._lastCameraYaw = cameraYaw;
    this.weaponManager.update(dt);
    this.damageFlashTimer = Math.max(0, this.damageFlashTimer - dt);
    this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    this.firePoseTimer = Math.max(0, this.firePoseTimer - dt);
    this.combatEngagedTimer = Math.max(0, this.combatEngagedTimer - dt);
    this.comboWindowTimer = Math.max(0, this.comboWindowTimer - dt);
    this._swimReenterCooldown = Math.max(0, this._swimReenterCooldown - dt);

    if (this.currentVehicle) {
      input.setInVehicleMode?.(true);
      input.setVirtualAim?.(false);
      // Drain Space/combat presses cleanly while driving so handbraking never buffers combat actions
      input.consumeJump();
      input.consumePrimaryAttack();
      input.consumeMeleeStrike();
      input.consumeDodge();
      input.consumeReload();
      if (input.consumeInteract()) {
        input.setInVehicleMode?.(false);
        input.setVirtualAim?.(false);
        this.exitVehicle();
        return;
      }

      this.position.copy(this.currentVehicle.position);
      this.facingYaw = this.currentVehicle.yaw;
      this.moveSpeed = Math.abs(this.currentVehicle.speed || 0);
      this.stamina = Math.min(this.maxStamina, this.stamina + 20 * dt);
      const vType = this.currentVehicle.type;
      const vVar = this.currentVehicle.variant;
      if (vType === 'helicopter') {
        this.statusText = 'Flying · Helicopter';
      } else if (vType === 'airplane') {
        this.statusText = 'Flying · Airplane';
      } else if (vType === 'ship') {
        this.statusText = 'Sailing · Ship';
      } else if (vType === 'bike') {
        this.statusText = 'Riding · Motorbike';
      } else if (vType === 'bus' || vVar === 'bus') {
        this.statusText = 'Driving · Metro Bus';
      } else {
        this.statusText = 'Driving · Vehicle';
      }
      this.currentZone = this.collisionSystem.getZoneLabel(this.position);
      this.nearbyInteractable = null;
      return;
    }

    // Handle Defeated knockdown & respawn timer
    input.setInVehicleMode?.(false);
    if (this.combatAction === 'defeated') {
      this.defeatTimer -= dt;
      this.velocity.x *= 0.85;
      this.velocity.z *= 0.85;
      this._updateAnimation(dt, false);
      if (this.defeatTimer <= 0) {
        this._respawnFromDefeat();
      }
      return;
    }

    // Out-of-combat passive health regeneration after 6 seconds safe
    this.timeSinceDamage += dt;
    if (this.timeSinceDamage > 6.0 && this.health > 0 && this.health < this.maxHealth) {
      this.health = Math.min(this.maxHealth, this.health + 4.5 * dt);
    }

    // Weapon selection (1/2/3/4/0, Q holster, mobile cycle)
    const slotReq = input.consumeWeaponSlot?.();
    if (!this.isSwimming && slotReq !== null && slotReq !== undefined) {
      const res = this.weaponManager.selectSlot(slotReq);
      if (res.changed) {
        this.syncEquippedWeaponMesh();
        const eqDef = this.weaponManager.getEquippedDef();
        this.onInteractFeedback?.(
          eqDef.id === 'unarmed' ? 'Holstered weapon (Unarmed).' : `Equipped ${eqDef.name}.`
        );
      } else if (res.missing && res.weaponDef) {
        this.onInteractFeedback?.(`Find the ${res.weaponDef.name} pickup first!`);
      }
    }
    if (!this.isSwimming && input.consumeHolster?.()) {
      if (this.weaponManager.equippedId === 'unarmed' && this.weaponManager.hasWeapon(this.weaponManager.lastWeaponId)) {
        this.weaponManager.equip(this.weaponManager.lastWeaponId);
        this.syncEquippedWeaponMesh();
        this.onInteractFeedback?.(`Equipped ${this.weaponManager.getEquippedDef().name}.`);
      } else {
        this.weaponManager.unequip();
        this.syncEquippedWeaponMesh();
        this.onInteractFeedback?.('Holstered weapon (Unarmed).');
      }
    }
    if (!this.isSwimming && input.consumeCycleWeapon?.()) {
      const nextId = this.weaponManager.cycleWeapon(1);
      this.syncEquippedWeaponMesh();
      this.onInteractFeedback?.(`Selected: ${this.weaponManager.getEquippedDef().name}`);
      void nextId;
    }

    // Reload input [R]
    if (input.consumeReload?.()) {
      if (!this.isSwimming && this.combatAction !== 'dodge' && this.weaponManager.startReload()) {
        this.combatAction = 'reload';
        this.combatActionDuration = this.weaponManager.reloadDuration;
        this.combatActionTimer = this.weaponManager.reloadDuration;
        this.combatManager?.combatAudio?.playReload();
      }
    }

    // 1. Unified directional input relative to camera yaw (keyboard + virtual joystick)
    const { x: inputRight, y: inputForward, magnitude } = input.getMovementAxis();

    this._forward.set(-Math.sin(cameraYaw), 0, -Math.cos(cameraYaw)).normalize();
    this._right.set(Math.cos(cameraYaw), 0, -Math.sin(cameraYaw)).normalize();

    this._moveDir
      .set(0, 0, 0)
      .addScaledVector(this._forward, inputForward)
      .addScaledVector(this._right, inputRight);

    const isMoving = magnitude > 0.01 && this._moveDir.lengthSq() > 0.0001;
    if (isMoving) {
      this._moveDir.normalize();
    }

    const waterZone = this.collisionSystem.getWaterZoneAt?.(this.position.x, this.position.z) || null;
    const eqDef = this.weaponManager.getEquippedDef();
    const holdAimOrBlock = Boolean(input.isAimOrBlockHeld?.());
    const busyAction =
      this.combatAction === 'attack' ||
      this.combatAction === 'heavy' ||
      this.combatAction === 'kick' ||
      this.combatAction === 'dodge';

    this.isAiming = !this.isSwimming && eqDef.isRanged && holdAimOrBlock && this.combatAction !== 'dodge';
    this.isBlocking = !this.isSwimming && !eqDef.isRanged && holdAimOrBlock && this.isGrounded && !busyAction;

    // 2. Active Combat Action Timers & Delayed Hit Peak
    if (this.combatAction && this.combatAction !== 'defeated') {
      this.combatActionTimer -= dt;
      if (this._pendingStrikeSpec && this.combatActionTimer <= this.combatActionDuration * 0.62) {
        const spec = this._pendingStrikeSpec;
        this._pendingStrikeSpec = null;
        this.combatManager?.performMeleeAttack(this, spec);
      }
      if (this.combatAction === 'reload' && !this.weaponManager.isReloading) {
        this.combatAction = null;
        this.combatActionTimer = 0;
      } else if (this.combatActionTimer <= 0) {
        this.combatAction = null;
        this.combatActionTimer = 0;
      }
    }

    // 3. Dodge Trigger (dedicated Dodge button OR Space while aiming/blocking/combat-engaged) & Swim Space
    const wantsDedicatedDodge = Boolean(input.consumeDodge?.());
    const jumpPressed = input.consumeJump();
    const pressedPrimary = Boolean(input.consumePrimaryAttack?.());
    const heldPrimary = Boolean(input.isPrimaryAttackHeld?.()) && eqDef.id === 'stun_carbine';
    const pressedMelee = Boolean(input.consumeMeleeStrike?.());
    const wantsSprint = input.isSprinting();

    if (this.isSwimming) {
      if (jumpPressed) {
        const dirX = isMoving ? this._moveDir.x : Math.sin(this.facingYaw);
        const dirZ = isMoving ? this._moveDir.z : Math.cos(this.facingYaw);
        const probeX = this.position.x + dirX * 1.15;
        const probeZ = this.position.z + dirZ * 1.15;
        const probeWz = this.collisionSystem.getWaterZoneAt?.(probeX, probeZ) || null;
        const probeGroundY = this.collisionSystem.getGroundHeightAt(probeX, probeZ, this.position.y + 2.5);
        const nearShoreOrDock =
          !probeWz ||
          probeGroundY >= (waterZone ? waterZone.waterY : -0.35) - 0.55 ||
          (waterZone && this.position.y >= waterZone.waterY - 1.25 && probeGroundY > this.position.y + 0.15);

        if (nearShoreOrDock) {
          this.velocity.y = 7.8;
          this.velocity.x += dirX * 1.8;
          this.velocity.z += dirZ * 1.8;
          this.isSwimming = false;
          this.isGrounded = false;
          this._swimReenterCooldown = 0.35;
          this.syncEquippedWeaponMesh();
        } else {
          this.velocity.y = Math.max(this.velocity.y, 3.2);
        }
      }
    } else {
      const combatSpaceDodge =
        jumpPressed && (this.isAiming || this.isBlocking || this.combatEngagedTimer > 0) && isMoving;

      if ((wantsDedicatedDodge || combatSpaceDodge) && this.isGrounded && !this.combatAction && this.dodgeCooldown <= 0 && this.stamina >= 18) {
        this._startDodge(isMoving ? this._moveDir : this._forward);
      } else if (jumpPressed && !combatSpaceDodge) {
        // Standard jump when not dodging in combat
        if (this._exitJumpCooldown <= 0) {
          this.jumpBufferTimer = 0.12;
        }
      }

      // 4. Primary Attack / Fire / Contextual Melee [LMB / F]
      if (pressedMelee) {
        // F always triggers melee/kick strike (or heavy strike if sprinting/combo)
        this._tryTriggerMelee(eqDef, wantsSprint || this.comboStep === 2);
      } else if (pressedPrimary || heldPrimary) {
        if (eqDef.isRanged) {
          this._tryFireRanged(eqDef);
        } else if (pressedPrimary) {
          this._tryTriggerMelee(eqDef, wantsSprint);
        }
      }
    }

    // 5. Sprint / Fast Swim, Stamina & Movement Speed
    let isSprinting = false;
    if (this.isSwimming) {
      const isFastSwim = isMoving && wantsSprint && this.stamina > 2;
      isSprinting = isFastSwim;
      if (isFastSwim) {
        this.stamina = Math.max(0, this.stamina - 10 * dt);
      } else {
        this.stamina = Math.min(this.maxStamina, this.stamina + (isMoving ? 8 : 14) * dt);
      }
      const swimTargetSpeed = isMoving
        ? this.walkSpeed * (isFastSwim ? 1.15 : 0.72) * magnitude
        : 0;
      this._targetHorizontalVel.copy(this._moveDir).multiplyScalar(swimTargetSpeed);
      const swimBlend = 1 - Math.exp(-(isMoving ? 7.5 : 5.5) * dt);
      this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, this._targetHorizontalVel.x, swimBlend);
      this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, this._targetHorizontalVel.z, swimBlend);
    } else {
      const canSprint = !this.isBlocking && !this.isAiming && this.combatAction !== 'attack' && this.combatAction !== 'heavy' && this.combatAction !== 'kick' && this.combatAction !== 'dodge';
      isSprinting = isMoving && wantsSprint && canSprint && this.stamina > 2;

      if (isSprinting) {
        this.stamina = Math.max(0, this.stamina - 22 * dt);
      } else {
        const regenRate = this.combatAction === 'dodge' ? 0 : isMoving ? 10 : 18;
        this.stamina = Math.min(this.maxStamina, this.stamina + regenRate * dt);
      }

      if (this.combatAction === 'dodge') {
        this.velocity.x = this._dodgeDir.x * 10.6;
        this.velocity.z = this._dodgeDir.z * 10.6;
      } else {
        let speedMult = 1.0;
        if (this.isBlocking) speedMult = 0.48;
        else if (this.isAiming) speedMult = 0.62;
        else if (this.combatAction === 'attack' || this.combatAction === 'heavy' || this.combatAction === 'kick') {
          speedMult = 0.35;
        }
        const targetSpeed = isMoving
          ? (isSprinting ? this.sprintSpeed : this.walkSpeed) * magnitude * speedMult
          : 0;
        this._targetHorizontalVel.copy(this._moveDir).multiplyScalar(targetSpeed);

        const baseRate = isMoving ? this.acceleration : this.deceleration;
        const effectiveRate = this.isGrounded ? baseRate : baseRate * this.airControl;
        const blend = 1 - Math.exp(-effectiveRate * dt);
        this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, this._targetHorizontalVel.x, blend);
        this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, this._targetHorizontalVel.z, blend);
      }
    }

    // 6. Coyote time & Jump buffer
    if (this.isSwimming) {
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
    } else if (this.isGrounded) {
      this.coyoteTimer = 0.1;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    if (this._exitJumpCooldown > 0) {
      this._exitJumpCooldown = Math.max(0, this._exitJumpCooldown - dt);
      this.jumpBufferTimer = 0;
    } else if (!jumpPressed && !this.isSwimming) {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    if (!this.isSwimming && this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      this.velocity.y = this.jumpSpeed;
      this.isGrounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.landingTimer = 0;
      this.peakFallSpeed = 0;
    }

    // 4. Buoyancy / Gravity & sub-stepped collision integration
    const wasGrounded = this.isGrounded;
    if (this.isSwimming && waterZone) {
      const targetFloatY = waterZone.waterY - 1.08;
      const depthError = targetFloatY - this.position.y;
      const buoyancyAccel = depthError * 26.0 - this.velocity.y * 6.5;
      this.velocity.y += buoyancyAccel * dt;
      this.velocity.y = THREE.MathUtils.clamp(this.velocity.y, -8.5, 9.5);
      this.peakFallSpeed = 0;
    } else {
      if (!this.isGrounded && this.velocity.y < 0) {
        this.peakFallSpeed = Math.max(this.peakFallSpeed, -this.velocity.y);
      }

      this.velocity.y += this.gravity * dt;
      this.velocity.y = Math.max(this.velocity.y, -35);
    }

    const stepDist = Math.hypot(this.velocity.x * dt, this.velocity.z * dt);
    const subSteps = Math.max(1, Math.min(4, Math.ceil(stepDist / 0.2)));
    const subDt = dt / subSteps;
    const stepTol = this.isSwimming ? 1.12 : 0.36;

    let finalSupportY = waterZone ? waterZone.bedY : 0;
    for (let s = 0; s < subSteps; s++) {
      const prevY = this.position.y;
      this.position.x += this.velocity.x * subDt;
      this.position.z += this.velocity.z * subDt;
      this.position.y += this.velocity.y * subDt;

      const { supportY } = this.collisionSystem.resolvePlayer(
        this.position,
        this.radius,
        this.height,
        stepTol,
        prevY
      );
      finalSupportY = supportY;

      if (this.position.y <= supportY) {
        this.position.y = supportY;
        if (this.velocity.y < 0) {
          this.velocity.y = 0;
        }
        if (!this.isSwimming) {
          this.isGrounded = true;
        }
      }
    }

    const postWaterZone = this.collisionSystem.getWaterZoneAt?.(this.position.x, this.position.z) || null;
    if (!postWaterZone || finalSupportY >= postWaterZone.waterY - 0.55) {
      if (this.isSwimming) {
        this.isSwimming = false;
        this.syncEquippedWeaponMesh();
        if (this.position.y <= finalSupportY + 0.08 && this.velocity.y <= 0.5) {
          this.isGrounded = true;
        }
      }
    } else if (
      this._swimReenterCooldown <= 0 &&
      postWaterZone.waterY - finalSupportY >= 0.65 &&
      this.position.y <= postWaterZone.waterY - 0.45
    ) {
      if (!this.isSwimming) {
        this.isSwimming = true;
        this.isGrounded = false;
        this.isAiming = false;
        this.isBlocking = false;
        this.combatAction = null;
        this.combatActionTimer = 0;
        this._pendingStrikeSpec = null;
        this.weaponManager.cancelReload();
        for (const id of WEAPON_SLOT_ORDER) {
          if (this.weaponMeshes[id]) this.weaponMeshes[id].visible = false;
        }
      }
    }

    if (this.isSwimming) {
      this.isGrounded = false;
    } else if (this.position.y - finalSupportY > 0.08 && this.velocity.y !== 0) {
      this.isGrounded = false;
    }

    // Safety net: allow descending down to riverbed/seabed when inside a waterZone, else clamp at y = 0
    const minAllowedY = postWaterZone ? postWaterZone.bedY : 0;
    if (this.position.y < minAllowedY) {
      this.position.y = minAllowedY;
      if (this.velocity.y < 0) {
        this.velocity.y = 0;
      }
      if (!this.isSwimming) {
        this.isGrounded = true;
      }
    }

    // Trigger landing recovery animation on touchdown
    if (!wasGrounded && this.isGrounded && this.peakFallSpeed > 3.5) {
      this.landingTimer = 0.24;
      this.landingStrength = THREE.MathUtils.clamp(this.peakFallSpeed / 14, 0.35, 1.0);
      this.peakFallSpeed = 0;
    }
    if (this.landingTimer > 0) {
      this.landingTimer = Math.max(0, this.landingTimer - dt);
    }

    // 5. Smooth character turning: face camera aim direction while aiming/attacking/blocking
    this.moveSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    const shouldFaceCamera =
      this.isAiming ||
      this.firePoseTimer > 0 ||
      this.isBlocking ||
      this.combatAction === 'attack' ||
      this.combatAction === 'heavy' ||
      this.combatAction === 'kick' ||
      this.combatAction === 'fire';

    let targetYaw = null;
    if (shouldFaceCamera) {
      targetYaw = cameraYaw + Math.PI;
    } else if (isMoving && this.moveSpeed > 0.25) {
      targetYaw = Math.atan2(this._moveDir.x, this._moveDir.z);
    }

    if (targetYaw !== null) {
      let deltaYaw = targetYaw - this.facingYaw;
      while (deltaYaw > Math.PI) deltaYaw -= Math.PI * 2;
      while (deltaYaw < -Math.PI) deltaYaw += Math.PI * 2;

      const rate = shouldFaceCamera ? 18.0 : this.turnRate;
      const maxTurnStep = rate * dt;
      const smoothStep = deltaYaw * (1 - Math.exp(-rate * dt));
      this.facingYaw += THREE.MathUtils.clamp(smoothStep, -maxTurnStep, maxTurnStep);
    }

    // 6. Apply transforms & procedural animations
    this.mesh.position.copy(this.position);
    this.visualPivot.rotation.y = this.facingYaw;
    this._updateAnimation(dt, isSprinting);

    // 7. Update HUD status label
    if (this.isSwimming) {
      this.statusText = 'Swimming';
    } else if (this.combatAction === 'dodge') {
      this.statusText = 'Dodging';
    } else if (this.combatAction === 'reload') {
      this.statusText = 'Reloading';
    } else if (this.isBlocking) {
      this.statusText = 'Blocking';
    } else if (this.isAiming) {
      this.statusText = 'Aiming';
    } else if (this.combatAction === 'attack' || this.combatAction === 'heavy' || this.combatAction === 'kick') {
      this.statusText = 'Combat';
    } else if (!this.isGrounded) {
      this.statusText = 'Jumping';
    } else if (isSprinting && this.moveSpeed > 6.2) {
      this.statusText = 'Running';
    } else if (this.moveSpeed > 0.45) {
      this.statusText = 'Walking';
    } else {
      this.statusText = 'Idle';
    }

    this.currentZone = this.collisionSystem.getZoneLabel(this.position);

    // 8. Interactable proximity & trigger
    this.nearbyInteractable = this.collisionSystem.getNearestInteractable(this.position, 3.4);
    if (input.consumeInteract() && this.nearbyInteractable) {
      const message = this.nearbyInteractable.onInteract(this);
      if (message && this.onInteractFeedback) {
        this.onInteractFeedback(message);
      }
    }
  }

  _startDodge(dir) {
    if (this.isSwimming) return;
    this.combatAction = 'dodge';
    this.combatActionDuration = 0.36;
    this.combatActionTimer = 0.36;
    this.dodgeCooldown = 0.68;
    this.invulnTimer = 0.3;
    this.stamina = Math.max(0, this.stamina - 20);
    this._pendingStrikeSpec = null;
    this.weaponManager.cancelReload();
    this._dodgeDir.copy(dir);
    if (this._dodgeDir.lengthSq() < 0.01) {
      this._dodgeDir.set(Math.sin(this.facingYaw), 0, Math.cos(this.facingYaw));
    }
    this._dodgeDir.y = 0;
    this._dodgeDir.normalize();
    this.combatEngagedTimer = 5.0;
    this.combatManager?.combatAudio?.playDodge();
  }

  _tryTriggerMelee(eqDef, forceHeavyOrKick = false) {
    if (this.isSwimming || !this.isGrounded || this.isBlocking || this.combatAction === 'dodge' || this.combatAction === 'attack' || this.combatAction === 'heavy' || this.combatAction === 'kick' || this.combatAction === 'reload') {
      return false;
    }
    if (this.weaponManager.cooldownTimer > 0) return false;

    const meleeDef = eqDef.isRanged ? this.weaponManager.getEquippedDef() : eqDef;
    const isHeavy = forceHeavyOrKick || this.comboStep === 2;
    const isKick = forceHeavyOrKick && eqDef.id === 'unarmed' && this.comboStep >= 1;

    this.facingYaw = this._lastCameraYaw + Math.PI;
    const lungeX = Math.sin(this.facingYaw) * (isHeavy ? 3.2 : 1.9);
    const lungeZ = Math.cos(this.facingYaw) * (isHeavy ? 3.2 : 1.9);
    this.velocity.x += lungeX;
    this.velocity.z += lungeZ;

    const kind = isKick ? 'kick' : isHeavy ? 'heavy' : 'punch';
    const dur = kind === 'heavy' ? 0.46 : kind === 'kick' ? 0.42 : 0.32;
    this.combatAction = kind === 'punch' ? 'attack' : kind;
    this.combatActionDuration = dur;
    this.combatActionTimer = dur;
    this.comboWindowTimer = 0.95;
    this.comboStep = (this.comboStep + 1) % 3;
    this.combatEngagedTimer = 5.5;

    if (!eqDef.isRanged) {
      this.weaponManager.consumePrimaryAction(isHeavy);
    } else {
      this.weaponManager.cooldownTimer = 0.42;
    }

    const baseDamage = eqDef.isRanged ? 18 : isHeavy ? meleeDef.heavyDamage : meleeDef.damage + this.comboStep * 2;
    this._pendingStrikeSpec = {
      kind,
      damage: baseDamage,
      range: eqDef.isRanged ? 2.15 : meleeDef.range,
      knockback: meleeDef.knockback || 3.8
    };
    return true;
  }

  _tryFireRanged(eqDef) {
    if (this.isSwimming || this.combatAction === 'dodge' || this.combatAction === 'attack' || this.combatAction === 'heavy' || this.combatAction === 'kick') {
      return false;
    }
    if (!this.weaponManager.canAttack()) {
      if (this.weaponManager.needsAutoReload()) {
        if (this.weaponManager.startReload()) {
          this.combatAction = 'reload';
          this.combatActionDuration = this.weaponManager.reloadDuration;
          this.combatActionTimer = this.weaponManager.reloadDuration;
          this.combatManager?.combatAudio?.playReload();
        }
      }
      return false;
    }

    if (!this.weaponManager.consumePrimaryAction(false)) return false;

    this.facingYaw = this._lastCameraYaw + Math.PI;
    this.combatAction = 'fire';
    this.combatActionDuration = Math.min(0.18, eqDef.cooldown);
    this.combatActionTimer = this.combatActionDuration;
    this.firePoseTimer = 0.55;
    this.combatEngagedTimer = 6.0;

    if (this.cameraController) {
      this.cameraController.getAimRay(this._aimOriginTmp, this._aimDirTmp);
      this.cameraController.addRecoilImpulse(eqDef.id === 'stun_carbine' ? 0.011 : 0.017);
    } else {
      this._aimOriginTmp.set(this.position.x, this.position.y + 1.5, this.position.z);
      this._aimDirTmp.set(Math.sin(this.facingYaw), 0, Math.cos(this.facingYaw));
    }

    this.combatManager?.fireRangedWeapon(this, eqDef, this._aimOriginTmp, this._aimDirTmp);
    return true;
  }

  _updateAnimation(dt, isSprinting) {
    const smooth = 1 - Math.exp(-14 * dt);

    // 0. Stage 8 Defeated / Combat / Weapon Overlay Poses
    if (this.combatAction === 'defeated') {
      this.visualPivot.rotation.x = THREE.MathUtils.lerp(this.visualPivot.rotation.x, -Math.PI * 0.48, smooth);
      this.visualPivot.position.y = THREE.MathUtils.lerp(this.visualPivot.position.y, 0.14, smooth);
      return;
    }
    this.visualPivot.rotation.x = THREE.MathUtils.lerp(this.visualPivot.rotation.x, 0, smooth);

    if (this.combatAction === 'dodge') {
      const p = 1 - this.combatActionTimer / Math.max(0.05, this.combatActionDuration);
      this.torsoGroup.rotation.x = THREE.MathUtils.lerp(this.torsoGroup.rotation.x, 0.58 * Math.sin(p * Math.PI), smooth * 1.4);
      this.leftKneePivot.rotation.x = THREE.MathUtils.lerp(this.leftKneePivot.rotation.x, 0.9, smooth);
      this.rightKneePivot.rotation.x = THREE.MathUtils.lerp(this.rightKneePivot.rotation.x, 0.9, smooth);
      this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, -0.75, smooth);
      this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, -0.75, smooth);
      this.visualPivot.position.y = THREE.MathUtils.lerp(this.visualPivot.position.y, -0.18 * Math.sin(p * Math.PI), smooth);
      return;
    }

    if (this.combatAction === 'attack' || this.combatAction === 'heavy') {
      const p = 1 - this.combatActionTimer / Math.max(0.05, this.combatActionDuration);
      const thrust = Math.sin(p * Math.PI);
      const useLeft = this.comboStep % 2 === 1 && this.weaponManager.equippedId === 'unarmed';
      const leadArm = useLeft ? this.leftArmPivot : this.rightArmPivot;
      const leadElbow = useLeft ? this.leftElbowPivot : this.rightElbowPivot;
      const offArm = useLeft ? this.rightArmPivot : this.leftArmPivot;

      leadArm.rotation.x = THREE.MathUtils.lerp(leadArm.rotation.x, -1.65 * thrust - 0.25, smooth * 1.6);
      leadArm.rotation.z = THREE.MathUtils.lerp(leadArm.rotation.z, 0, smooth);
      leadElbow.rotation.x = THREE.MathUtils.lerp(leadElbow.rotation.x, -0.18, smooth * 1.5);
      offArm.rotation.x = THREE.MathUtils.lerp(offArm.rotation.x, -0.75, smooth);
      this.torsoGroup.rotation.y = THREE.MathUtils.lerp(this.torsoGroup.rotation.y, (useLeft ? -0.45 : 0.45) * thrust, smooth * 1.5);
      this.torsoGroup.rotation.x = THREE.MathUtils.lerp(this.torsoGroup.rotation.x, 0.22 * thrust, smooth * 1.5);
      return;
    }

    if (this.combatAction === 'kick') {
      const p = 1 - this.combatActionTimer / Math.max(0.05, this.combatActionDuration);
      const snap = Math.sin(p * Math.PI);
      this.rightLegPivot.rotation.x = THREE.MathUtils.lerp(this.rightLegPivot.rotation.x, -1.35 * snap, smooth * 1.6);
      this.rightKneePivot.rotation.x = THREE.MathUtils.lerp(this.rightKneePivot.rotation.x, 0.25 * (1 - snap), smooth * 1.6);
      this.leftLegPivot.rotation.x = THREE.MathUtils.lerp(this.leftLegPivot.rotation.x, 0.12, smooth);
      this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, -0.65, smooth);
      this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, 0.45, smooth);
      this.torsoGroup.rotation.x = THREE.MathUtils.lerp(this.torsoGroup.rotation.x, -0.22 * snap, smooth * 1.4);
      return;
    }

    // Swimming animation (freestyle/breaststroke arms, flutter-kick legs, gentle bobbing)
    if (this.isSwimming) {
      const swimMoving = this.moveSpeed > 0.35;
      this.swimBobTime += dt * (swimMoving ? 4.8 : 2.3);
      const bobY = Math.sin(this.swimBobTime) * (swimMoving ? 0.045 : 0.06);

      if (swimMoving) {
        const strokeRate = isSprinting ? 7.6 : 5.2;
        this.animTime += dt * strokeRate;
        const phase = this.animTime;
        const kickPhase = phase * 1.85;

        this.torsoGroup.rotation.x = THREE.MathUtils.lerp(this.torsoGroup.rotation.x, 0.88, smooth);
        this.torsoGroup.rotation.y = THREE.MathUtils.lerp(this.torsoGroup.rotation.y, Math.cos(phase) * 0.14, smooth);
        this.torsoGroup.rotation.z = THREE.MathUtils.lerp(this.torsoGroup.rotation.z, Math.sin(phase) * 0.14, smooth);
        this.torsoGroup.position.y = THREE.MathUtils.lerp(this.torsoGroup.position.y, this.torsoBaseY, smooth);
        this.headGroup.rotation.x = THREE.MathUtils.lerp(this.headGroup.rotation.x, -0.68, smooth);

        this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(
          this.leftArmPivot.rotation.x,
          -1.55 + Math.sin(phase) * 1.25,
          smooth
        );
        this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(
          this.rightArmPivot.rotation.x,
          -1.55 + Math.sin(phase + Math.PI) * 1.25,
          smooth
        );
        this.leftArmPivot.rotation.z = THREE.MathUtils.lerp(
          this.leftArmPivot.rotation.z,
          -0.32 - Math.cos(phase) * 0.25,
          smooth
        );
        this.rightArmPivot.rotation.z = THREE.MathUtils.lerp(
          this.rightArmPivot.rotation.z,
          0.32 + Math.cos(phase + Math.PI) * 0.25,
          smooth
        );
        this.leftElbowPivot.rotation.x = THREE.MathUtils.lerp(
          this.leftElbowPivot.rotation.x,
          -0.45 - Math.max(0, Math.cos(phase)) * 0.55,
          smooth
        );
        this.rightElbowPivot.rotation.x = THREE.MathUtils.lerp(
          this.rightElbowPivot.rotation.x,
          -0.45 - Math.max(0, Math.cos(phase + Math.PI)) * 0.55,
          smooth
        );

        this.leftLegPivot.rotation.x = THREE.MathUtils.lerp(
          this.leftLegPivot.rotation.x,
          0.45 + Math.sin(kickPhase) * 0.36,
          smooth
        );
        this.rightLegPivot.rotation.x = THREE.MathUtils.lerp(
          this.rightLegPivot.rotation.x,
          0.45 + Math.sin(kickPhase + Math.PI) * 0.36,
          smooth
        );
        this.leftKneePivot.rotation.x = THREE.MathUtils.lerp(
          this.leftKneePivot.rotation.x,
          0.22 + Math.max(0, -Math.sin(kickPhase)) * 0.32,
          smooth
        );
        this.rightKneePivot.rotation.x = THREE.MathUtils.lerp(
          this.rightKneePivot.rotation.x,
          0.22 + Math.max(0, -Math.sin(kickPhase + Math.PI)) * 0.32,
          smooth
        );
      } else {
        // Treading water (breaststroke scull + gentle flutter kick)
        this.torsoGroup.rotation.x = THREE.MathUtils.lerp(this.torsoGroup.rotation.x, 0.18, smooth);
        this.torsoGroup.rotation.y = THREE.MathUtils.lerp(this.torsoGroup.rotation.y, 0, smooth);
        this.torsoGroup.rotation.z = THREE.MathUtils.lerp(this.torsoGroup.rotation.z, 0, smooth);
        this.torsoGroup.position.y = THREE.MathUtils.lerp(this.torsoGroup.position.y, this.torsoBaseY, smooth);
        this.headGroup.rotation.x = THREE.MathUtils.lerp(this.headGroup.rotation.x, -0.1, smooth);

        const tread = this.swimBobTime;
        this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(
          this.leftArmPivot.rotation.x,
          -0.55 + Math.sin(tread) * 0.22,
          smooth
        );
        this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(
          this.rightArmPivot.rotation.x,
          -0.55 + Math.sin(tread) * 0.22,
          smooth
        );
        this.leftArmPivot.rotation.z = THREE.MathUtils.lerp(
          this.leftArmPivot.rotation.z,
          -0.48 - Math.cos(tread) * 0.26,
          smooth
        );
        this.rightArmPivot.rotation.z = THREE.MathUtils.lerp(
          this.rightArmPivot.rotation.z,
          0.48 + Math.cos(tread) * 0.26,
          smooth
        );
        this.leftElbowPivot.rotation.x = THREE.MathUtils.lerp(this.leftElbowPivot.rotation.x, -0.75, smooth);
        this.rightElbowPivot.rotation.x = THREE.MathUtils.lerp(this.rightElbowPivot.rotation.x, -0.75, smooth);

        this.leftLegPivot.rotation.x = THREE.MathUtils.lerp(
          this.leftLegPivot.rotation.x,
          -0.18 + Math.sin(tread * 1.3) * 0.22,
          smooth
        );
        this.rightLegPivot.rotation.x = THREE.MathUtils.lerp(
          this.rightLegPivot.rotation.x,
          -0.18 - Math.sin(tread * 1.3) * 0.22,
          smooth
        );
        this.leftKneePivot.rotation.x = THREE.MathUtils.lerp(this.leftKneePivot.rotation.x, 0.42, smooth);
        this.rightKneePivot.rotation.x = THREE.MathUtils.lerp(this.rightKneePivot.rotation.x, 0.42, smooth);
      }

      this.visualPivot.position.y = THREE.MathUtils.lerp(this.visualPivot.position.y, bobY, smooth);
      return;
    }

    this.torsoGroup.rotation.z = THREE.MathUtils.lerp(this.torsoGroup.rotation.z, 0, smooth);

    // 1. Jumping / Airborne pose
    if (!this.isGrounded) {
      const rising = this.velocity.y > 0;
      const targetLeftHip = rising ? -0.62 : -0.25;
      const targetRightHip = rising ? 0.25 : -0.45;
      const targetLeftKnee = rising ? 0.85 : 0.4;
      const targetRightKnee = rising ? 0.35 : 0.65;

      this.leftLegPivot.rotation.x = THREE.MathUtils.lerp(this.leftLegPivot.rotation.x, targetLeftHip, smooth);
      this.rightLegPivot.rotation.x = THREE.MathUtils.lerp(this.rightLegPivot.rotation.x, targetRightHip, smooth);
      this.leftKneePivot.rotation.x = THREE.MathUtils.lerp(this.leftKneePivot.rotation.x, targetLeftKnee, smooth);
      this.rightKneePivot.rotation.x = THREE.MathUtils.lerp(this.rightKneePivot.rotation.x, targetRightKnee, smooth);

      this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, rising ? -0.9 : -0.45, smooth);
      this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, rising ? -0.5 : -0.75, smooth);
      this.leftArmPivot.rotation.z = THREE.MathUtils.lerp(this.leftArmPivot.rotation.z, -0.22, smooth);
      this.rightArmPivot.rotation.z = THREE.MathUtils.lerp(this.rightArmPivot.rotation.z, 0.22, smooth);
      this.leftElbowPivot.rotation.x = THREE.MathUtils.lerp(this.leftElbowPivot.rotation.x, -0.55, smooth);
      this.rightElbowPivot.rotation.x = THREE.MathUtils.lerp(this.rightElbowPivot.rotation.x, -0.55, smooth);

      this.torsoGroup.rotation.x = THREE.MathUtils.lerp(this.torsoGroup.rotation.x, rising ? 0.08 : 0.14, smooth);
      this.torsoGroup.rotation.y = THREE.MathUtils.lerp(this.torsoGroup.rotation.y, 0, smooth);
      this.torsoGroup.position.y = THREE.MathUtils.lerp(this.torsoGroup.position.y, this.torsoBaseY, smooth);
      this.visualPivot.position.y = THREE.MathUtils.lerp(this.visualPivot.position.y, 0, smooth);
      return;
    }

    // Landing squash-and-recover additive factor
    let landDip = 0;
    let landKnee = 0;
    let landLean = 0;
    if (this.landingTimer > 0) {
      const t = this.landingTimer / 0.24; // 1 -> 0
      const bell = Math.sin(t * Math.PI);
      landDip = bell * 0.14 * this.landingStrength;
      landKnee = bell * 0.65 * this.landingStrength;
      landLean = bell * 0.22 * this.landingStrength;
    }

    // 2. Walking & Running animations
    if (this.moveSpeed > 0.35) {
      const running = isSprinting && this.moveSpeed > 6.2;
      const speedNorm = THREE.MathUtils.clamp(this.moveSpeed / (running ? this.sprintSpeed : this.walkSpeed), 0.35, 1.25);
      const cycleRate = running ? 13.5 : 9.0;
      this.animTime += dt * cycleRate;

      const phase = this.animTime;
      const hipAmp = (running ? 0.78 : 0.52) * Math.min(1.05, speedNorm);
      const leftHip = Math.sin(phase) * hipAmp;
      const rightHip = Math.sin(phase + Math.PI) * hipAmp;

      // Knees bend primarily when leg swings forward / lifts
      const leftKnee = Math.max(0.06, Math.cos(phase - 0.35) * (running ? 0.95 : 0.55)) + landKnee;
      const rightKnee = Math.max(0.06, Math.cos(phase + Math.PI - 0.35) * (running ? 0.95 : 0.55)) + landKnee;

      const armAmp = (running ? 0.82 : 0.48) * Math.min(1.05, speedNorm);
      const leftShoulder = -Math.sin(phase) * armAmp;
      const rightShoulder = -Math.sin(phase + Math.PI) * armAmp;
      const elbowBend = running ? -1.05 : -0.38;

      this.leftLegPivot.rotation.x = THREE.MathUtils.lerp(this.leftLegPivot.rotation.x, leftHip - landKnee * 0.45, smooth);
      this.rightLegPivot.rotation.x = THREE.MathUtils.lerp(this.rightLegPivot.rotation.x, rightHip - landKnee * 0.45, smooth);
      this.leftKneePivot.rotation.x = THREE.MathUtils.lerp(this.leftKneePivot.rotation.x, leftKnee, smooth);
      this.rightKneePivot.rotation.x = THREE.MathUtils.lerp(this.rightKneePivot.rotation.x, rightKnee, smooth);

      this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, leftShoulder, smooth);
      this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, rightShoulder, smooth);
      this.leftArmPivot.rotation.z = THREE.MathUtils.lerp(this.leftArmPivot.rotation.z, -0.08, smooth);
      this.rightArmPivot.rotation.z = THREE.MathUtils.lerp(this.rightArmPivot.rotation.z, 0.08, smooth);
      this.leftElbowPivot.rotation.x = THREE.MathUtils.lerp(this.leftElbowPivot.rotation.x, elbowBend, smooth);
      this.rightElbowPivot.rotation.x = THREE.MathUtils.lerp(this.rightElbowPivot.rotation.x, elbowBend, smooth);

      // Torso forward lean, subtle counter-twist, and stride bounce
      const targetLean = (running ? 0.2 : 0.06) + landLean;
      const torsoTwist = Math.sin(phase) * (running ? 0.1 : 0.05);
      const bounce = Math.abs(Math.cos(phase)) * (running ? 0.065 : 0.03);

      this.torsoGroup.rotation.x = THREE.MathUtils.lerp(this.torsoGroup.rotation.x, targetLean, smooth);
      this.torsoGroup.rotation.y = THREE.MathUtils.lerp(this.torsoGroup.rotation.y, torsoTwist, smooth);
      this.torsoGroup.position.y = THREE.MathUtils.lerp(this.torsoGroup.position.y, this.torsoBaseY - landDip * 0.5, smooth);
      this.visualPivot.position.y = THREE.MathUtils.lerp(this.visualPivot.position.y, bounce - landDip * 0.5, smooth);
      this.headGroup.rotation.x = THREE.MathUtils.lerp(this.headGroup.rotation.x, -targetLean * 0.45, smooth);
    } else {
      // 3. Idle breathing + Landing recovery
      this.animTime += dt * 2.1;
      const relax = 1 - Math.exp(-10 * dt);
      const breath = Math.sin(this.animTime);

      this.leftLegPivot.rotation.x = THREE.MathUtils.lerp(this.leftLegPivot.rotation.x, -landKnee * 0.45, relax);
      this.rightLegPivot.rotation.x = THREE.MathUtils.lerp(this.rightLegPivot.rotation.x, -landKnee * 0.45, relax);
      this.leftKneePivot.rotation.x = THREE.MathUtils.lerp(this.leftKneePivot.rotation.x, landKnee, relax);
      this.rightKneePivot.rotation.x = THREE.MathUtils.lerp(this.rightKneePivot.rotation.x, landKnee, relax);

      this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, breath * 0.035, relax);
      this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, -breath * 0.035, relax);
      this.leftArmPivot.rotation.z = THREE.MathUtils.lerp(this.leftArmPivot.rotation.z, -0.07 - landDip * 0.8, relax);
      this.rightArmPivot.rotation.z = THREE.MathUtils.lerp(this.rightArmPivot.rotation.z, 0.07 + landDip * 0.8, relax);
      this.leftElbowPivot.rotation.x = THREE.MathUtils.lerp(this.leftElbowPivot.rotation.x, -0.14 - landKnee * 0.3, relax);
      this.rightElbowPivot.rotation.x = THREE.MathUtils.lerp(this.rightElbowPivot.rotation.x, -0.14 - landKnee * 0.3, relax);

      this.torsoGroup.rotation.x = THREE.MathUtils.lerp(this.torsoGroup.rotation.x, landLean + breath * 0.015, relax);
      this.torsoGroup.rotation.y = THREE.MathUtils.lerp(this.torsoGroup.rotation.y, 0, relax);
      this.torsoGroup.position.y = THREE.MathUtils.lerp(this.torsoGroup.position.y, this.torsoBaseY + breath * 0.008 - landDip * 0.5, relax);
      this.visualPivot.position.y = THREE.MathUtils.lerp(this.visualPivot.position.y, -landDip * 0.5, relax);
      this.headGroup.rotation.x = THREE.MathUtils.lerp(this.headGroup.rotation.x, -landLean * 0.4, relax);
    }

    // Upper-body overlay for Blocking, Aiming, Firing Recoil, Reloading, and Equipped Weapons
    const eqDef = this.weaponManager.getEquippedDef();
    if (this.isBlocking) {
      this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, -1.18, smooth);
      this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, -1.18, smooth);
      this.leftArmPivot.rotation.z = THREE.MathUtils.lerp(this.leftArmPivot.rotation.z, 0.34, smooth);
      this.rightArmPivot.rotation.z = THREE.MathUtils.lerp(this.rightArmPivot.rotation.z, -0.34, smooth);
      this.leftElbowPivot.rotation.x = THREE.MathUtils.lerp(this.leftElbowPivot.rotation.x, -1.35, smooth);
      this.rightElbowPivot.rotation.x = THREE.MathUtils.lerp(this.rightElbowPivot.rotation.x, -1.35, smooth);
    } else if (this.combatAction === 'reload') {
      this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, -0.85, smooth);
      this.rightElbowPivot.rotation.x = THREE.MathUtils.lerp(this.rightElbowPivot.rotation.x, -1.15, smooth);
      this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, -0.95, smooth);
      this.leftArmPivot.rotation.z = THREE.MathUtils.lerp(this.leftArmPivot.rotation.z, 0.25, smooth);
      this.leftElbowPivot.rotation.x = THREE.MathUtils.lerp(this.leftElbowPivot.rotation.x, -1.25, smooth);
    } else if (this.isAiming || this.combatAction === 'fire' || this.firePoseTimer > 0) {
      const recoilKick = this.combatAction === 'fire' ? 0.12 : 0;
      this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, -1.52 - recoilKick, smooth * 1.4);
      this.rightArmPivot.rotation.z = THREE.MathUtils.lerp(this.rightArmPivot.rotation.z, 0.04, smooth);
      this.rightElbowPivot.rotation.x = THREE.MathUtils.lerp(this.rightElbowPivot.rotation.x, -0.08, smooth * 1.4);
      if (eqDef.id === 'stun_carbine') {
        this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, -1.28, smooth * 1.3);
        this.leftArmPivot.rotation.z = THREE.MathUtils.lerp(this.leftArmPivot.rotation.z, -0.34, smooth);
        this.leftElbowPivot.rotation.x = THREE.MathUtils.lerp(this.leftElbowPivot.rotation.x, -0.48, smooth);
      }
    } else if (eqDef.isRanged && this.moveSpeed < 1.0) {
      // Natural relaxed downward-forward carry pose at rest
      this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, -0.38, smooth);
      this.rightElbowPivot.rotation.x = THREE.MathUtils.lerp(this.rightElbowPivot.rotation.x, -0.32, smooth);
    }
  }
}
