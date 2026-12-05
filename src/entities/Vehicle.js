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
    this.variant = config.variant || 'sedan'; // 'sedan' | 'sport' | 'suv' | 'pickup' | 'sportbike' | 'cruiser'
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
    this.isBraking = false;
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

    this.frontWheelPivots = [];
    this.spinningWheels = [];
    this.headlightMat = null;
    this.taillightMat = null;
    this.brakeBarMat = null;

    this.mesh = new THREE.Group();
    this.visualBody = new THREE.Group();
    this.mesh.add(this.visualBody);

    this.riderAnchor = new THREE.Group();
    this.visualBody.add(this.riderAnchor);

    if (this.type === 'bike') {
      this._buildBikeMesh();
    } else {
      this._buildCarMesh();
    }

    this.syncMeshTransform();
    this.scene.add(this.mesh);
    this.collisionSystem.registerVehicle(this);

    this.collisionSystem.registerInteractable({
      position: this.position,
      prompt: `Drive ${this.modelName}`,
      isEnabled: () => !this.isOccupied,
      onInteract: (player) => {
        player.enterVehicle(this);
        return `Driving ${this.modelName} — [W/S] Throttle/Brake, [A/D] Steer, [SPACE] Handbrake, [E] Exit`;
      }
    });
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
        halfExtents: { x: 0.55, z: 1.25 }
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
        halfExtents: { x: 1.0, z: 2.26 }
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
        halfExtents: { x: 1.04, z: 2.3 }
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
        halfExtents: { x: 1.04, z: 2.34 }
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
      halfExtents: { x: 1.0, z: 2.25 }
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
      color: 0x0b1320,
      roughness: 0.08,
      metalness: 0.9,
      envMapIntensity: 1.5
    });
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
    const cabinH = isSuv || isPickup ? 0.66 : isSport ? 0.44 : 0.56;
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

    // Cabin roof
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.66, cabinH, cabinLen), paintMat);
    cabin.position.set(0, chassisBaseY + bodyH + cabinH / 2 - 0.04, cabinZ);
    cabin.castShadow = true;
    this.visualBody.add(cabin);

    if (isSuv) {
      for (const rx of [-0.66, 0.66]) {
        const rack = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, cabinLen * 0.82), trimMat);
        rack.position.set(rx, chassisBaseY + bodyH + cabinH + 0.01, cabinZ);
        this.visualBody.add(rack);
      }
    }

    // Tinted glass greenhouse
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.7, cabinH * 0.74, cabinLen - 0.16), glassMat);
    glass.position.set(0, chassisBaseY + bodyH + cabinH * 0.44, cabinZ);
    this.visualBody.add(glass);

    // Sloped front windshield & rear window accents
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.08, 0.78), glassMat);
    windshield.position.set(0, chassisBaseY + bodyH + cabinH * 0.44, cabinZ + cabinLen / 2 + 0.14);
    windshield.rotation.x = 0.52;
    this.visualBody.add(windshield);

    if (!isPickup) {
      const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.08, 0.68), glassMat);
      rearGlass.position.set(0, chassisBaseY + bodyH + cabinH * 0.44, cabinZ - cabinLen / 2 - 0.12);
      rearGlass.rotation.x = isSuv ? -1.15 : -0.58;
      this.visualBody.add(rearGlass);
    }

    // Front grille + chrome trim
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.24, 0.08), trimMat);
    grille.position.set(0, chassisBaseY + 0.22, 2.23);
    const grilleBar = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.04, 0.09), chromeMat);
    grilleBar.position.set(0, chassisBaseY + 0.24, 2.24);
    this.visualBody.add(grille, grilleBar);

    // Side mirrors & door handles
    for (const side of [-0.95, 0.95]) {
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.14), paintMat);
      mirror.position.set(side, chassisBaseY + bodyH + 0.05, 0.65);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.2), chromeMat);
      handle.position.set(side * 1.02, chassisBaseY + bodyH * 0.74, 0.08);
      this.visualBody.add(mirror, handle);
    }

    // Dual exhaust tips
    for (const ex of [-0.52, 0.52]) {
      const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.16, 10), chromeMat);
      exhaust.rotation.x = Math.PI / 2;
      exhaust.position.set(ex, chassisBaseY - 0.04, -2.28);
      this.visualBody.add(exhaust);
    }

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

    // Frame & engine block
    const engine = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.42, 0.78), frameMat);
    engine.position.set(0, 0.54, 0);
    engine.castShadow = true;
    this.visualBody.add(engine);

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

    // Exhaust pipes
    for (const sx of [-0.22, 0.22]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.9, 10), chromeMat);
      pipe.rotation.x = Math.PI / 2 - 0.12;
      pipe.position.set(sx, 0.42, -0.45);
      this.visualBody.add(pipe);
    }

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
    const sideDist = this.type === 'bike' ? 1.35 : 2.3;
    const endDist = this.type === 'bike' ? 1.95 : 2.95;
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

  setOccupied(occupied) {
    this.isOccupied = occupied;
    if (this.headlightMat) {
      this.headlightMat.emissiveIntensity = occupied ? 1.85 : 0.65;
    }
    if (!occupied) {
      this.steerAngle = 0;
      this.isBraking = false;
      this.gear = 'P';
      if (this.taillightMat) this.taillightMat.emissiveIntensity = 0.6;
      if (this.brakeBarMat) this.brakeBarMat.emissiveIntensity = 0.25;
    } else {
      this.gear = 'N';
    }
  }

  update(dt, input) {
    if (!this.isOccupied) {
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

    // Wheel spin & front steering
    const wheelR = this.variant === 'suv' || this.variant === 'pickup' ? 0.39 : 0.34;
    this.wheelSpin += (this.speed * dt) / wheelR;
    for (const pivot of this.frontWheelPivots) {
      pivot.rotation.y = this.steerAngle;
    }
    for (const w of this.spinningWheels) {
      w.rotation.x = this.wheelSpin;
    }

    // Vertical suspension spring-damper bounce
    const springForce = -this.bounceOffset * (this.suspensionStiff * 4.5) - this.bounceVel * 9.5;
    this.bounceVel += springForce * dt;
    this.bounceOffset = THREE.MathUtils.clamp(this.bounceOffset + this.bounceVel * dt, -0.09, 0.09);
    this.visualBody.position.y = this.bounceOffset;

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
