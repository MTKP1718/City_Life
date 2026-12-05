import * as THREE from 'three';
import { buildRealisticCharacter } from './CharacterMeshBuilder.js';

/**
 * Third-person player character with articulated elbow/knee rig, smooth
 * camera-relative locomotion, coyote-time jumping, swept ground collision,
 * procedural Idle/Walk/Run/Jump/Land animations, and vehicle mounting.
 */
export class PlayerController {
  constructor(scene, collisionSystem, onInteractFeedback) {
    this.scene = scene;
    this.collisionSystem = collisionSystem;
    this.onInteractFeedback = onInteractFeedback;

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

    this.isGrounded = false;
    this.coyoteTimer = 0;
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

    this.mesh = rig.root;
    this.mesh.position.copy(this.position);
    this.scene.add(this.mesh);
  }

  enterVehicle(vehicle) {
    if (this.currentVehicle) return;
    this.currentVehicle = vehicle;
    vehicle.setOccupied(true);
    this.velocity.set(0, 0, 0);
    this.jumpBufferTimer = 0;
    this.nearbyInteractable = null;

    if (vehicle.type === 'bike') {
      vehicle.riderAnchor.add(this.mesh);
      this.mesh.position.set(0, 0.05, 0);
      this.mesh.rotation.set(0, 0, 0);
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
      this.mesh.visible = true;
    } else {
      this.mesh.visible = false;
    }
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
    this.landingTimer = 0;
    this.mesh.position.copy(this.position);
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
    this.landingTimer = 0;
    this._resetJointRotations();
    this.mesh.position.copy(this.position);
  }

  update(dt, input, cameraYaw) {
    if (this.currentVehicle) {
      // Drain Space jump presses while inside a vehicle so handbraking never buffers a post-exit jump
      input.consumeJump();
      if (input.consumeInteract()) {
        this.exitVehicle();
        return;
      }

      this.position.copy(this.currentVehicle.position);
      this.facingYaw = this.currentVehicle.yaw;
      this.moveSpeed = Math.abs(this.currentVehicle.speed);
      this.stamina = Math.min(this.maxStamina, this.stamina + 20 * dt);
      this.statusText =
        this.currentVehicle.type === 'bike' ? 'Riding · Motorbike' : 'Driving · Vehicle';
      this.currentZone = this.collisionSystem.getZoneLabel(this.position);
      this.nearbyInteractable = null;
      return;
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

    // 2. Sprint & Stamina
    const wantsSprint = input.isSprinting();
    const isSprinting = isMoving && wantsSprint && this.stamina > 2;

    if (isSprinting) {
      this.stamina = Math.max(0, this.stamina - 22 * dt);
    } else {
      const regenRate = isMoving ? 10 : 18;
      this.stamina = Math.min(this.maxStamina, this.stamina + regenRate * dt);
    }

    const targetSpeed = isMoving ? (isSprinting ? this.sprintSpeed : this.walkSpeed) * magnitude : 0;
    this._targetHorizontalVel.copy(this._moveDir).multiplyScalar(targetSpeed);

    const baseRate = isMoving ? this.acceleration : this.deceleration;
    const effectiveRate = this.isGrounded ? baseRate : baseRate * this.airControl;
    const blend = 1 - Math.exp(-effectiveRate * dt);
    this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, this._targetHorizontalVel.x, blend);
    this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, this._targetHorizontalVel.z, blend);

    // 3. Coyote time & Jump buffer
    if (this.isGrounded) {
      this.coyoteTimer = 0.1;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    if (this._exitJumpCooldown > 0) {
      this._exitJumpCooldown = Math.max(0, this._exitJumpCooldown - dt);
      input.consumeJump();
      this.jumpBufferTimer = 0;
    } else if (input.consumeJump()) {
      this.jumpBufferTimer = 0.12;
    } else {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      this.velocity.y = this.jumpSpeed;
      this.isGrounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.landingTimer = 0;
      this.peakFallSpeed = 0;
    }

    // 4. Gravity & sub-stepped collision integration
    const wasGrounded = this.isGrounded;
    if (!this.isGrounded && this.velocity.y < 0) {
      this.peakFallSpeed = Math.max(this.peakFallSpeed, -this.velocity.y);
    }

    this.velocity.y += this.gravity * dt;
    this.velocity.y = Math.max(this.velocity.y, -35);

    const stepDist = Math.hypot(this.velocity.x * dt, this.velocity.z * dt);
    const subSteps = Math.max(1, Math.min(4, Math.ceil(stepDist / 0.2)));
    const subDt = dt / subSteps;

    let finalSupportY = 0;
    for (let s = 0; s < subSteps; s++) {
      const prevY = this.position.y;
      this.position.x += this.velocity.x * subDt;
      this.position.z += this.velocity.z * subDt;
      this.position.y += this.velocity.y * subDt;

      const { supportY } = this.collisionSystem.resolvePlayer(
        this.position,
        this.radius,
        this.height,
        0.36,
        prevY
      );
      finalSupportY = supportY;

      if (this.position.y <= supportY) {
        this.position.y = supportY;
        if (this.velocity.y < 0) {
          this.velocity.y = 0;
        }
        this.isGrounded = true;
      }
    }

    if (this.position.y - finalSupportY > 0.08 && this.velocity.y !== 0) {
      this.isGrounded = false;
    }

    // Hard safety net to guarantee player never falls under the world
    if (this.position.y < 0) {
      this.position.y = 0;
      this.velocity.y = 0;
      this.isGrounded = true;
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

    // 5. Smooth character turning toward movement direction (no instant snaps)
    this.moveSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (isMoving && this.moveSpeed > 0.25) {
      const targetYaw = Math.atan2(this._moveDir.x, this._moveDir.z);
      let deltaYaw = targetYaw - this.facingYaw;
      while (deltaYaw > Math.PI) deltaYaw -= Math.PI * 2;
      while (deltaYaw < -Math.PI) deltaYaw += Math.PI * 2;

      const maxTurnStep = this.turnRate * dt;
      const smoothStep = deltaYaw * (1 - Math.exp(-10.5 * dt));
      this.facingYaw += THREE.MathUtils.clamp(smoothStep, -maxTurnStep, maxTurnStep);
    }

    // 6. Apply transforms & procedural animations
    this.mesh.position.copy(this.position);
    this.visualPivot.rotation.y = this.facingYaw;
    this._updateAnimation(dt, isSprinting);

    // 7. Update HUD status label
    if (!this.isGrounded) {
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

  _updateAnimation(dt, isSprinting) {
    const smooth = 1 - Math.exp(-14 * dt);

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
  }
}
