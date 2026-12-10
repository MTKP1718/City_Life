import * as THREE from 'three';

/**
 * Flyable Regional Jet Airplane entity (~16m long x 14m wingspan) with contoured fuselage,
 * translucent cockpit revealing the seated pilot, cabin windows, retractable airstair & door,
 * swept wings with winglets, twin spinning turbofan engines, retractable tricycle landing gear,
 * runway takeoff physics, banking flight, and KeyL auto-land flare.
 */
export class Airplane {
  constructor(scene, collisionSystem, config = {}) {
    this.scene = scene;
    this.collisionSystem = collisionSystem;

    this.type = 'airplane';
    this.variant = 'jet';
    this.isTraffic = false;
    this.isPermanentAircraft = config.isPermanentAircraft !== false;
    this.modelName = config.modelName || 'Bayjet Regional 100';
    this.categoryLabel = 'PLANE';
    this.color = config.color ?? 0xf8fafc;

    this.position = new THREE.Vector3(config.x || 0, config.y ?? 0.05, config.z || 0);
    this.spawnPosition = this.position.clone();
    this.yaw = config.rotY ?? Math.PI / 2;

    // Flight & taxi kinematics
    this.speed = 0;
    this.vy = 0;
    this.maxSpeed = 42;
    this.maxReverseSpeed = 6;
    this.maxAltitude = 82;
    this.takeoffSpeed = 17;
    this.stallSpeed = 13.5;

    this.steerAngle = 0;
    this.pitchAngle = 0;
    this.leanAngle = 0;
    this.wheelSpin = 0;
    this.turbineRpm = 0;
    this.fanSpin = 0;
    this.isAirborne = false;
    this.isBraking = false;
    this.gearExtended = true;
    this.autoLanding = false;

    this.isOccupied = false;
    this.hasBeenDrivenByPlayer = false;
    this.isDespawned = false;
    this.abandonedTimer = 0;
    this.fuel = 100;
    this.condition = 100;

    this.exhaustSystem = config.exhaustSystem || null;
    this.vehicleAudio = config.vehicleAudio || null;
    this.onPlayerBoard = config.onPlayerBoard || null;
    this.onImpact = config.onImpact || null;
    this.onHorn = config.onHorn || null;
    this.isMissionActive = config.isMissionActive || null;
    this.onAbandonedDespawn = config.onAbandonedDespawn || null;

    this.collisionRadius = 2.6;
    this.height = 4.6;
    this.halfExtents = { x: 2.2, z: 7.8 };

    this._elapsed = 0;
    this._startupTimer = 0;
    this._vaporAccum = 0;
    this._gearDeploy = 1;
    this._stairDeploy = 1;

    this._intakeFans = [];
    this._gearWheels = [];
    this._noseGearPivot = null;
    this._boardingDoorPivot = null;
    this._airstairPivot = null;
    this._beaconRedMat = null;
    this._beaconGreenMat = null;
    this._strobeMat = null;
    this._landingLightMat = null;

    this._boardInteractLocal = new THREE.Vector3(1.55, 0.9, 3.85);
    this._boardInteractWorld = new THREE.Vector3();
    this._tmpQuat = new THREE.Quaternion();
    this._upAxis = new THREE.Vector3(0, 1, 0);

    this.mesh = new THREE.Group();
    this.visualBody = new THREE.Group();
    this.mesh.add(this.visualBody);

    // Seated pilot anchor visible inside cockpit windshield
    this.pilotAnchor = new THREE.Group();
    this.pilotAnchor.position.set(0.32, 1.35, 5.2);
    this.visualBody.add(this.pilotAnchor);
    this.driverAnchor = this.pilotAnchor;
    this.riderAnchor = this.pilotAnchor;

    this.retractableGearGroup = new THREE.Group();
    this.visualBody.add(this.retractableGearGroup);

    this._buildAirplaneMesh();
    this.syncMeshTransform();

    this.scene?.add(this.mesh);
    this.collisionSystem?.registerVehicle?.(this);

    this.interactable = {
      position: this._boardInteractWorld,
      priority: 1.4,
      prompt: () => 'Fly ' + this.modelName,
      isEnabled: () => !this.isOccupied && !this.isDespawned,
      onInteract: (player) => {
        if (this.isDespawned) return '';
        player.enterVehicle(this);
        return `Flying ${this.modelName} — [W/S] Throttle, [A/D] Bank/Steer, [SPACE] Climb/Takeoff, [SHIFT/C] Descend, [L] Auto-Land, [E] Exit`;
      }
    };
    this.collisionSystem?.registerInteractable?.(this.interactable);
  }

  _buildAirplaneMesh() {
    const bodyMat = new THREE.MeshStandardMaterial({
      color: this.color,
      roughness: 0.2,
      metalness: 0.38,
      envMapIntensity: 1.2
    });
    const liveryBlueMat = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      roughness: 0.25,
      metalness: 0.42
    });
    const navyMat = new THREE.MeshStandardMaterial({
      color: 0x1e3a8a,
      roughness: 0.3,
      metalness: 0.45
    });
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.46,
      metalness: 0.72
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.18,
      metalness: 0.9
    });
    const tireMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.88
    });
    const interiorMat = new THREE.MeshStandardMaterial({
      color: 0x161c24,
      roughness: 0.84
    });
    const seatMat = new THREE.MeshStandardMaterial({
      color: 0x263140,
      roughness: 0.78
    });
    const cockpitGlassMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      roughness: 0.08,
      metalness: 0.35,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const cabinWindowMat = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.5,
      roughness: 0.15
    });
    const avionicsMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.85
    });

    this._beaconRedMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 0.9
    });
    this._beaconGreenMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x16a34a,
      emissiveIntensity: 0.9
    });
    this._strobeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xf8fafc,
      emissiveIntensity: 0.8
    });
    this._landingLightMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfef3c7,
      emissiveIntensity: 0.65
    });

    const fuseY = 2.05;

    // 1. Sleek Fuselage (~16m long: z = -7.8..+8.2)
    const mainTube = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.02, 9.6, 18), bodyMat);
    mainTube.rotation.x = Math.PI / 2;
    mainTube.position.set(0, fuseY, -0.4);
    mainTube.castShadow = true;
    mainTube.receiveShadow = true;
    this.visualBody.add(mainTube);

    // Lower belly fairing
    const bellyFairing = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.55, 6.2), bodyMat);
    bellyFairing.position.set(0, fuseY - 0.82, 0.1);
    this.visualBody.add(bellyFairing);

    // Livery cheatline stripes along fuselage sides
    for (const sx of [-1.01, 1.01]) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.2, 9.4), liveryBlueMat);
      stripe.position.set(sx, fuseY - 0.08, -0.4);
      this.visualBody.add(stripe);
    }

    // Tapered Aft Tail Cone (z = -5.2 to -7.8)
    const tailCone = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 1.02, 2.8, 16), bodyMat);
    tailCone.rotation.x = Math.PI / 2;
    tailCone.position.set(0, fuseY + 0.12, -6.55);
    tailCone.castShadow = true;
    this.visualBody.add(tailCone);

    // Forward Cockpit Section (lower tub so translucent windshield reveals pilotAnchor at (0.32, 1.35, 5.2))
    const cockpitFloor = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.62, 2.5), bodyMat);
    cockpitFloor.position.set(0, fuseY - 0.45, 5.55);
    cockpitFloor.castShadow = true;
    this.visualBody.add(cockpitFloor);

    const cockpitRoof = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.18, 1.45), bodyMat);
    cockpitRoof.position.set(0, fuseY + 0.9, 4.95);
    this.visualBody.add(cockpitRoof);

    // Nose Cone & Radome (z = +6.5 to +8.2)
    const noseMid = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.96, 1.25, 16), bodyMat);
    noseMid.rotation.x = Math.PI / 2;
    noseMid.position.set(0, fuseY - 0.18, 6.95);
    noseMid.castShadow = true;
    const noseTip = new THREE.Mesh(new THREE.ConeGeometry(0.56, 1.05, 16), navyMat);
    noseTip.rotation.x = Math.PI / 2;
    noseTip.position.set(0, fuseY - 0.24, 8.05);
    this.visualBody.add(noseMid, noseTip);

    // Translucent Cockpit Windshield & Side Windows
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.05, 1.48), cockpitGlassMat);
    windshield.position.set(0, fuseY + 0.48, 6.08);
    windshield.rotation.x = 0.72;
    this.visualBody.add(windshield);

    for (const sx of [-0.74, 0.74]) {
      const sideCockpitGlass = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.68, 1.72), cockpitGlassMat);
      sideCockpitGlass.position.set(sx, fuseY + 0.35, 5.3);
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.85, 0.09), darkMetalMat);
      pillar.position.set(sx * 0.9, fuseY + 0.42, 5.95);
      pillar.rotation.x = 0.55;
      this.visualBody.add(sideCockpitGlass, pillar);
    }

    // Cockpit Interior: Dual Pilot Seats, Instrument Dash & Control Yoke
    for (const sx of [-0.32, 0.32]) {
      const seatPan = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.44), seatMat);
      seatPan.position.set(sx, fuseY - 0.02, 5.18);
      const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.65, 0.1), seatMat);
      seatBack.position.set(sx, fuseY + 0.32, 4.96);
      seatBack.rotation.x = -0.14;
      this.visualBody.add(seatPan, seatBack);
    }
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.34, 0.38), interiorMat);
    dash.position.set(0, fuseY + 0.08, 5.92);
    const mfd = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 0.05), avionicsMat);
    mfd.position.set(0, fuseY + 0.18, 5.72);
    const yoke = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.02, 6, 12), darkMetalMat);
    yoke.position.set(0.32, fuseY + 0.16, 5.56);
    this.visualBody.add(dash, mfd, yoke);

    // Cabin Row Windows (9 per side along passenger cabin z = -4.2 .. +3.2)
    for (const sx of [-0.99, 0.99]) {
      for (let i = 0; i < 9; i++) {
        const wz = -4.1 + i * 0.88;
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.26, 0.36), cabinWindowMat);
        win.position.set(sx, fuseY + 0.24, wz);
        this.visualBody.add(win);
      }
    }

    // 2. Side Boarding Door + Retractable Airstair (+X port side, z = 3.85)
    this._boardingDoorPivot = new THREE.Group();
    this._boardingDoorPivot.position.set(1.0, fuseY - 0.55, 3.45);
    const cabinDoor = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.38, 0.78), bodyMat);
    cabinDoor.position.set(0, 0.69, 0.39);
    const doorWin = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.3, 0.26), cabinWindowMat);
    doorWin.position.set(0, 1.0, 0.39);
    this._boardingDoorPivot.add(cabinDoor, doorWin);
    this.visualBody.add(this._boardingDoorPivot);

    this._airstairPivot = new THREE.Group();
    this._airstairPivot.position.set(1.0, fuseY - 0.65, 3.85);
    const stairStringerL = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.08, 0.06), chromeMat);
    stairStringerL.position.set(0.85, -0.62, -0.34);
    stairStringerL.rotation.z = -0.68;
    const stairStringerR = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.08, 0.06), chromeMat);
    stairStringerR.position.set(0.85, -0.62, 0.34);
    stairStringerR.rotation.z = -0.68;
    this._airstairPivot.add(stairStringerL, stairStringerR);
    for (let s = 0; s < 5; s++) {
      const t = (s + 0.5) / 5;
      const step = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.68), darkMetalMat);
      step.position.set(0.2 + t * 1.28, -0.14 - t * 1.05, 0);
      this._airstairPivot.add(step);
    }
    this.visualBody.add(this._airstairPivot);

    // 3. Swept Main Wings (14m wingspan: x = -7.0 .. +7.0) + Winglets + Nav Beacons
    const wingCenterBox = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.28, 3.2), bodyMat);
    wingCenterBox.position.set(0, fuseY - 0.62, 0.1);
    this.visualBody.add(wingCenterBox);

    for (const sx of [-1, 1]) {
      const wingPanel = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.16, 2.2), bodyMat);
      wingPanel.position.set(sx * 3.85, fuseY - 0.52, -0.45);
      wingPanel.rotation.y = sx * -0.26;
      wingPanel.rotation.z = sx * 0.05;
      wingPanel.castShadow = true;
      wingPanel.receiveShadow = true;
      this.visualBody.add(wingPanel);

      const wingEdge = new THREE.Mesh(new THREE.BoxGeometry(6.1, 0.08, 0.25), chromeMat);
      wingEdge.position.set(sx * 3.85, fuseY - 0.52, 0.62);
      wingEdge.rotation.y = sx * -0.26;
      wingEdge.rotation.z = sx * 0.05;
      this.visualBody.add(wingEdge);

      // Upturned winglets
      const winglet = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.82, 0.68), liveryBlueMat);
      winglet.position.set(sx * 6.95, fuseY - 0.02, -1.25);
      winglet.rotation.z = sx * -0.22;
      winglet.castShadow = true;
      this.visualBody.add(winglet);

      // Wingtip nav beacon (Port +X = Red or Green; matching Helicopter/aircraft: +X port = Red, -X starboard = Green)
      const navLight = new THREE.Mesh(
        new THREE.SphereGeometry(0.08, 8, 8),
        sx > 0 ? this._beaconRedMat : this._beaconGreenMat
      );
      navLight.position.set(sx * 7.04, fuseY + 0.36, -1.28);
      this.visualBody.add(navLight);

      // Wing root landing light
      const landLight = new THREE.Mesh(new THREE.CircleGeometry(0.11, 10), this._landingLightMat);
      landLight.position.set(sx * 1.45, fuseY - 0.55, 1.38);
      this.visualBody.add(landLight);
    }

    // 4. Twin Under-Wing Turbofan Nacelles with Spinning Intake Blades
    for (const sx of [-1, 1]) {
      const ex = sx * 2.55;
      const ey = fuseY - 1.02;
      const ez = 0.55;

      const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.56, 1.25), chromeMat);
      pylon.position.set(ex, ey + 0.42, ez - 0.15);
      this.visualBody.add(pylon);

      const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.42, 1.85, 16), bodyMat);
      nacelle.rotation.x = Math.PI / 2;
      nacelle.position.set(ex, ey, ez);
      nacelle.castShadow = true;
      this.visualBody.add(nacelle);

      const nacelleStripe = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.47, 0.32, 16), liveryBlueMat);
      nacelleStripe.rotation.x = Math.PI / 2;
      nacelleStripe.position.set(ex, ey, ez + 0.45);
      this.visualBody.add(nacelleStripe);

      const intakeRing = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.055, 8, 18), chromeMat);
      intakeRing.position.set(ex, ey, ez + 0.92);
      this.visualBody.add(intakeRing);

      const exhaustNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 0.46, 14), darkMetalMat);
      exhaustNozzle.rotation.x = Math.PI / 2;
      exhaustNozzle.position.set(ex, ey, ez - 1.05);
      this.visualBody.add(exhaustNozzle);

      // Spinning multi-blade intake fan
      const fanGroup = new THREE.Group();
      fanGroup.position.set(ex, ey, ez + 0.8);
      const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 10), chromeMat);
      spinner.rotation.x = Math.PI / 2;
      spinner.position.z = 0.08;
      fanGroup.add(spinner);
      for (let b = 0; b < 8; b++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.36, 0.02), darkMetalMat);
        const angle = (b * Math.PI) / 4;
        blade.position.set(Math.cos(angle) * 0.2, Math.sin(angle) * 0.2, 0);
        blade.rotation.z = angle;
        blade.rotation.y = 0.32;
        fanGroup.add(blade);
      }
      this.visualBody.add(fanGroup);
      this._intakeFans.push(fanGroup);
    }

    // 5. Vertical Tail Fin & Horizontal Stabilizers
    const vertFin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.35, 1.75), navyMat);
    vertFin.position.set(0, fuseY + 1.48, -6.55);
    vertFin.rotation.x = -0.34;
    vertFin.castShadow = true;
    const finStripe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.7, 0.42), liveryBlueMat);
    finStripe.position.set(0, fuseY + 1.55, -6.15);
    finStripe.rotation.x = -0.34;
    const tailStrobe = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), this._strobeMat);
    tailStrobe.position.set(0, fuseY + 2.55, -7.2);
    this.visualBody.add(vertFin, finStripe, tailStrobe);

    for (const sx of [-1, 1]) {
      const hStab = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.1, 1.02), bodyMat);
      hStab.position.set(sx * 1.28, fuseY + 0.35, -6.78);
      hStab.rotation.y = sx * -0.32;
      hStab.castShadow = true;
      this.visualBody.add(hStab);
    }

    // 6. Retractable 3-Point Tricycle Landing Gear (`retractableGearGroup`)
    // Nose gear (steerable) at (0, 0..1.35, 5.5)
    this._noseGearPivot = new THREE.Group();
    this._noseGearPivot.position.set(0, 1.25, 5.5);
    const noseStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.0, 8), chromeMat);
    noseStrut.position.y = -0.5;
    this._noseGearPivot.add(noseStrut);
    for (const wx of [-0.14, 0.14]) {
      const nWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.12, 14), tireMat);
      nWheel.rotation.z = Math.PI / 2;
      nWheel.position.set(wx, -1.01, 0);
      nWheel.castShadow = true;
      this._noseGearPivot.add(nWheel);
      this._gearWheels.push(nWheel);
    }
    this.retractableGearGroup.add(this._noseGearPivot);

    // Main landing gear bogies at (±1.55, 0..1.35, -0.45)
    for (const sx of [-1, 1]) {
      const mainStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.1, 8), chromeMat);
      mainStrut.position.set(sx * 1.55, 0.85, -0.45);
      this.retractableGearGroup.add(mainStrut);
      for (const wx of [-0.17, 0.17]) {
        const mWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.15, 14), tireMat);
        mWheel.rotation.z = Math.PI / 2;
        mWheel.position.set(sx * 1.55 + wx, 0.32, -0.45);
        mWheel.castShadow = true;
        this.retractableGearGroup.add(mWheel);
        this._gearWheels.push(mWheel);
      }
    }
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
    const c = Math.abs(Math.cos(this.yaw));
    const s = Math.abs(Math.sin(this.yaw));
    const hx = c * this.halfExtents.x + s * this.halfExtents.z;
    const hz = s * this.halfExtents.x + c * this.halfExtents.z;
    return {
      minX: this.position.x - hx,
      maxX: this.position.x + hx,
      minY: this.position.y,
      maxY: this.position.y + this.height,
      minZ: this.position.z - hz,
      maxZ: this.position.z + hz,
      tag: 'vehicle',
      steppable: false
    };
  }

  getExitPosition() {
    if (this.isDespawned) return this.position.clone();

    const offsets = [
      new THREE.Vector3(2.8, 0, 3.8), // Beside port airstair
      new THREE.Vector3(-2.8, 0, 3.8),
      new THREE.Vector3(3.2, 0, 1.8),
      new THREE.Vector3(0, 0, 9.2)
    ];

    this._tmpQuat.setFromAxisAngle(this._upAxis, this.yaw);
    for (const off of offsets) {
      off.applyQuaternion(this._tmpQuat);
      const candidate = this.position.clone().add(off);
      const groundY = this.collisionSystem?.getGroundHeightAt
        ? this.collisionSystem.getGroundHeightAt(candidate.x, candidate.z, this.position.y + 1.5)
        : this.position.y;
      if (groundY - this.position.y > 0.75) continue;
      if (this.position.y - groundY > 2.5) continue;
      candidate.y = Math.max(groundY, this.position.y > 0.5 ? groundY : this.position.y);
      if (this.collisionSystem?.resolvePlayer) {
        const before = candidate.clone();
        this.collisionSystem.resolvePlayer(candidate, 0.38, 1.8);
        if (Math.hypot(candidate.x - before.x, candidate.z - before.z) < 0.75) {
          return candidate;
        }
      } else {
        return candidate;
      }
    }

    const fb = new THREE.Vector3(2.8, 0, 3.8).applyQuaternion(this._tmpQuat).add(this.position);
    fb.y = this.collisionSystem?.getGroundHeightAt
      ? this.collisionSystem.getGroundHeightAt(fb.x, fb.z, this.position.y + 1.5)
      : this.position.y;
    return fb;
  }

  getDriveHudState() {
    return {
      modelName: this.modelName,
      categoryLabel: this.categoryLabel,
      kmh: Math.round(Math.abs(this.speed) * 3.6),
      gear: this.gearExtended ? 'GEAR' : 'AIR',
      fuel: Math.round(this.fuel),
      condition: Math.round(this.condition),
      isBraking: this.isBraking
    };
  }

  _isFarFromSpawn() {
    if (!this.isPermanentAircraft) return true;
    return this.position.distanceTo(this.spawnPosition) > 18;
  }

  setOccupied(occupied) {
    if (this.isDespawned) return;
    this.isOccupied = occupied;
    this.abandonedTimer = 0;

    if (occupied) {
      this.hasBeenDrivenByPlayer = true;
      this._startupTimer = 1.6;
      this._vaporAccum = 0.15;
      this.autoLanding = false;
      this.onPlayerBoard?.(this);
      this.vehicleAudio?.playTurbineStart?.();
      if (this._landingLightMat) this._landingLightMat.emissiveIntensity = 2.0;
      this._emitTurbineVapor(2);
    } else {
      this.isBraking = false;
      this.autoLanding = false;
      this.steerAngle = 0;
      if (this._landingLightMat) this._landingLightMat.emissiveIntensity = 0.65;
    }
  }

  _despawnAbandoned() {
    if (this.isDespawned) return;
    this.isDespawned = true;
    this.speed = 0;
    this.vy = 0;
    this.turbineRpm = 0;

    this.scene?.remove(this.mesh);
    if (this.collisionSystem?.vehicles) {
      const vIdx = this.collisionSystem.vehicles.indexOf(this);
      if (vIdx !== -1) this.collisionSystem.vehicles.splice(vIdx, 1);
    }
    if (this.interactable) {
      this.interactable.isEnabled = () => false;
      if (this.collisionSystem?.interactables) {
        const iIdx = this.collisionSystem.interactables.indexOf(this.interactable);
        if (iIdx !== -1) this.collisionSystem.interactables.splice(iIdx, 1);
      }
    }
    this.onAbandonedDespawn?.(this);
  }

  _emitTurbineVapor(count = 1) {
    if (!this.exhaustSystem?.emit) return;
    this._tmpQuat.setFromAxisAngle(this._upAxis, this.yaw);
    const backX = -Math.sin(this.yaw);
    const backZ = -Math.cos(this.yaw);

    for (const sx of [-2.55, 2.55]) {
      const origin = new THREE.Vector3(sx, 1.03, -0.75)
        .applyQuaternion(this._tmpQuat)
        .add(this.position);
      for (let i = 0; i < count; i++) {
        this.exhaustSystem.emit(origin, {
          vel: new THREE.Vector3(
            backX * (2.6 + Math.random() * 1.4) + (Math.random() - 0.5) * 0.4,
            0.25 + (Math.random() - 0.5) * 0.35,
            backZ * (2.6 + Math.random() * 1.4) + (Math.random() - 0.5) * 0.4
          ),
          color: this.isAirborne ? 0xf8fafc : 0xe2e8f0,
          size: this.isAirborne ? 0.34 : 0.42,
          grow: 1.9,
          life: this.isAirborne ? 0.75 : 1.05,
          opacity: this.isAirborne ? 0.36 : 0.48
        });
      }
    }
  }

  _readControls(input) {
    if (!input) {
      return { throttle: 0, steer: 0, ascend: false, descend: false, toggleAutoLand: false };
    }
    const drive = input.getDriveAxis
      ? input.getDriveAxis()
      : {
          steer: -(input.getMovementAxis?.().x || 0),
          throttle: input.getMovementAxis?.().y || 0
        };

    const ascend = Boolean(
      input.isHeliAscend?.() ||
        input.isKeyDown?.('Space') ||
        input.virtualDrive?.handbrake
    );
    const descend = Boolean(
      input.isHeliDescend?.() ||
        input.isKeyDown?.('ShiftLeft') ||
        input.isKeyDown?.('ShiftRight') ||
        input.isKeyDown?.('KeyC') ||
        input.isKeyDown?.('ControlLeft') ||
        input.isKeyDown?.('ControlRight') ||
        input.isSprinting?.()
    );
    const toggleAutoLand = Boolean(
      input.consumeAutoLand?.() || input.consumeJustPressed?.('KeyL')
    );

    return {
      throttle: drive.throttle || 0,
      steer: drive.steer || 0,
      ascend,
      descend,
      toggleAutoLand
    };
  }

  _resolveHorizontalCollisions() {
    if (!this.collisionSystem) return;
    const pos = this.position;
    const r = this.collisionRadius;

    if (this.collisionSystem.colliders && !this.isAirborne) {
      for (let i = 0; i < this.collisionSystem.colliders.length; i++) {
        const c = this.collisionSystem.colliders[i];
        if (c.tag === 'sidewalk' || c.maxY <= 0.22 || (c.steppable && pos.y >= c.maxY - 0.65)) {
          continue;
        }
        if (c.maxY <= pos.y + 0.35 || c.minY >= pos.y + this.height) continue;
        if (pos.x + r <= c.minX || pos.x - r >= c.maxX || pos.z + r <= c.minZ || pos.z - r >= c.maxZ) {
          continue;
        }

        const closestX = Math.max(c.minX, Math.min(pos.x, c.maxX));
        const closestZ = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
        const dx = pos.x - closestX;
        const dz = pos.z - closestZ;
        const distSq = dx * dx + dz * dz;
        if (distSq < r * r) {
          if (Math.abs(this.speed) > 4.5) {
            this.onImpact?.(Math.min(1, Math.abs(this.speed) / 30), this);
            this.condition = Math.max(20, this.condition - Math.min(10, Math.abs(this.speed) * 0.35));
          }
          if (distSq > 1e-6) {
            const dist = Math.sqrt(distSq);
            const push = r - dist;
            pos.x += (dx / dist) * push;
            pos.z += (dz / dist) * push;
          } else {
            pos.x += r;
          }
          this.speed *= -0.18;
        }
      }
    }

    if (this.collisionSystem.worldBounds) {
      const b = this.collisionSystem.worldBounds;
      const pad = this.isAirborne ? 6.0 : r;
      const minX = Math.min(b.minX, this.spawnPosition.x - 16) + pad;
      const maxX = Math.max(b.maxX, this.spawnPosition.x + 16) - pad;
      const minZ = Math.min(b.minZ, this.spawnPosition.z - 16) + pad;
      const maxZ = Math.max(b.maxZ, this.spawnPosition.z + 16) - pad;
      if (pos.x < minX) {
        pos.x = minX;
        if (this.isAirborne) this.yaw += 0.04;
      } else if (pos.x > maxX) {
        pos.x = maxX;
        if (this.isAirborne) this.yaw += 0.04;
      }
      if (pos.z < minZ) {
        pos.z = minZ;
        if (this.isAirborne) this.yaw += 0.04;
      } else if (pos.z > maxZ) {
        pos.z = maxZ;
        if (this.isAirborne) this.yaw += 0.04;
      }
    }
  }

  update(dt, input) {
    if (this.isDespawned) return;
    this._elapsed += dt;

    const rawGroundY = this.collisionSystem?.getGroundHeightAt
      ? this.collisionSystem.getGroundHeightAt(this.position.x, this.position.z, this.position.y + 1.8)
      : 0;
    const minSurfaceY = Math.max(0.05, rawGroundY);

    if (!this.isOccupied) {
      if (this.hasBeenDrivenByPlayer && this._isFarFromSpawn()) {
        const limit = this.isMissionActive?.() ? 45.0 : 20.0;
        this.abandonedTimer += dt;
        if (this.abandonedTimer >= limit) {
          this._despawnAbandoned();
          return;
        }
      }

      this.turbineRpm = THREE.MathUtils.lerp(this.turbineRpm, 0, 1 - Math.exp(-1.8 * dt));
      if (this.turbineRpm < 0.02) this.turbineRpm = 0;

      if (this.position.y > minSurfaceY + 0.02) {
        this.vy = Math.max(-14, this.vy - 12 * dt);
        this.position.y += this.vy * dt;
        if (this.position.y <= minSurfaceY) {
          this.position.y = minSurfaceY;
          this.vy = 0;
        }
      } else {
        this.position.y = minSurfaceY;
        this.vy = 0;
      }

      this.speed *= Math.exp(-2.8 * dt);
      if (Math.abs(this.speed) < 0.05) this.speed = 0;
      this.position.x += Math.sin(this.yaw) * this.speed * dt;
      this.position.z += Math.cos(this.yaw) * this.speed * dt;
      this._resolveHorizontalCollisions();

      this.isAirborne = this.position.y > minSurfaceY + 0.35;
      this.gearExtended = !this.isAirborne || this.position.y - minSurfaceY <= 5.5;
      this.pitchAngle = THREE.MathUtils.lerp(this.pitchAngle, 0, 1 - Math.exp(-6 * dt));
      this.leanAngle = THREE.MathUtils.lerp(this.leanAngle, 0, 1 - Math.exp(-6 * dt));
      this._updateVisuals(dt, minSurfaceY);
      this.syncMeshTransform();
      return;
    }

    if (input?.consumeHorn?.()) {
      this.onHorn?.('airplane', this.position);
    }

    if (this._startupTimer > 0) {
      this._startupTimer = Math.max(0, this._startupTimer - dt);
    }
    this.turbineRpm = THREE.MathUtils.lerp(this.turbineRpm, 1, 1 - Math.exp(-2.6 * dt));

    const { throttle, steer, ascend, descend, toggleAutoLand } = this._readControls(input);

    if (toggleAutoLand && this.isAirborne) {
      this.autoLanding = !this.autoLanding;
    }
    if (ascend && this.autoLanding) {
      this.autoLanding = false;
    }

    const conditionFactor = 0.78 + (this.condition / 100) * 0.22;
    const fuelFactor = this.fuel > 0 ? 1 : 0.5;
    const effectiveMax = this.maxSpeed * conditionFactor * fuelFactor;

    let targetPitch = 0;
    let targetBank = 0;

    if (!this.isAirborne) {
      // Ground Taxi & Runway Acceleration
      this.autoLanding = false;
      this.isBraking = Boolean(throttle < -0.05 && this.speed > 0.6);

      if (throttle > 0.02) {
        const accel = 13.5 * conditionFactor * fuelFactor;
        this.speed = Math.min(effectiveMax, this.speed + accel * throttle * dt);
      } else if (throttle < -0.02) {
        if (this.speed > 0.5) {
          this.speed = Math.max(0, this.speed - 22.0 * Math.abs(throttle) * dt);
        } else {
          this.speed = Math.max(
            -this.maxReverseSpeed,
            this.speed - 6.0 * Math.abs(throttle) * dt
          );
        }
      } else {
        this.speed *= Math.exp(-0.9 * dt);
        if (Math.abs(this.speed) < 0.04) this.speed = 0;
      }

      const speedAuthority = Math.min(1, Math.abs(this.speed) / 4.0);
      const revSign = this.speed >= -0.05 ? 1 : -1;
      this.steerAngle = THREE.MathUtils.lerp(this.steerAngle, steer * 0.42, 1 - Math.exp(-10 * dt));
      if (Math.abs(this.speed) > 0.1) {
        this.yaw += steer * 1.45 * speedAuthority * revSign * dt;
      }

      // Takeoff liftoff when speed > 17 m/s and pressing Space / climbing
      if (this.speed > this.takeoffSpeed && ascend) {
        this.vy = 6.5;
        this.position.y += this.vy * dt;
        this.isAirborne = true;
        targetPitch = -0.22;
      } else {
        // Nose slightly lifts as rotation speed approaches
        targetPitch = this.speed > 13 && ascend ? -0.14 : 0;
      }
    } else {
      // Airborne Flight Physics
      this.isBraking = false;

      if (this.autoLanding) {
        // KeyL Auto-Land Flare: level wings, slow to safe approach speed, descend onto ground/runway
        const approachSpeed = 18.5;
        this.speed = THREE.MathUtils.lerp(this.speed, approachSpeed, 1 - Math.exp(-1.8 * dt));
        const altAbove = Math.max(0, this.position.y - minSurfaceY);
        const targetVy = altAbove > 10 ? -8.5 : altAbove > 3.5 ? -4.5 : -2.2;
        this.vy = THREE.MathUtils.lerp(this.vy, targetVy, 1 - Math.exp(-3.5 * dt));
        targetPitch = altAbove < 4.5 ? -0.12 : 0.08;
        targetBank = 0;
        this.yaw += steer * 0.75 * dt;
      } else {
        if (throttle > 0.02) {
          this.speed = Math.min(effectiveMax, this.speed + 12.0 * throttle * dt);
        } else if (throttle < -0.02) {
          this.speed = Math.max(this.stallSpeed, this.speed - 11.0 * Math.abs(throttle) * dt);
        } else {
          // Cruise speed settles gently toward ~24 m/s
          this.speed = THREE.MathUtils.lerp(this.speed, 24.0, 1 - Math.exp(-0.22 * dt));
        }

        // Roll + Bank Turn
        targetBank = -steer * 0.56;
        const turnRate = 1.05 * Math.max(0.55, Math.min(1, this.speed / 26));
        this.yaw += steer * turnRate * dt;

        // Climb / Descend
        let targetVy = 0;
        if (ascend && !descend) {
          targetVy = 12.5 * Math.min(1.1, this.speed / 22);
          targetPitch = -0.26;
        } else if (descend && !ascend) {
          targetVy = -11.5;
          targetPitch = 0.22;
        } else if (this.speed < 15.5) {
          // Gentle sink below stall margin
          targetVy = -2.4;
          targetPitch = 0.06;
        }
        this.vy = THREE.MathUtils.lerp(this.vy, targetVy, 1 - Math.exp(-4.2 * dt));
      }

      this.position.y += this.vy * dt;
      if (this.position.y >= this.maxAltitude) {
        this.position.y = this.maxAltitude;
        if (this.vy > 0) this.vy = 0;
      }
    }

    // Horizontal advance along aircraft heading
    this.position.x += Math.sin(this.yaw) * this.speed * dt;
    this.position.z += Math.cos(this.yaw) * this.speed * dt;
    this._resolveHorizontalCollisions();

    // Check ground/runway touchdown after movement
    const postSurfaceY = this.collisionSystem?.getGroundHeightAt
      ? this.collisionSystem.getGroundHeightAt(this.position.x, this.position.z, this.position.y + 1.8)
      : 0;
    const floorY = Math.max(0.05, postSurfaceY);

    if (this.position.y <= floorY + 0.04) {
      if (this.isAirborne && this.vy < -5.5) {
        this.onImpact?.(Math.min(1, Math.abs(this.vy) / 14), this);
      }
      this.position.y = floorY;
      this.vy = 0;
      this.isAirborne = false;
      this.gearExtended = true;
      if (this.autoLanding) {
        this.speed = Math.min(this.speed, 14);
        this.autoLanding = false;
      }
    } else {
      this.isAirborne = this.position.y > floorY + 0.35;
    }

    // Retractable landing gear threshold at 5.5m altitude above ground
    const altAboveGround = Math.max(0, this.position.y - floorY);
    this.gearExtended = !this.isAirborne || altAboveGround <= 5.5 || this.autoLanding;

    if (this.fuel > 0 && (this.isAirborne || Math.abs(throttle) > 0.05)) {
      this.fuel = Math.max(0, this.fuel - 0.14 * dt);
    }

    // Turbine exhaust vapor during startup or high-thrust flight
    if (this._startupTimer > 0 || (this.isAirborne && this.speed > 20)) {
      this._vaporAccum += dt;
      const interval = this._startupTimer > 0 ? 0.2 : 0.14;
      if (this._vaporAccum >= interval) {
        this._vaporAccum = 0;
        this._emitTurbineVapor(1);
      }
    }

    this.pitchAngle = THREE.MathUtils.lerp(this.pitchAngle, targetPitch, 1 - Math.exp(-5.5 * dt));
    this.leanAngle = THREE.MathUtils.lerp(this.leanAngle, targetBank, 1 - Math.exp(-6.0 * dt));

    this._updateVisuals(dt, floorY);
    this.syncMeshTransform();
  }

  _updateVisuals(dt, _floorY) {
    // Turbofan intake spin
    const fanSpeed = 2.0 + this.turbineRpm * 24.0 + Math.abs(this.speed) * 0.5;
    if (this.isOccupied || this.turbineRpm > 0.05) {
      this.fanSpin += fanSpeed * dt;
      for (const fan of this._intakeFans) {
        fan.rotation.z = this.fanSpin;
      }
    }

    // Wheel spin & nose steering on ground
    if (!this.isAirborne) {
      this.wheelSpin += (this.speed * dt) / 0.3;
      for (const w of this._gearWheels) {
        w.rotation.x = this.wheelSpin;
      }
    }
    if (this._noseGearPivot) {
      this._noseGearPivot.rotation.y = this.isAirborne ? 0 : this.steerAngle;
    }

    // Smooth landing gear retraction into fuselage belly
    const gearTarget = this.gearExtended ? 1 : 0;
    this._gearDeploy = THREE.MathUtils.lerp(this._gearDeploy, gearTarget, 1 - Math.exp(-4.5 * dt));
    if (this.retractableGearGroup) {
      this.retractableGearGroup.position.y = (1 - this._gearDeploy) * 1.15;
      this.retractableGearGroup.scale.y = 0.25 + 0.75 * this._gearDeploy;
      this.retractableGearGroup.visible = this._gearDeploy > 0.06;
    }

    // Side boarding door & retractable airstair when parked & unoccupied
    const stairTarget = !this.isOccupied && !this.isAirborne ? 1 : 0;
    this._stairDeploy = THREE.MathUtils.lerp(this._stairDeploy, stairTarget, 1 - Math.exp(-6.0 * dt));
    if (this._boardingDoorPivot) {
      this._boardingDoorPivot.rotation.y = this._stairDeploy * 1.35;
    }
    if (this._airstairPivot) {
      this._airstairPivot.rotation.z = (1 - this._stairDeploy) * 1.45;
      this._airstairPivot.visible = this._stairDeploy > 0.05;
    }

    // Beacon & strobe pulse
    const strobe = Math.sin(this._elapsed * 9.0) > 0.75 ? 2.2 : 0.45;
    if (this._strobeMat) {
      this._strobeMat.emissiveIntensity = this.isOccupied ? strobe : 0.35;
    }

    const startupVibration =
      this.isOccupied && this._startupTimer > 0 ? Math.sin(this._elapsed * 48) * 0.01 : 0;
    this.visualBody.position.y = startupVibration;
    this.visualBody.rotation.x = this.pitchAngle;
    this.visualBody.rotation.z = this.leanAngle;
  }

  syncMeshTransform() {
    this.mesh.position.copy(this.position);
    this.mesh.rotation.y = this.yaw;

    this._tmpQuat.setFromAxisAngle(this._upAxis, this.yaw);
    this._boardInteractWorld
      .copy(this._boardInteractLocal)
      .applyQuaternion(this._tmpQuat)
      .add(this.position);
  }

  dispose() {
    if (!this.isDespawned) {
      this._despawnAbandoned();
    }
    const materials = new Set();
    this.mesh.traverse((child) => {
      if (child.geometry) child.geometry.dispose();
      if (child.material) {
        if (Array.isArray(child.material)) {
          for (const m of child.material) materials.add(m);
        } else {
          materials.add(child.material);
        }
      }
    });
    for (const mat of materials) {
      mat.dispose();
    }
  }
}
