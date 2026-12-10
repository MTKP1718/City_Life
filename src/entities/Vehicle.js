import * as THREE from 'three';

/**
 * Drivable Car or Motorbike entity with detailed 3D geometry, steering/spinning wheels,
 * reactive headlights/brake lights, corner lean physics (for bikes), and collision handling.
 */
export class Vehicle {
  constructor(scene, collisionSystem, config) {
    this.scene = scene;
    this.collisionSystem = collisionSystem;

    this.type = config.type || 'car'; // 'car' | 'bike'
    this.variant = config.variant || 'sedan'; // 'sedan' | 'sport' | 'suv' | 'pickup' | 'bus' | 'sportbike' | 'cruiser'
    this.modelName = config.modelName || 'Metro Sedan';
    this.color = config.color ?? 0x2563eb;

    this.position = new THREE.Vector3(config.x || 0, config.y || 0, config.z || 0);
    this.yaw = config.rotY || 0;
    this.speed = 0;
    this.steerAngle = 0;
    this.leanAngle = 0;
    this.pitchAngle = 0;
    this.bounceOffset = 0;
    this.bounceVel = 0;
    this._lastGroundY = this.position.y;
    this.wheelSpin = 0;
    this.isOccupied = false;
    this.hasBeenDrivenByPlayer = false;
    this.isDespawned = false;
    this.abandonedTimer = 0;
    this.isBraking = false;
    this.isTraffic = Boolean(config.isTraffic);
    this.driverAppearance = config.driverAppearance || null;
    this.onPlayerBoard = config.onPlayerBoard || null;
    this.isMissionActive = config.isMissionActive || null;
    this.onAbandonedDespawn = config.onAbandonedDespawn || null;
    this.exhaustSystem = config.exhaustSystem || null;
    this.vehicleAudio = config.vehicleAudio || null;
    this.gear = 'P';
    this.fuel = 100;
    this.condition = 100;
    this.onImpact = config.onImpact || null;
    this.onHorn = config.onHorn || null;

    const specs = this._getSpecs();
    this.maxSpeed = specs.maxSpeed;
    this.maxReverseSpeed = specs.maxReverseSpeed;
    this.acceleration = specs.acceleration;
    this.brakeDecel = specs.brakeDecel;
    this.drag = specs.drag;
    this.turnRate = specs.turnRate;
    this.suspensionStiff = specs.suspensionStiff;
    this.collisionRadius = specs.collisionRadius;
    this.height = specs.height;
    this.halfExtents = specs.halfExtents;
    this.categoryLabel = specs.categoryLabel;
    this.wheelRadius =
      specs.wheelRadius ||
      (this.variant === 'suv' || this.variant === 'pickup' ? 0.39 : this.type === 'bike' ? 0.33 : 0.34);

    this.frontWheelPivots = [];
    this.spinningWheels = [];
    this.passengerDoorPivots = [];
    this.driverDoorPivot = null;
    this.exhaustWorldOffset = new THREE.Vector3(-0.52, 0.24, -2.26);
    this.entryAnimTimer = 0;
    this.entryAnimDuration = 1.1;
    this._doorLatchPlayed = false;
    this._crankExhaustRemaining = 0;
    this._crankExhaustCooldown = 0;
    this._drivingExhaustTimer = 0;
    this._idleVibPhase = 0;
    this._exhaustTmp = new THREE.Vector3();
    this._exhaustVelTmp = new THREE.Vector3();
    this._upAxis = new THREE.Vector3(0, 1, 0);
    this.headlightMat = null;
    this.taillightMat = null;
    this.brakeBarMat = null;

    this.mesh = new THREE.Group();
    this.visualBody = new THREE.Group();
    this.mesh.add(this.visualBody);

    this.riderAnchor = new THREE.Group();
    this.visualBody.add(this.riderAnchor);
    this.driverAnchor = new THREE.Group();
    this.visualBody.add(this.driverAnchor);
    this.npcDriverGroup = new THREE.Group();
    this.npcDriverGroup.visible = false;
    this.visualBody.add(this.npcDriverGroup);

    if (this.type === 'bike') {
      this._buildBikeMesh();
    } else if (this.variant === 'bus') {
      this._buildBusMesh();
    } else {
      this._buildCarMesh();
    }
    this._driverAnchorBasePos = this.driverAnchor.position.clone();

    if (this.driverAppearance) {
      this.setDriverAppearance(this.driverAppearance);
    }

    this.syncMeshTransform();
    this.scene.add(this.mesh);
    this.collisionSystem.registerVehicle(this);

    this.interactable = {
      position: this.position,
      prompt: `Drive ${this.modelName}`,
      isEnabled: () => !this.isOccupied && !this.isDespawned,
      onInteract: (player) => {
        if (this.isDespawned) return '';
        player.enterVehicle(this);
        return `Driving ${this.modelName} — [W/S] Throttle/Brake, [A/D] Steer, [SPACE] Handbrake, [E] Exit`;
      }
    };
    this.collisionSystem.registerInteractable(this.interactable);
  }

  _getSpecs() {
    if (this.type === 'bike') {
      const isSport = this.variant === 'sportbike';
      return {
        categoryLabel: isSport ? 'SPORT BIKE' : 'CRUISER',
        maxSpeed: isSport ? 32 : 24,
        maxReverseSpeed: 4.5,
        acceleration: isSport ? 20 : 14,
        brakeDecel: 27,
        drag: 5.5,
        turnRate: isSport ? 2.85 : 2.5,
        suspensionStiff: 18,
        collisionRadius: 0.9,
        height: 1.25,
        halfExtents: { x: 0.55, z: 1.25 },
        wheelRadius: 0.33
      };
    }

    if (this.variant === 'sport') {
      return {
        categoryLabel: 'SPORTS CAR',
        maxSpeed: 31,
        maxReverseSpeed: 9.5,
        acceleration: 17.5,
        brakeDecel: 29,
        drag: 4.2,
        turnRate: 2.48,
        suspensionStiff: 22,
        collisionRadius: 1.72,
        height: 1.4,
        halfExtents: { x: 1.0, z: 2.26 },
        wheelRadius: 0.34
      };
    }

    if (this.variant === 'suv') {
      return {
        categoryLabel: 'SUV',
        maxSpeed: 21.5,
        maxReverseSpeed: 8.2,
        acceleration: 11.4,
        brakeDecel: 23.5,
        drag: 5.2,
        turnRate: 1.92,
        suspensionStiff: 13,
        collisionRadius: 1.8,
        height: 1.84,
        halfExtents: { x: 1.04, z: 2.3 },
        wheelRadius: 0.39
      };
    }

    if (this.variant === 'pickup') {
      return {
        categoryLabel: 'PICKUP TRUCK',
        maxSpeed: 22.5,
        maxReverseSpeed: 8.5,
        acceleration: 12.6,
        brakeDecel: 24,
        drag: 5.0,
        turnRate: 1.98,
        suspensionStiff: 14,
        collisionRadius: 1.82,
        height: 1.82,
        halfExtents: { x: 1.04, z: 2.34 },
        wheelRadius: 0.39
      };
    }

    if (this.variant === 'bus') {
      return {
        categoryLabel: 'METRO BUS',
        maxSpeed: 18.5,
        maxReverseSpeed: 6.5,
        acceleration: 8.8,
        brakeDecel: 21.0,
        drag: 5.8,
        turnRate: 1.55,
        suspensionStiff: 11,
        collisionRadius: 2.05,
        height: 2.85,
        halfExtents: { x: 1.18, z: 4.6 },
        wheelRadius: 0.46
      };
    }

    return {
      categoryLabel: 'SEDAN',
      maxSpeed: 24.5,
      maxReverseSpeed: 8.5,
      acceleration: 13.5,
      brakeDecel: 25.5,
      drag: 4.7,
      turnRate: 2.16,
      suspensionStiff: 16,
      collisionRadius: 1.72,
      height: 1.48,
      halfExtents: { x: 1.0, z: 2.25 },
      wheelRadius: 0.34
    };
  }

  _buildCarMesh() {
    const isSport = this.variant === 'sport';
    const isSuv = this.variant === 'suv';
    const isPickup = this.variant === 'pickup';

    const paintMat = new THREE.MeshStandardMaterial({
      color: this.color,
      roughness: isSport ? 0.16 : 0.22,
      metalness: isSport ? 0.72 : 0.6,
      envMapIntensity: 1.25
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x1e3248,
      roughness: 0.08,
      metalness: 0.52,
      transparent: true,
      opacity: 0.28,
      depthWrite: false
    });
    const interiorMat = new THREE.MeshStandardMaterial({ color: 0x161c24, roughness: 0.85 });
    const seatMat = new THREE.MeshStandardMaterial({ color: 0x262f3b, roughness: 0.8 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x181e28, roughness: 0.65, metalness: 0.2 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdbe4ee, roughness: 0.2, metalness: 0.9 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.88 });

    this.headlightMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfef3c7,
      emissiveIntensity: 0.65
    });
    this.taillightMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 0.6
    });
    this.brakeBarMat = new THREE.MeshStandardMaterial({
      color: 0xf87171,
      emissive: 0xef4444,
      emissiveIntensity: 0.25
    });

    const bodyH = isSuv || isPickup ? 0.72 : isSport ? 0.52 : 0.56;
    const cabinH = isSuv || isPickup ? 0.68 : isSport ? 0.54 : 0.6;
    const cabinLen = isSuv ? 2.82 : isPickup ? 1.55 : isSport ? 1.88 : 2.22;
    const cabinZ = isSuv ? -0.26 : isPickup ? 0.36 : -0.18;
    const wheelRadius = isSuv || isPickup ? 0.39 : 0.34;
    const chassisBaseY = isSuv || isPickup ? 0.38 : 0.32;

    // Main sculpted lower body
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.94, bodyH, 4.46), paintMat);
    body.position.y = chassisBaseY + bodyH / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    this.visualBody.add(body);

    // Sculpted front hood bevel & sport vents
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.08, 1.16), paintMat);
    hood.position.set(0, chassisBaseY + bodyH + 0.02, 1.48);
    hood.rotation.x = 0.05;
    hood.castShadow = true;
    this.visualBody.add(hood);

    if (isSport) {
      for (const vx of [-0.36, 0.36]) {
        const vent = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.44), trimMat);
        vent.position.set(vx, chassisBaseY + bodyH + 0.06, 1.46);
        this.visualBody.add(vent);
      }
    }

    // Pickup truck open bed liner & rails
    if (isPickup) {
      const bed = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.14, 1.75), trimMat);
      bed.position.set(0, chassisBaseY + bodyH - 0.02, -1.25);
      this.visualBody.add(bed);
      for (const rx of [-0.9, 0.9]) {
        const bedRail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 1.75), chromeMat);
        bedRail.position.set(rx, chassisBaseY + bodyH + 0.05, -1.25);
        this.visualBody.add(bedRail);
      }
    }

    // Lower aero skirt & bumpers
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.18, 4.52), trimMat);
    skirt.position.y = chassisBaseY - 0.02;
    this.visualBody.add(skirt);

    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.2, 0.16), trimMat);
    frontBumper.position.set(0, chassisBaseY + 0.07, 2.26);
    const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.2, 0.16), trimMat);
    rearBumper.position.set(0, chassisBaseY + 0.07, -2.26);
    this.visualBody.add(frontBumper, rearBumper);

    // Wheel arch flares
    for (const wz of [1.38, -1.36]) {
      for (const side of [-0.94, 0.94]) {
        const arch = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, wheelRadius * 0.52, wheelRadius * 2.15),
          trimMat
        );
        arch.position.set(side, wheelRadius + 0.24, wz);
        this.visualBody.add(arch);
      }
    }

    // Open Cabin Greenhouse (Roof Lid + Pillars + Seats + Dashboard + Steering Wheel so drivers are visible!)
    const roofY = chassisBaseY + bodyH + cabinH - 0.06;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.09, cabinLen), paintMat);
    roof.position.set(0, roofY, cabinZ);
    roof.castShadow = true;
    this.visualBody.add(roof);

    if (isSuv) {
      for (const rx of [-0.66, 0.66]) {
        const rack = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, cabinLen * 0.82), trimMat);
        rack.position.set(rx, roofY + 0.06, cabinZ);
        this.visualBody.add(rack);
      }
    }

    // Corner & B-pillars
    const pillarH = cabinH - 0.04;
    const pillarY = chassisBaseY + bodyH + pillarH * 0.5 - 0.04;
    for (const px of [-0.78, 0.78]) {
      for (const pz of [cabinZ + cabinLen * 0.45, cabinZ - 0.04, cabinZ - cabinLen * 0.45]) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.08, pillarH, 0.1), paintMat);
        pillar.position.set(px, pillarY, pz);
        this.visualBody.add(pillar);
      }
    }

    // Interior floor, dashboard, front seats & steering wheel (driver sits on +X = 0.40)
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.24, 0.34), interiorMat);
    dash.position.set(0, chassisBaseY + bodyH + 0.02, cabinZ + cabinLen * 0.38);
    this.visualBody.add(dash);

    const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.022, 6, 14), trimMat);
    wheelRim.rotation.x = -0.45;
    wheelRim.position.set(0.4, chassisBaseY + bodyH + 0.16, cabinZ + cabinLen * 0.25);
    this.visualBody.add(wheelRim);

    for (const sx of [-0.4, 0.4]) {
      const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.46, 0.12), seatMat);
      seatBack.rotation.x = -0.16;
      seatBack.position.set(sx, chassisBaseY + bodyH + 0.14, cabinZ - 0.14);
      this.visualBody.add(seatBack);
    }

    // Position visible NPC driver & player driverAnchor in left front seat facing +Z with ample roof headroom
    this.npcDriverGroup.position.set(0.4, chassisBaseY + bodyH - (isSport ? 0.16 : 0.12), cabinZ + 0.08);
    this.driverAnchor.position.set(0.4, chassisBaseY + bodyH - 0.9, cabinZ + 0.04);

    // Translucent tinted glass side windows, windshield & rear window
    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(1.68, cabinH * 0.76, cabinLen - 0.14), glassMat);
    sideGlass.position.set(0, chassisBaseY + bodyH + cabinH * 0.42, cabinZ);
    this.visualBody.add(sideGlass);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.05, 0.76), glassMat);
    windshield.position.set(0, chassisBaseY + bodyH + cabinH * 0.46, cabinZ + cabinLen / 2 + 0.14);
    windshield.rotation.x = 0.52;
    this.visualBody.add(windshield);

    if (!isPickup) {
      const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.05, 0.66), glassMat);
      rearGlass.position.set(0, chassisBaseY + bodyH + cabinH * 0.46, cabinZ - cabinLen / 2 - 0.12);
      rearGlass.rotation.x = isSuv ? -1.15 : -0.58;
      this.visualBody.add(rearGlass);
    }

    // Front grille + chrome trim
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.24, 0.08), trimMat);
    grille.position.set(0, chassisBaseY + 0.22, 2.23);
    const grilleBar = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.04, 0.09), chromeMat);
    grilleBar.position.set(0, chassisBaseY + 0.24, 2.24);
    this.visualBody.add(grille, grilleBar);

    // Passenger-side mirror & handle (driver-side swings on driverDoorPivot)
    const passMirror = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.14), paintMat);
    passMirror.position.set(-0.95, chassisBaseY + bodyH + 0.05, 0.65);
    const passHandle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.2), chromeMat);
    passHandle.position.set(-0.97, chassisBaseY + bodyH * 0.74, 0.08);
    this.visualBody.add(passMirror, passHandle);

    // Hinged Driver-Side Door (+X front-left, swings outward during entry)
    this.driverDoorPivot = new THREE.Group();
    this.driverDoorPivot.position.set(0.97, chassisBaseY + bodyH * 0.5, cabinZ + 0.54);
    const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.08, bodyH * 0.86, 0.92), paintMat);
    doorPanel.position.set(0, 0, -0.46);
    doorPanel.castShadow = true;
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.05, cabinH * 0.62, 0.86), trimMat);
    doorFrame.position.set(-0.02, bodyH * 0.43 + cabinH * 0.31, -0.45);
    const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.04, cabinH * 0.54, 0.76), glassMat);
    doorGlass.position.set(-0.02, bodyH * 0.43 + cabinH * 0.31, -0.45);
    const drvHandle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.2), chromeMat);
    drvHandle.position.set(0.04, bodyH * 0.22, -0.66);
    const drvMirror = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.14), paintMat);
    drvMirror.position.set(0.06, bodyH * 0.5 + 0.05, -0.08);
    this.driverDoorPivot.add(doorPanel, doorFrame, doorGlass, drvHandle, drvMirror);
    this.visualBody.add(this.driverDoorPivot);

    // Rear exhaust tailpipes (primary tailpipe at (-0.52, 0.24, -2.26))
    for (const ex of [-0.52, 0.52]) {
      const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.18, 10), chromeMat);
      exhaust.rotation.x = Math.PI / 2;
      exhaust.position.set(ex, 0.24, -2.26);
      this.visualBody.add(exhaust);
    }
    this.exhaustWorldOffset.set(-0.52, 0.24, -2.32);

    // Sport spoiler
    if (isSport) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.06, 0.3), trimMat);
      wing.position.set(0, chassisBaseY + bodyH + 0.24, -2.02);
      wing.castShadow = true;
      for (const sx of [-0.62, 0.62]) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.16), trimMat);
        strut.position.set(sx, chassisBaseY + bodyH + 0.12, -2.02);
        this.visualBody.add(strut);
      }
      this.visualBody.add(wing);
    }

    // Headlights, Taillights & Center High Brake Bar
    for (const side of [-0.68, 0.68]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.13, 0.08), this.headlightMat);
      hl.position.set(side, chassisBaseY + bodyH * 0.55, 2.23);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.14, 0.08), this.taillightMat);
      tl.position.set(side, chassisBaseY + bodyH * 0.64, -2.23);
      this.visualBody.add(hl, tl);
    }
    const centerBrakeBar = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.06, 0.05), this.brakeBarMat);
    centerBrakeBar.position.set(0, chassisBaseY + bodyH + 0.04, isPickup ? cabinZ - cabinLen / 2 : -2.23);
    this.visualBody.add(centerBrakeBar);

    // 4 Wheels (front pair has steering pivots)
    const wheelConfigs = [
      { x: -0.94, z: 1.38, front: true },
      { x: 0.94, z: 1.38, front: true },
      { x: -0.94, z: -1.36, front: false },
      { x: 0.94, z: -1.36, front: false }
    ];

    for (const wc of wheelConfigs) {
      const steerPivot = new THREE.Group();
      steerPivot.position.set(wc.x, wheelRadius, wc.z);

      const spinGroup = new THREE.Group();
      const tire = new THREE.Mesh(
        new THREE.CylinderGeometry(wheelRadius, wheelRadius, 0.26, 20),
        tireMat
      );
      tire.rotation.z = Math.PI / 2;
      tire.castShadow = true;

      const rim = new THREE.Mesh(
        new THREE.CylinderGeometry(wheelRadius * 0.6, wheelRadius * 0.6, 0.28, 12),
        chromeMat
      );
      rim.rotation.z = Math.PI / 2;

      // Cross spokes so spinning is clearly visible
      const spoke = new THREE.Mesh(
        new THREE.BoxGeometry(0.29, wheelRadius * 1.05, 0.07),
        trimMat
      );
      spinGroup.add(tire, rim, spoke);

      steerPivot.add(spinGroup);
      this.visualBody.add(steerPivot);

      this.spinningWheels.push(spinGroup);
      if (wc.front) {
        this.frontWheelPivots.push(steerPivot);
      }
    }
  }

  _buildBusMesh() {
    const paintMat = new THREE.MeshStandardMaterial({
      color: this.color,
      roughness: 0.26,
      metalness: 0.38,
      envMapIntensity: 1.0
    });
    const upperBodyMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.32, metalness: 0.18 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.3 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x1e3248,
      roughness: 0.08,
      metalness: 0.45,
      transparent: true,
      opacity: 0.28,
      depthWrite: false
    });
    const interiorMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
    const seatMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.78 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.72, metalness: 0.2 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdbe4ee, roughness: 0.22, metalness: 0.88 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 });
    const marqueeMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.1
    });

    this.headlightMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfef3c7,
      emissiveIntensity: 0.7
    });
    this.taillightMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 0.65
    });
    this.brakeBarMat = new THREE.MeshStandardMaterial({
      color: 0xf87171,
      emissive: 0xef4444,
      emissiveIntensity: 0.28
    });

    // Chassis floor & skirt (9.2m long x 2.34m wide)
    const floor = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.16, 9.16), interiorMat);
    floor.position.set(0, 0.46, 0);
    floor.castShadow = true;
    floor.receiveShadow = true;
    this.visualBody.add(floor);

    const lowerSkirt = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.74, 9.2), paintMat);
    lowerSkirt.position.set(0, 0.82, 0);
    lowerSkirt.castShadow = true;
    lowerSkirt.receiveShadow = true;
    this.visualBody.add(lowerSkirt);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.14, 9.22), stripeMat);
    stripe.position.set(0, 1.18, 0);
    this.visualBody.add(stripe);

    // Front & rear bumpers
    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.26, 0.18), trimMat);
    frontBumper.position.set(0, 0.46, 4.62);
    const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.26, 0.18), trimMat);
    rearBumper.position.set(0, 0.46, -4.62);
    this.visualBody.add(frontBumper, rearBumper);

    // Front & rear wall masks + roof deck (y = 2.74)
    const frontPanel = new THREE.Mesh(new THREE.BoxGeometry(2.32, 0.56, 0.16), upperBodyMat);
    frontPanel.position.set(0, 2.48, 4.52);
    const rearWall = new THREE.Mesh(new THREE.BoxGeometry(2.32, 1.56, 0.18), upperBodyMat);
    rearWall.position.set(0, 1.98, -4.52);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.32, 0.12, 9.2), upperBodyMat);
    roof.position.set(0, 2.78, 0);
    roof.castShadow = true;
    this.visualBody.add(frontPanel, rearWall, roof);

    // Illuminated front route marquee ("METRO LINE 01")
    const marquee = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.24, 0.08), marqueeMat);
    marquee.position.set(0, 2.52, 4.58);
    this.visualBody.add(marquee);

    // Rooftop HVAC pods
    for (const acZ of [1.4, -1.8]) {
      const ac = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.2, 1.5), upperBodyMat);
      ac.position.set(0, 2.94, acZ);
      ac.castShadow = true;
      this.visualBody.add(ac);
    }

    // Window pillars & translucent multi-window transit glass
    for (const px of [-1.14, 1.14]) {
      for (const pz of [-4.45, -2.55, -0.75, 1.05, 2.45, 4.45]) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.48, 0.18), upperBodyMat);
        pillar.position.set(px, 1.96, pz);
        this.visualBody.add(pillar);
      }
      const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.14, 8.75), glassMat);
      sideGlass.position.set(px, 1.92, 0);
      this.visualBody.add(sideGlass);
    }

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.14, 1.18, 0.06), glassMat);
    windshield.position.set(0, 1.84, 4.56);
    windshield.rotation.x = -0.06;
    this.visualBody.add(windshield);

    // Interior aisle, entry steps (-X), passenger seats & handrails
    for (const stepZ of [3.15, -1.55]) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 1.15), trimMat);
      step.position.set(-1.02, 0.36, stepZ);
      this.visualBody.add(step);
    }
    for (const sz of [1.8, 0.65, -0.5, -2.6, -3.65]) {
      for (const sx of [-0.68, 0.68]) {
        const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.48), seatMat);
        cushion.position.set(sx, 0.84, sz);
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.58, 0.12), seatMat);
        back.position.set(sx, 1.14, sz - 0.2);
        this.visualBody.add(cushion, back);
      }
    }
    for (const px of [-0.34, 0.34]) {
      const railTop = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 7.0, 8), chromeMat);
      railTop.rotation.x = Math.PI / 2;
      railTop.position.set(px, 2.48, -0.35);
      this.visualBody.add(railTop);
      for (const pz of [2.3, 0.2, -2.0, -3.8]) {
        const stanchion = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 2.0, 8), chromeMat);
        stanchion.position.set(px, 1.48, pz);
        this.visualBody.add(stanchion);
      }
    }

    // Driver cockpit (+X = 0.58, z = 3.55) & driverAnchor
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.42, 0.54), interiorMat);
    dash.position.set(0.54, 0.92, 3.98);
    const busWheel = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.025, 6, 14), trimMat);
    busWheel.rotation.x = -0.68;
    busWheel.position.set(0.58, 1.24, 3.74);
    const drvSeat = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.62, 0.14), seatMat);
    drvSeat.position.set(0.58, 1.22, 3.12);
    this.visualBody.add(dash, busWheel, drvSeat);

    this.npcDriverGroup.position.set(0.58, 1.12, 3.38);
    this.driverAnchor.position.set(0.58, 0.36, 3.35);

    // Hinged driver-side door (+X front-left)
    this.driverDoorPivot = new THREE.Group();
    this.driverDoorPivot.position.set(1.16, 1.38, 3.88);
    const drvDoorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.78, 0.96), paintMat);
    drvDoorPanel.position.set(0, 0, -0.48);
    const drvDoorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.96, 0.8), glassMat);
    drvDoorGlass.position.set(0, 0.36, -0.48);
    const drvMirror = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.24, 0.12), trimMat);
    drvMirror.position.set(0.14, 0.42, -0.06);
    this.driverDoorPivot.add(drvDoorPanel, drvDoorGlass, drvMirror);
    this.visualBody.add(this.driverDoorPivot);

    // Passenger-side mirror & Front/Rear double doors (-X curb side)
    const passMirror = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.24, 0.12), trimMat);
    passMirror.position.set(-1.26, 1.82, 4.35);
    this.visualBody.add(passMirror);

    this.passengerDoorPivots = [];
    for (const doorZ of [3.15, -1.55]) {
      for (const leaf of [-1, 1]) {
        const pivot = new THREE.Group();
        pivot.position.set(-1.17, 1.38, doorZ + leaf * 0.56);
        const leafFrame = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.88, 0.54), trimMat);
        leafFrame.position.set(0, 0, -leaf * 0.27);
        const leafGlass = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.44, 0.42), glassMat);
        leafGlass.position.set(0, 0.08, -leaf * 0.27);
        pivot.add(leafFrame, leafGlass);
        this.visualBody.add(pivot);
        this.passengerDoorPivots.push({
          pivot,
          openAngle: leaf * 1.18
        });
      }
    }

    // Diesel rear tailpipe (rear left)
    const dieselPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.28, 10), chromeMat);
    dieselPipe.rotation.x = Math.PI / 2;
    dieselPipe.position.set(-0.78, 0.32, -4.64);
    this.visualBody.add(dieselPipe);
    this.exhaustWorldOffset.set(-0.78, 0.32, -4.7);

    // Headlights, taillights & brake bar
    for (const side of [-0.82, 0.82]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.16, 0.08), this.headlightMat);
      hl.position.set(side, 0.72, 4.59);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.08), this.taillightMat);
      tl.position.set(side, 0.88, -4.59);
      this.visualBody.add(hl, tl);
    }
    const busBrakeBar = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.06), this.brakeBarMat);
    busBrakeBar.position.set(0, 2.52, -4.59);
    this.visualBody.add(busBrakeBar);

    // 4 Heavy-Duty Transit Wheels
    const wheelR = 0.46;
    const busWheels = [
      { x: -1.06, z: 2.85, front: true },
      { x: 1.06, z: 2.85, front: true },
      { x: -1.06, z: -2.75, front: false },
      { x: 1.06, z: -2.75, front: false }
    ];
    for (const wc of busWheels) {
      const steerPivot = new THREE.Group();
      steerPivot.position.set(wc.x, wheelR, wc.z);
      const spinGroup = new THREE.Group();
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(wheelR, wheelR, 0.32, 20), tireMat);
      tire.rotation.z = Math.PI / 2;
      tire.castShadow = true;
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(wheelR * 0.58, wheelR * 0.58, 0.34, 12), chromeMat);
      rim.rotation.z = Math.PI / 2;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.35, wheelR * 1.02, 0.08), trimMat);
      spinGroup.add(tire, rim, spoke);
      steerPivot.add(spinGroup);
      this.visualBody.add(steerPivot);
      this.spinningWheels.push(spinGroup);
      if (wc.front) this.frontWheelPivots.push(steerPivot);
    }
  }

  _buildBikeMesh() {
    const paintMat = new THREE.MeshStandardMaterial({
      color: this.color,
      roughness: 0.16,
      metalness: 0.78,
      envMapIntensity: 1.4
    });
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.65 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.18, metalness: 0.92 });
    const seatMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 });

    this.headlightMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xe0f2fe,
      emissiveIntensity: 0.85
    });
    this.taillightMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 0.75
    });

    // Frame & exposed cooling-fin engine block
    const engine = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.42, 0.78), frameMat);
    engine.position.set(0, 0.54, 0);
    engine.castShadow = true;
    this.visualBody.add(engine);

    for (let f = 0; f < 4; f++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.025, 0.52), chromeMat);
      fin.position.set(0, 0.44 + f * 0.065, 0.04);
      this.visualBody.add(fin);
    }

    // Rider footpegs
    for (const fx of [-0.24, 0.24]) {
      const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.14, 8), chromeMat);
      peg.rotation.z = Math.PI / 2;
      peg.position.set(fx, 0.36, -0.18);
      this.visualBody.add(peg);
    }

    // Sculpted fuel tank
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.68), paintMat);
    tank.position.set(0, 0.86, 0.24);
    tank.rotation.x = -0.12;
    tank.castShadow = true;
    this.visualBody.add(tank);

    // Front fairing / cowl
    const fairing = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.34, 0.48), paintMat);
    fairing.position.set(0, 0.92, 0.66);
    fairing.rotation.x = 0.28;
    fairing.castShadow = true;
    this.visualBody.add(fairing);

    // Saddle seat
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.75), seatMat);
    seat.position.set(0, 0.78, -0.35);
    seat.castShadow = true;
    this.visualBody.add(seat);

    // Tail section
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.56), paintMat);
    tail.position.set(0, 0.82, -0.78);
    tail.rotation.x = 0.2;
    this.visualBody.add(tail);

    // Side exhaust pipes & rear muffler canisters
    for (const sx of [-0.22, 0.22]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.045, 0.72, 10), chromeMat);
      pipe.rotation.x = Math.PI / 2 - 0.14;
      pipe.position.set(sx, 0.42, -0.28);
      const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.06, 0.46, 10), chromeMat);
      muffler.rotation.x = Math.PI / 2 - 0.08;
      muffler.position.set(sx, 0.38, -0.78);
      this.visualBody.add(pipe, muffler);
    }
    this.exhaustWorldOffset.set(0.22, 0.38, -1.02);

    // Headlight & taillight
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.08), this.headlightMat);
    hl.position.set(0, 0.88, 0.9);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.09, 0.06), this.taillightMat);
    tl.position.set(0, 0.86, -1.04);
    this.visualBody.add(hl, tl);

    // Front steering fork + handlebars + front wheel
    const forkPivot = new THREE.Group();
    forkPivot.position.set(0, 0.33, 0.82);

    const forkL = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.72, 8), chromeMat);
    forkL.position.set(-0.12, 0.34, -0.08);
    forkL.rotation.x = -0.32;
    const forkR = forkL.clone();
    forkR.position.x = 0.12;

    const handlebar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.74, 8), frameMat);
    handlebar.rotation.z = Math.PI / 2;
    handlebar.position.set(0, 0.68, -0.18);

    for (const mx of [-0.34, 0.34]) {
      const lever = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.018, 0.03), chromeMat);
      lever.position.set(mx * 0.85, 0.67, -0.12);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.14, 6), frameMat);
      stem.position.set(mx, 0.76, -0.18);
      stem.rotation.z = mx > 0 ? -0.25 : 0.25;
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.055, 0.03), frameMat);
      mirror.position.set(mx * 1.06, 0.83, -0.17);
      forkPivot.add(lever, stem, mirror);
    }

    const frontWheel = this._createBikeWheel(0.33, tireMat, chromeMat, frameMat);
    forkPivot.add(forkL, forkR, handlebar, frontWheel.group);
    this.visualBody.add(forkPivot);
    this.frontWheelPivots.push(forkPivot);
    this.spinningWheels.push(frontWheel.spinGroup);

    // Rear wheel
    const rearWheelGroup = new THREE.Group();
    rearWheelGroup.position.set(0, 0.33, -0.82);
    const rearWheel = this._createBikeWheel(0.33, tireMat, chromeMat, frameMat);
    rearWheelGroup.add(rearWheel.group);
    this.visualBody.add(rearWheelGroup);
    this.spinningWheels.push(rearWheel.spinGroup);

    // Rider seating anchor
    this.riderAnchor.position.set(0, 0.08, -0.18);
    this.driverAnchor.position.copy(this.riderAnchor.position);
  }

  _createBikeWheel(radius, tireMat, chromeMat, spokeMat) {
    const group = new THREE.Group();
    const spinGroup = new THREE.Group();

    const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.18, 20), tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;

    const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.64, radius * 0.64, 0.19, 14), chromeMat);
    rim.rotation.z = Math.PI / 2;

    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.2, radius * 1.15, 0.06), spokeMat);
    spinGroup.add(tire, rim, spoke);
    group.add(spinGroup);
    return { group, spinGroup };
  }

  getWorldBox() {
    if (this.isDespawned) {
      return {
        minX: Infinity,
        maxX: -Infinity,
        minY: Infinity,
        maxY: -Infinity,
        minZ: Infinity,
        maxZ: -Infinity,
        tag: 'vehicle',
        steppable: false
      };
    }
    const isSideways = Math.abs(Math.sin(this.yaw)) > 0.7;
    const hx = isSideways ? this.halfExtents.z : this.halfExtents.x;
    const hz = isSideways ? this.halfExtents.x : this.halfExtents.z;
    return {
      minX: this.position.x - hx,
      maxX: this.position.x + hx,
      minY: this.position.y,
      maxY: this.position.y + this.height,
      minZ: this.position.z - hz,
      maxZ: this.position.z + hz,
      tag: 'vehicle',
      steppable: this.type === 'car'
    };
  }

  getExitPosition() {
    if (this.isDespawned) {
      return this.position.clone();
    }
    const sideDist = this.type === 'bike' ? 1.35 : this.variant === 'bus' ? 2.55 : 2.3;
    const endDist = this.type === 'bike' ? 1.95 : this.variant === 'bus' ? 5.3 : 2.95;
    const offsets = [
      new THREE.Vector3(-sideDist, 0, 0),
      new THREE.Vector3(sideDist, 0, 0),
      new THREE.Vector3(0, 0, -endDist),
      new THREE.Vector3(0, 0, endDist)
    ];
    for (const off of offsets) {
      off.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);
      const candidate = this.position.clone().add(off);
      const groundY = this.collisionSystem.getGroundHeightAt(
        candidate.x,
        candidate.z,
        this.position.y + 0.35
      );
      // Avoid exiting atop high props/roofs when parked beside obstacles
      if (groundY - this.position.y > 0.35) continue;

      candidate.y = groundY;
      const before = candidate.clone();
      this.collisionSystem.resolvePlayer(candidate, 0.38, 1.8);
      const horizMoved = Math.hypot(candidate.x - before.x, candidate.z - before.z);
      if (horizMoved < 0.55 && candidate.y - groundY < 0.35) {
        return candidate;
      }
    }
    const fallbackGround = this.collisionSystem.getGroundHeightAt(
      this.position.x,
      this.position.z,
      this.position.y + 0.4
    );
    return new THREE.Vector3(this.position.x, fallbackGround, this.position.z - endDist);
  }

  getDriveHudState() {
    return {
      modelName: this.modelName,
      categoryLabel: this.categoryLabel,
      kmh: Math.round(Math.abs(this.speed) * 3.6),
      gear: this.gear,
      fuel: Math.round(this.fuel),
      condition: Math.round(this.condition),
      isBraking: this.isBraking
    };
  }

  setDriverAppearance(appearance) {
    while (this.npcDriverGroup.children.length > 0) {
      this.npcDriverGroup.remove(this.npcDriverGroup.children[0]);
    }
    if (!appearance || this.type === 'bike') {
      this.npcDriverGroup.visible = false;
      return;
    }

    const skinMat = new THREE.MeshStandardMaterial({ color: appearance.skinColor || '#d69d78', roughness: 0.65 });
    const hairMat = new THREE.MeshStandardMaterial({ color: appearance.hairColor || '#3a2b22', roughness: 0.85 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: appearance.shirtColor || '#3b6ea5', roughness: 0.82 });

    // Seated torso leaning slightly into seatback
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.18), shirtMat);
    torso.position.set(0, 0.18, -0.02);
    torso.rotation.x = -0.14;

    // Shoulders & outstretched driving arms reaching steering wheel
    for (const sx of [-0.18, 0.18]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.34), shirtMat);
      arm.position.set(sx, 0.28, 0.14);
      arm.rotation.x = 0.25;
      arm.rotation.y = sx > 0 ? -0.22 : 0.22;
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.038, 6, 6), skinMat);
      hand.position.set(sx * 0.65, 0.24, 0.3);
      this.npcDriverGroup.add(arm, hand);
    }

    // Neck, sculpted head & hair visible through front windshield & side glass
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 8), skinMat);
    head.scale.set(0.86, 1.05, 0.94);
    head.position.set(0, 0.48, 0.01);

    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62),
      hairMat
    );
    hair.scale.set(0.88, 1.05, 0.98);
    hair.rotation.x = -0.25;
    hair.position.set(0, 0.5, -0.005);

    this.npcDriverGroup.add(torso, head, hair);
    this.npcDriverGroup.visible = !this.isOccupied;
  }

  setOccupied(occupied) {
    if (this.isDespawned) return;
    this.isOccupied = occupied;
    this.abandonedTimer = 0;
    if (occupied) {
      this.hasBeenDrivenByPlayer = true;
      this.npcDriverGroup.visible = false;
      this.onPlayerBoard?.(this);
      if (this.type === 'bike') {
        this.entryAnimTimer = 0;
        this._crankExhaustRemaining = 0;
        this._emitExhaustPuff(true);
        this.vehicleAudio?.playEngineCrank?.('bike');
      } else {
        this.entryAnimTimer = this.entryAnimDuration;
        this._doorLatchPlayed = false;
        this._crankExhaustRemaining = 3;
        this._crankExhaustCooldown = 0;
      }
      this._drivingExhaustTimer = 0;
    }
    if (this.headlightMat) {
      this.headlightMat.emissiveIntensity = occupied ? 1.85 : this.isTraffic ? 1.45 : 0.65;
    }
    if (!occupied) {
      this.steerAngle = 0;
      this.isBraking = false;
      this.gear = 'P';
      this.entryAnimTimer = 0;
      this._crankExhaustRemaining = 0;
      if (this.driverDoorPivot) this.driverDoorPivot.rotation.y = 0;
      for (const pd of this.passengerDoorPivots) {
        pd.pivot.rotation.y = 0;
      }
      if (this._driverAnchorBasePos) {
        this.driverAnchor.position.copy(this._driverAnchorBasePos);
      }
      if (this.taillightMat) this.taillightMat.emissiveIntensity = 0.6;
      if (this.brakeBarMat) this.brakeBarMat.emissiveIntensity = 0.25;
    } else {
      this.gear = 'N';
    }
  }

  /**
   * Drives this vehicle via TrafficSystem AI steering, target speed, and braking
   * while using the same physics, wheel spin, suspension, and brake light logic.
   */
  applyAiControl(dt, { targetSpeed = 0, steerInput = 0, brake = false }) {
    if (this.isDespawned || this.isOccupied) return;
    if (this.headlightMat) this.headlightMat.emissiveIntensity = 1.45;

    let accelCommand = 0;
    if (brake || Math.abs(targetSpeed) <= 0.05) {
      this.speed = THREE.MathUtils.lerp(this.speed, 0, 1 - Math.exp(-6.5 * dt));
      if (Math.abs(this.speed) < 0.06) this.speed = 0;
      this.isBraking = brake || Math.abs(this.speed) > 0.2;
      accelCommand = this.speed > 0.5 ? -0.6 : 0;
    } else if (targetSpeed < 0) {
      this.speed = THREE.MathUtils.lerp(this.speed, targetSpeed, 1 - Math.exp(-5.0 * dt));
      this.isBraking = false;
      accelCommand = -0.35;
    } else if (this.speed < targetSpeed) {
      this.speed = Math.min(targetSpeed, this.speed + this.acceleration * 0.55 * dt);
      this.isBraking = false;
      accelCommand = 0.55;
    } else {
      this.speed = THREE.MathUtils.lerp(this.speed, targetSpeed, 1 - Math.exp(-3.5 * dt));
      this.isBraking = this.speed - targetSpeed > 1.8;
      accelCommand = this.isBraking ? -0.4 : 0;
    }

    this.gear = this.speed < -0.15 ? 'R' : Math.abs(this.speed) > 0.15 ? 'D' : 'N';
    if (this.taillightMat) {
      this.taillightMat.emissiveIntensity = this.isBraking ? 2.6 : 0.85;
    }
    if (this.brakeBarMat) {
      this.brakeBarMat.emissiveIntensity = this.isBraking ? 3.0 : 0.4;
    }

    this._advancePhysics(dt, THREE.MathUtils.clamp(steerInput, -1, 1), false, accelCommand);
  }

  _emitExhaustPuff(isStartup = false) {
    if (!this.exhaustSystem) return;
    this._exhaustTmp.copy(this.exhaustWorldOffset).applyAxisAngle(this._upAxis, this.yaw).add(this.position);

    const fwdX = Math.sin(this.yaw);
    const fwdZ = Math.cos(this.yaw);
    const isBus = this.variant === 'bus';
    const isBike = this.type === 'bike';

    this._exhaustVelTmp.set(
      -fwdX * (isBus ? 2.4 : 1.65) + (Math.random() - 0.5) * 0.32,
      isBus ? 1.15 : 0.72,
      -fwdZ * (isBus ? 2.4 : 1.65) + (Math.random() - 0.5) * 0.32
    );

    this.exhaustSystem.emit(this._exhaustTmp, {
      vel: this._exhaustVelTmp,
      color: isBus ? 0x9ca3af : isStartup ? 0xe2e8f0 : 0xcbd5e1,
      size: isBus ? 0.38 : isBike ? 0.16 : 0.25,
      grow: isBus ? 1.75 : 1.4,
      life: isStartup ? 1.05 : 0.78,
      opacity: isStartup ? 0.62 : 0.42
    });
  }

  _updateEntryAndExhaust(dt, throttle = 0) {
    if (this.entryAnimTimer > 0) {
      this.entryAnimTimer = Math.max(0, this.entryAnimTimer - dt);
      const elapsed = this.entryAnimDuration - this.entryAnimTimer;
      const maxOpenRad = -1.134; // ~65 deg outward

      let doorFactor = 0;
      if (elapsed < 0.32) {
        doorFactor = elapsed / 0.32;
      } else if (elapsed < 0.52) {
        doorFactor = 1;
      } else if (elapsed < 0.8) {
        doorFactor = 1 - (elapsed - 0.52) / 0.28;
      }

      if (this.driverDoorPivot) {
        this.driverDoorPivot.rotation.y = maxOpenRad * doorFactor;
      }
      for (const pd of this.passengerDoorPivots) {
        pd.pivot.rotation.y = pd.openAngle * doorFactor;
      }

      if (this._driverAnchorBasePos) {
        const seatDrop =
          elapsed < 0.25 ? 1 : elapsed < 0.68 ? 1 - (elapsed - 0.25) / 0.43 : 0;
        this.driverAnchor.position.y = this._driverAnchorBasePos.y + 0.16 * seatDrop;
      }

      if (elapsed >= 0.8 && !this._doorLatchPlayed) {
        this._doorLatchPlayed = true;
        this.vehicleAudio?.playDoorLatch?.();
        this.vehicleAudio?.playEngineCrank?.(this.variant);
      }

      if (elapsed >= 0.8 && this._crankExhaustRemaining > 0) {
        this._crankExhaustCooldown -= dt;
        if (this._crankExhaustCooldown <= 0) {
          this._emitExhaustPuff(true);
          this._crankExhaustRemaining--;
          this._crankExhaustCooldown = 0.09;
        }
      }
    } else {
      if (this.driverDoorPivot && Math.abs(this.driverDoorPivot.rotation.y) > 0.001) {
        this.driverDoorPivot.rotation.y = 0;
      }
      for (const pd of this.passengerDoorPivots) {
        if (Math.abs(pd.pivot.rotation.y) > 0.001) pd.pivot.rotation.y = 0;
      }
      if (this._crankExhaustRemaining > 0) {
        this._crankExhaustCooldown -= dt;
        if (this._crankExhaustCooldown <= 0) {
          this._emitExhaustPuff(true);
          this._crankExhaustRemaining--;
          this._crankExhaustCooldown = 0.09;
        }
      }
    }

    if (this.isOccupied && this._crankExhaustRemaining === 0 && this.fuel > 0) {
      this._drivingExhaustTimer += dt;
      const interval = Math.abs(throttle) > 0.1 || Math.abs(this.speed) > 1.5 ? 0.22 : 0.65;
      if (this._drivingExhaustTimer >= interval) {
        this._drivingExhaustTimer = 0;
        this._emitExhaustPuff(false);
      }
    }
  }

  _despawnAbandoned() {
    if (this.isDespawned) return;
    this.isDespawned = true;
    this.speed = 0;
    this.isBraking = false;

    this.scene?.remove(this.mesh);

    if (this.collisionSystem?.vehicles) {
      const vIdx = this.collisionSystem.vehicles.indexOf(this);
      if (vIdx !== -1) {
        this.collisionSystem.vehicles.splice(vIdx, 1);
      }
    }

    if (this.interactable) {
      this.interactable.isEnabled = () => false;
      if (this.collisionSystem?.interactables) {
        const iIdx = this.collisionSystem.interactables.indexOf(this.interactable);
        if (iIdx !== -1) {
          this.collisionSystem.interactables.splice(iIdx, 1);
        }
      }
    }

    this.onAbandonedDespawn?.(this);
  }

  update(dt, input) {
    if (this.isDespawned) return;

    if (!this.isOccupied) {
      if (this.hasBeenDrivenByPlayer) {
        const limit = this.isMissionActive?.() ? 30.0 : 10.0;
        this.abandonedTimer += dt;
        if (this.abandonedTimer >= limit) {
          this._despawnAbandoned();
          return;
        }
      }
      if (this.isTraffic) return;
      // Gently bleed residual roll when parked
      if (Math.abs(this.speed) > 0.05) {
        this.speed = THREE.MathUtils.lerp(this.speed, 0, 1 - Math.exp(-5 * dt));
        this._advancePhysics(dt, 0, false, 0);
      } else {
        this.speed = 0;
      }
      this.pitchAngle = THREE.MathUtils.lerp(this.pitchAngle, 0, 1 - Math.exp(-8 * dt));
      this.visualBody.rotation.x = this.pitchAngle;
      if (this.type === 'bike') {
        this.leanAngle = THREE.MathUtils.lerp(this.leanAngle, 0.08, 1 - Math.exp(-8 * dt));
        this.visualBody.rotation.z = this.leanAngle;
      } else {
        this.visualBody.rotation.z = THREE.MathUtils.lerp(
          this.visualBody.rotation.z,
          0,
          1 - Math.exp(-8 * dt)
        );
      }
      return;
    }

    if (input.consumeHorn?.()) {
      this.onHorn?.(this.type);
    }

    const drive = input.getDriveAxis ? input.getDriveAxis() : { steer: -input.getMovementAxis().x, throttle: input.getMovementAxis().y };
    const throttle = drive.throttle;
    const steerInput = drive.steer;
    const handbrake = input.isBraking();

    // Condition & fuel multipliers keep driving responsive without hard-locking exploration
    const conditionFactor = 0.72 + (this.condition / 100) * 0.28;
    const fuelFactor = this.fuel > 0 ? 1 : 0.45;
    const effectiveMaxSpeed = this.maxSpeed * conditionFactor * fuelFactor;
    const effectiveAccel = this.acceleration * conditionFactor * fuelFactor;

    let accelCommand = 0;
    // Acceleration / Braking / Reverse
    if (handbrake) {
      this.speed = THREE.MathUtils.lerp(this.speed, 0, 1 - Math.exp(-9.5 * dt));
      accelCommand = Math.abs(this.speed) > 0.8 ? -Math.sign(this.speed) * 1.15 : 0;
    } else if (throttle > 0.02) {
      const rate = this.speed < 0 ? this.brakeDecel : effectiveAccel;
      this.speed = Math.min(effectiveMaxSpeed, this.speed + rate * throttle * dt);
      accelCommand = throttle;
    } else if (throttle < -0.02) {
      if (this.speed > 0.5) {
        this.speed = Math.max(0, this.speed - this.brakeDecel * Math.abs(throttle) * dt);
        accelCommand = -1.0;
      } else {
        this.speed = Math.max(
          -this.maxReverseSpeed,
          this.speed - effectiveAccel * 0.65 * Math.abs(throttle) * dt
        );
        accelCommand = -0.5;
      }
    } else {
      this.speed = THREE.MathUtils.lerp(this.speed, 0, 1 - Math.exp(-this.drag * 0.35 * dt));
      if (Math.abs(this.speed) < 0.04) this.speed = 0;
    }

    // Subtle fuel consumption when applying engine throttle
    if (Math.abs(throttle) > 0.05 && this.fuel > 0) {
      this.fuel = Math.max(0, this.fuel - 0.16 * Math.abs(throttle) * dt);
    }

    // Gear state indicator (P / R / N / D)
    if (handbrake && Math.abs(this.speed) < 0.4) {
      this.gear = 'P';
    } else if (this.speed < -0.25 || (throttle < -0.1 && Math.abs(this.speed) <= 0.5)) {
      this.gear = 'R';
    } else if (this.speed > 0.25 || throttle > 0.1) {
      this.gear = 'D';
    } else {
      this.gear = 'N';
    }

    // Brake light feedback
    this.isBraking = handbrake || (throttle < -0.05 && this.speed > 0.25);
    if (this.taillightMat) {
      this.taillightMat.emissiveIntensity = this.isBraking ? 2.8 : 0.9;
    }
    if (this.brakeBarMat) {
      this.brakeBarMat.emissiveIntensity = this.isBraking ? 3.2 : 0.45;
    }

    this._updateEntryAndExhaust(dt, throttle);
    this._advancePhysics(dt, steerInput, handbrake, accelCommand);
  }

  _advancePhysics(dt, steerInput, handbrake, accelCommand = 0) {
    // Visual steering angle
    const targetSteer = steerInput * 0.45;
    this.steerAngle = THREE.MathUtils.lerp(this.steerAngle, targetSteer, 1 - Math.exp(-12 * dt));

    // Steering effectiveness scales smoothly with movement speed
    const speedFactor = Math.min(1, Math.abs(this.speed) / 4.2);
    const reverseSign = this.speed >= -0.05 ? 1 : -1;
    const driftBoost = handbrake ? 1.35 : 1.0;

    if (Math.abs(this.speed) > 0.12) {
      this.yaw += steerInput * this.turnRate * speedFactor * reverseSign * driftBoost * dt;
    }

    // Move along facing vector
    const fwdX = Math.sin(this.yaw);
    const fwdZ = Math.cos(this.yaw);
    this.position.x += fwdX * this.speed * dt;
    this.position.z += fwdZ * this.speed * dt;

    // Collisions against buildings, props, other vehicles, and curbs
    const preImpactSpeed = Math.abs(this.speed);
    const { collided, groundY } = this.collisionSystem.resolveVehicle(this);
    if (collided) {
      if (preImpactSpeed > 1.8) {
        this.bounceVel -= Math.min(0.65, preImpactSpeed * 0.032);
        this.onImpact?.(Math.min(1, preImpactSpeed / 24), this);
      }
      if (preImpactSpeed > 4.5) {
        this.condition = Math.max(15, this.condition - Math.min(14, (preImpactSpeed - 4.0) * 0.65));
      }
      this.speed = preImpactSpeed > 1.2 ? this.speed * -0.22 : 0;
    }

    // Road/curb ground transition impulse for suspension bounce
    const groundDelta = groundY - this._lastGroundY;
    if (Math.abs(groundDelta) > 0.03 && preImpactSpeed > 1.5) {
      this.bounceVel -= THREE.MathUtils.clamp(groundDelta * 2.4, -0.5, 0.5);
    }
    this._lastGroundY = groundY;
    this.position.y = THREE.MathUtils.lerp(this.position.y, groundY, 1 - Math.exp(-16 * dt));

    // Apply strong hydrodynamic drag when driven into deep water (ignoring elevated bridges/piers)
    const waterZone = this.collisionSystem.getWaterZoneAt?.(this.position.x, this.position.z);
    if (
      waterZone &&
      waterZone.waterY - waterZone.bedY > 0.8 &&
      (groundY < waterZone.waterY || groundY <= 0.01)
    ) {
      this.speed = THREE.MathUtils.lerp(this.speed, 0, 1 - Math.exp(-7.5 * dt));
      if (Math.abs(this.speed) < 0.04) this.speed = 0;
    }

    // Wheel spin & front steering
    this.wheelSpin += (this.speed * dt) / this.wheelRadius;
    for (const pivot of this.frontWheelPivots) {
      pivot.rotation.y = this.steerAngle;
    }
    for (const w of this.spinningWheels) {
      w.rotation.x = this.wheelSpin;
    }

    // Vertical suspension spring-damper bounce + subtle engine idle vibration
    const springForce = -this.bounceOffset * (this.suspensionStiff * 4.5) - this.bounceVel * 9.5;
    this.bounceVel += springForce * dt;
    this.bounceOffset = THREE.MathUtils.clamp(this.bounceOffset + this.bounceVel * dt, -0.09, 0.09);
    this._idleVibPhase += dt * (this.type === 'bike' ? 48 : this.variant === 'bus' ? 32 : 38);
    const idleVib =
      this.isOccupied && this.entryAnimTimer <= 0.3 && this.fuel > 0
        ? Math.sin(this._idleVibPhase) *
          (this.type === 'bike' ? 0.0042 : this.variant === 'bus' ? 0.0034 : 0.0022)
        : 0;
    this.visualBody.position.y = this.bounceOffset + idleVib;

    // Longitudinal suspension pitch (squat under accel, nose-dive under brake)
    const targetPitch =
      this.type === 'bike'
        ? THREE.MathUtils.clamp(accelCommand * -0.055, -0.06, 0.06)
        : THREE.MathUtils.clamp(accelCommand * -0.032, -0.04, 0.04);
    this.pitchAngle = THREE.MathUtils.lerp(this.pitchAngle, targetPitch, 1 - Math.exp(-10 * dt));
    this.visualBody.rotation.x = this.pitchAngle;

    // Lateral roll / bike lean into turns
    if (this.type === 'bike') {
      const targetLean = this.isOccupied ? -steerInput * speedFactor * 0.42 : 0.08;
      this.leanAngle = THREE.MathUtils.lerp(this.leanAngle, targetLean, 1 - Math.exp(-9 * dt));
      this.visualBody.rotation.z = this.leanAngle;
    } else {
      const rollFactor = this.variant === 'suv' || this.variant === 'pickup' ? 0.058 : 0.038;
      const targetRoll = steerInput * speedFactor * rollFactor;
      this.visualBody.rotation.z = THREE.MathUtils.lerp(
        this.visualBody.rotation.z,
        targetRoll,
        1 - Math.exp(-10 * dt)
      );
    }

    this.syncMeshTransform();
  }

  syncMeshTransform() {
    this.mesh.position.copy(this.position);
    this.mesh.rotation.y = this.yaw;
  }
}
