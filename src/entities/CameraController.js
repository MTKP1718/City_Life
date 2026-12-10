import * as THREE from 'three';

/**
 * Third-person follow camera supporting on-foot exploration, building interiors,
 * and dynamic vehicle chase views with smooth angular/zoom damping, ground
 * clearance, and multi-ray building occlusion avoidance.
 */
export class CameraController {
  constructor(collisionSystem) {
    this.collisionSystem = collisionSystem;

    this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 760);

    this.yaw = 0;
    this.targetYaw = 0;
    this.pitch = 0.28;
    this.targetPitch = 0.28;
    this.minPitch = -0.32;
    this.maxPitch = 1.15;

    this.targetDistance = 6.5;
    this.smoothedDistance = 6.5;
    this.currentDistance = 6.5;
    this.minDistance = 2.0;
    this.maxDistance = 12.0;

    this.sensitivity = 1.0;
    this.pivotOffset = new THREE.Vector3(0, 1.52, 0);

    this.pivot = new THREE.Vector3(0, 1.72, 16);
    this._desiredPos = new THREE.Vector3();
    this._mouseIdleTime = 10;
    this._inVehicle = false;
    this.mode = 'foot';
    this._lookAhead = new THREE.Vector3();
    this.aimBlend = 0;
    this.aimDistance = 2.75;
    this.aimShoulderOffset = 0.64;
    this._shoulderVec = new THREE.Vector3();
    this._centerPivot = new THREE.Vector3();
  }

  addRecoilImpulse(pitchKick = 0.015) {
    this.targetPitch = THREE.MathUtils.clamp(
      this.targetPitch - pitchKick,
      this.minPitch,
      this.maxPitch
    );
  }

  getAimRay(outOrigin = new THREE.Vector3(), outDir = new THREE.Vector3()) {
    this.camera.updateMatrixWorld(true);
    outOrigin.copy(this.camera.position);
    this.camera.getWorldDirection(outDir).normalize();
    return { origin: outOrigin, direction: outDir };
  }

  setSensitivity(value) {
    this.sensitivity = value;
  }

  setTargetDistance(distance) {
    this.targetDistance = THREE.MathUtils.clamp(distance, this.minDistance, this.maxDistance);
  }

  snapToTarget(targetPosition, yaw = this.yaw, pitch = this.pitch) {
    this.yaw = yaw;
    this.targetYaw = yaw;
    this.pitch = THREE.MathUtils.clamp(pitch, this.minPitch, this.maxPitch);
    this.targetPitch = this.pitch;
    this.smoothedDistance = this.targetDistance;
    this.currentDistance = this.targetDistance;
    this.pivot.copy(targetPosition).add(this.pivotOffset);
    this._applyCameraTransform(targetPosition.y);
  }

  update(dt, input, targetPosition, vehicle = null, combatState = null) {
    const isDriving = Boolean(vehicle);
    const isAiming = !isDriving && Boolean(combatState?.isAiming);
    this.aimBlend = THREE.MathUtils.lerp(
      this.aimBlend,
      isAiming ? 1 : 0,
      1 - Math.exp(-(isAiming ? 13 : 9) * dt)
    );

    if (isDriving !== this._inVehicle) {
      this._inVehicle = isDriving;
      if (isDriving) {
        // Frame smoothly behind the newly entered vehicle
        this.targetYaw = vehicle.yaw + Math.PI;
        if (vehicle.type === 'ship') {
          this.targetPitch = 0.34;
        } else if (vehicle.type === 'airplane') {
          this.targetPitch = 0.24;
        } else if (vehicle.type === 'helicopter') {
          this.targetPitch = 0.26;
        } else {
          this.targetPitch = THREE.MathUtils.clamp(this.targetPitch, 0.14, 0.55);
        }
        this._mouseIdleTime = 2.0;
      }
    }
    this.mode = isDriving ? 'vehicle' : isAiming ? 'aim' : 'foot';

    const { dx, dy } = input.consumeMouseDelta();
    const aimSensFactor = THREE.MathUtils.lerp(1.0, 0.7, this.aimBlend);
    const lookScale = 0.0024 * this.sensitivity * aimSensFactor;

    if (Math.abs(dx) > 0.1 || Math.abs(dy) > 0.1) {
      this._mouseIdleTime = 0;
    } else {
      this._mouseIdleTime += dt;
    }

    this.targetYaw -= dx * lookScale;
    this.targetPitch = THREE.MathUtils.clamp(
      this.targetPitch + dy * lookScale,
      this.minPitch,
      this.maxPitch
    );

    const wheel = input.consumeWheelDelta();
    if (wheel !== 0 && !isAiming) {
      this.setTargetDistance(this.targetDistance + wheel * 0.65);
    }

    // Smooth auto-chase behind moving vehicles when mouse is idle
    const isCraft =
      vehicle &&
      (vehicle.type === 'helicopter' || vehicle.type === 'airplane' || vehicle.type === 'ship');
    if (vehicle && (Math.abs(vehicle.speed) > 1.3 || isCraft) && this._mouseIdleTime > 0.8) {
      if (Math.abs(vehicle.speed) > 1.3) {
        const chaseYaw = vehicle.yaw + Math.PI;
        let deltaYaw = chaseYaw - this.targetYaw;
        while (deltaYaw > Math.PI) deltaYaw -= Math.PI * 2;
        while (deltaYaw < -Math.PI) deltaYaw += Math.PI * 2;
        const chaseRate = THREE.MathUtils.clamp(2.2 + Math.abs(vehicle.speed) * 0.12, 2.2, 4.8);
        this.targetYaw += deltaYaw * (1 - Math.exp(-chaseRate * dt));
      }

      // Gently settle pitch for clear road-ahead / aerial / sea visibility
      const idealDrivePitch =
        vehicle.type === 'ship'
          ? 0.34
          : vehicle.type === 'airplane'
            ? 0.24
            : vehicle.type === 'helicopter'
              ? 0.26
              : vehicle.variant === 'suv' || vehicle.variant === 'pickup' || vehicle.variant === 'bus'
                ? 0.32
                : 0.25;
      const pitchRate = isCraft ? 1.15 : 1.5;
      this.targetPitch = THREE.MathUtils.lerp(this.targetPitch, idealDrivePitch, 1 - Math.exp(-pitchRate * dt));
    }

    // Crisp angular damping removes raw mouse micro-jitter without feeling laggy
    const rotBlend = 1 - Math.exp(-32 * dt);
    this.yaw += (this.targetYaw - this.yaw) * rotBlend;
    this.pitch += (this.targetPitch - this.pitch) * rotBlend;

    // Smooth zoom & vehicle/aim FOV
    const speedRatio = vehicle
      ? Math.min(1, Math.abs(vehicle.speed || 0) / (vehicle.type === 'airplane' ? 40 : 30))
      : 0;
    const baseFootFov = THREE.MathUtils.lerp(60, combatState?.aimFov || 48, this.aimBlend);
    const targetFov = vehicle ? 62 + speedRatio * 12 : baseFootFov;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 1 - Math.exp(-9 * dt));
      this.camera.updateProjectionMatrix();
    }

    const extraVehicleDist = vehicle
      ? (vehicle.type === 'ship'
          ? 17.5
          : vehicle.type === 'airplane'
            ? 11.5
            : vehicle.type === 'helicopter'
              ? 7.5
              : vehicle.type === 'bike'
                ? 0.7
                : vehicle.variant === 'bus'
                  ? 5.2
                  : vehicle.variant === 'suv' || vehicle.variant === 'pickup'
                    ? 2.4
                    : 2.0) + speedRatio * 1.55
      : 0;
    const footOrAimDist = THREE.MathUtils.lerp(this.targetDistance, this.aimDistance, this.aimBlend);
    const desiredTotalDist = isDriving ? this.targetDistance + extraVehicleDist : footOrAimDist;
    this.smoothedDistance = THREE.MathUtils.lerp(
      this.smoothedDistance,
      desiredTotalDist,
      1 - Math.exp(-13 * dt)
    );

    // Follow player/vehicle pivot smoothly with over-the-shoulder aim offset (wall-checked!)
    const pivotHeight = vehicle
      ? vehicle.type === 'ship'
        ? 4.6
        : vehicle.type === 'airplane'
          ? 2.6
          : vehicle.type === 'helicopter'
            ? 2.1
            : vehicle.type === 'bike'
              ? 1.48
              : vehicle.variant === 'bus'
                ? 2.65
                : vehicle.variant === 'suv' || vehicle.variant === 'pickup'
                  ? 2.28
                  : 1.84
      : THREE.MathUtils.lerp(this.pivotOffset.y, 1.56, this.aimBlend);

    let desiredPivotX = targetPosition.x;
    const desiredPivotY = targetPosition.y + pivotHeight;
    let desiredPivotZ = targetPosition.z;

    if (this.aimBlend > 0.01 && !isDriving) {
      const rightX = Math.cos(this.yaw);
      const rightZ = -Math.sin(this.yaw);
      const wantedShoulder = this.aimShoulderOffset * this.aimBlend;
      this._centerPivot.set(desiredPivotX, desiredPivotY, desiredPivotZ);
      this._shoulderVec.set(
        desiredPivotX + rightX * wantedShoulder,
        desiredPivotY,
        desiredPivotZ + rightZ * wantedShoulder
      );
      const safeShoulder = this.collisionSystem.resolveCameraDistance(
        this._centerPivot,
        this._shoulderVec,
        wantedShoulder,
        0.15
      );
      desiredPivotX += rightX * safeShoulder;
      desiredPivotZ += rightZ * safeShoulder;
    }

    if (
      Math.abs(desiredPivotY - this.pivot.y) > 8 ||
      Math.hypot(desiredPivotX - this.pivot.x, desiredPivotZ - this.pivot.z) > 12
    ) {
      this.pivot.set(desiredPivotX, desiredPivotY, desiredPivotZ);
    } else {
      const horizFollow = 1 - Math.exp(-(vehicle ? 22 : isAiming ? 26 : 18) * dt);
      const vertFollow = 1 - Math.exp(-(isAiming ? 18 : 13) * dt);
      this.pivot.x = THREE.MathUtils.lerp(this.pivot.x, desiredPivotX, horizFollow);
      this.pivot.y = THREE.MathUtils.lerp(this.pivot.y, desiredPivotY, vertFollow);
      this.pivot.z = THREE.MathUtils.lerp(this.pivot.z, desiredPivotZ, horizFollow);
    }

    // Subtle forward velocity look-ahead when driving fast
    const targetLookX = vehicle ? Math.sin(vehicle.yaw) * vehicle.speed * 0.055 : 0;
    const targetLookZ = vehicle ? Math.cos(vehicle.yaw) * vehicle.speed * 0.055 : 0;
    this._lookAhead.x = THREE.MathUtils.lerp(this._lookAhead.x, targetLookX, 1 - Math.exp(-7 * dt));
    this._lookAhead.z = THREE.MathUtils.lerp(this._lookAhead.z, targetLookZ, 1 - Math.exp(-7 * dt));

    // Compute desired camera offset
    const horizDist = this.smoothedDistance * Math.cos(this.pitch);
    const vertDist = this.smoothedDistance * Math.sin(this.pitch);

    this._desiredPos.set(
      this.pivot.x + Math.sin(this.yaw) * horizDist,
      this.pivot.y + vertDist,
      this.pivot.z + Math.cos(this.yaw) * horizDist
    );

    // Multi-ray occlusion pull-in keeps buildings from blocking the player
    const minCamDist = vehicle
      ? vehicle.type === 'ship'
        ? 9.0
        : vehicle.type === 'airplane'
          ? 7.0
          : vehicle.type === 'helicopter'
            ? 5.0
            : vehicle.type === 'bike'
              ? 1.9
              : vehicle.variant === 'bus'
                ? 4.4
                : 3.25
      : isAiming
        ? 0.9
        : 1.05;
    const safeDistance = this.collisionSystem.resolveCameraDistance(
      this.pivot,
      this._desiredPos,
      this.smoothedDistance,
      minCamDist
    );

    const distRate = safeDistance < this.currentDistance ? 26 : 10;
    this.currentDistance = THREE.MathUtils.lerp(
      this.currentDistance,
      safeDistance,
      1 - Math.exp(-distRate * dt)
    );

    this._applyCameraTransform(targetPosition.y);
  }

  _applyCameraTransform(groundRefY = 0) {
    const horizDist = this.currentDistance * Math.cos(this.pitch);
    const vertDist = this.currentDistance * Math.sin(this.pitch);

    const camX = this.pivot.x + Math.sin(this.yaw) * horizDist;
    const camZ = this.pivot.z + Math.cos(this.yaw) * horizDist;

    // Prevent camera from clipping into roads, sidewalks, interior floors, rooftops, or below water surface
    const surfaceUnderCam = this.collisionSystem.getGroundHeightAt(camX, camZ, this.pivot.y + 0.5);
    const waterUnderCam = this.collisionSystem.getWaterZoneAt?.(camX, camZ);
    const waterMinY = waterUnderCam ? waterUnderCam.waterY + 0.24 : -Infinity;
    const minCamY = Math.max(groundRefY + 0.38, surfaceUnderCam + 0.38, waterMinY);
    const camY = Math.max(minCamY, this.pivot.y + vertDist);

    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(
      this.pivot.x + this._lookAhead.x,
      this.pivot.y + 0.08,
      this.pivot.z + this._lookAhead.z
    );
  }
}
