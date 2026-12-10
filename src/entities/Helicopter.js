import * as THREE from 'three';

/**
 * Flyable Utility Helicopter entity with multi-part articulated 3D airframe,
 * hinged pilot cabin door, translucent canopy revealing the seated pilot,
 * spinning 4-blade main & tail rotors, turbine exhaust puffs, Space/Shift/C/Ctrl
 * vertical flight, KeyL auto-land, and helipad-aware abandoned cleanup.
 */
export class Helicopter {
  constructor(scene, collisionSystem, config = {}) {
    this.scene = scene;
    this.collisionSystem = collisionSystem;

    this.type = 'helicopter';
    this.variant = 'utility';
    this.isTraffic = false;
    this.isHelipadAircraft = config.isHelipadAircraft !== false;
    this.modelName = config.modelName || 'SkyHawk Utility';
    this.categoryLabel = 'HELI';
    this.color = config.color ?? 0x0284c7;

    this.position = new THREE.Vector3(config.x || 0, config.y || 0, config.z || 0);
    this.spawnPosition = this.position.clone();
    this.yaw = config.rotY || 0;

    // Flight & kinematic state
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.speed = 0;
    this.yawRate = 0;
    this.pitchAngle = 0;
    this.leanAngle = 0;
    this.rotorSpeed = 0;
    this.maxRotorSpeed = 24;
    this.maxSpeed = 24;
    this.maxAltitude = 68;
    this.isAirborne = false;
    this.autoLanding = false;
    this.isBraking = false;
    this.altitudeAboveGround = 0;

    this.isOccupied = false;
    this.hasBeenDrivenByPlayer = false;
    this.isDespawned = false;
    this.abandonedTimer = 0;
    this.entryAnimTimer = 0;
    this._startupExhaustTimer = 0;
    this._flightExhaustTimer = 0;
    this.fuel = 100;
    this.condition = 100;

    this.exhaustSystem = config.exhaustSystem || null;
    this.isMissionActive = config.isMissionActive || null;
    this.onAbandonedDespawn = config.onAbandonedDespawn || null;
    this.onPlayerBoard = config.onPlayerBoard || null;
    this.onImpact = config.onImpact || null;
    this.onHorn = config.onHorn || null;

    this.collisionRadius = 1.9;
    this.height = 3.15;
    this.halfExtents = { x: 1.45, z: 3.1 };

    this._elapsed = 0;
    this._beaconMatRed = null;
    this._beaconMatGreen = null;
    this._landingLightMat = null;
    this._rotorBlurMat = null;
    this._exhaustOffsets = [
      new THREE.Vector3(0.28, 2.3, -1.34),
      new THREE.Vector3(-0.28, 2.3, -1.34)
    ];
    this._tmpExhaustPos = new THREE.Vector3();
    this._tmpExhaustVel = new THREE.Vector3();

    this.mesh = new THREE.Group();
    this.visualBody = new THREE.Group();
    this.mesh.add(this.visualBody);

    this.pilotAnchor = new THREE.Group();
    this.pilotAnchor.position.set(0.34, 0.12, 0.65);
    this.visualBody.add(this.pilotAnchor);

    // Alias for generic vehicle mounting fallbacks
    this.driverAnchor = this.pilotAnchor;
    this.riderAnchor = this.pilotAnchor;

    // Hinged pilot-side (+X) cabin door pivot
    this.cabinDoorPivot = new THREE.Group();
    this.cabinDoorPivot.position.set(0.71, 0.96, 1.18);
    this.visualBody.add(this.cabinDoorPivot);

    this.mainRotorGroup = new THREE.Group();
    this.mainRotorGroup.position.set(0, 2.86, 0.05);
    this.visualBody.add(this.mainRotorGroup);

    this.tailRotorGroup = new THREE.Group();
    this.tailRotorGroup.position.set(0.22, 1.84, -3.62);
    this.visualBody.add(this.tailRotorGroup);

    this._buildHelicopterMesh();
    this.syncMeshTransform();

    this.scene?.add(this.mesh);
    this.collisionSystem?.registerVehicle?.(this);

    this.interactable = {
      position: this.position,
      prompt: () => 'Fly ' + this.modelName,
      isEnabled: () => !this.isOccupied && !this.isDespawned,
      onInteract: (player) => {
        if (this.isDespawned) return '';
        player.enterVehicle(this);
        return `Flying ${this.modelName} — [SPACE] Up, [SHIFT/C/CTRL] Down, [L] Auto-Land, [W/S] Pitch, [A/D] Yaw, [E] Exit`;
      }
    };
    this.collisionSystem?.registerInteractable?.(this.interactable);
  }

  _buildHelicopterMesh() {
    const paintMat = new THREE.MeshStandardMaterial({
      color: this.color,
      roughness: 0.22,
      metalness: 0.58,
      envMapIntensity: 1.2
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.3,
      metalness: 0.35
    });
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.48,
      metalness: 0.68
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xdbe4ee,
      roughness: 0.2,
      metalness: 0.9
    });
    const interiorMat = new THREE.MeshStandardMaterial({
      color: 0x141a23,
      roughness: 0.86
    });
    const seatMat = new THREE.MeshStandardMaterial({
      color: 0x283240,
      roughness: 0.78
    });
    const avionicsMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.75,
      roughness: 0.25
    });
    const canopyGlassMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      roughness: 0.08,
      metalness: 0.32,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const bladeMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.44,
      metalness: 0.52
    });
    const tipMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.38
    });

    this._beaconMatRed = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 0.85
    });
    this._beaconMatGreen = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x16a34a,
      emissiveIntensity: 0.85
    });
    this._landingLightMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfef3c7,
      emissiveIntensity: 0.45
    });
    this._rotorBlurMat = new THREE.MeshBasicMaterial({
      color: 0x94a3b8,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide
    });

    // 1. Tubular Landing Skids (bottom touches local y = 0)
    const skidRadius = 0.055;
    const skidLength = 2.95;
    for (const sx of [-0.88, 0.88]) {
      const runner = new THREE.Mesh(
        new THREE.CylinderGeometry(skidRadius, skidRadius, skidLength, 10),
        darkMetalMat
      );
      runner.rotation.x = Math.PI / 2;
      runner.position.set(sx, skidRadius, 0.12);
      runner.castShadow = true;
      this.visualBody.add(runner);

      // Upturned front skid toe
      const frontTip = new THREE.Mesh(
        new THREE.CylinderGeometry(skidRadius * 0.88, skidRadius, 0.42, 10),
        chromeMat
      );
      frontTip.rotation.x = Math.PI / 2 - 0.58;
      frontTip.position.set(sx, skidRadius + 0.1, 1.72);
      this.visualBody.add(frontTip);

      const rearCap = new THREE.Mesh(
        new THREE.SphereGeometry(skidRadius * 1.05, 8, 8),
        chromeMat
      );
      rearCap.position.set(sx, skidRadius, 0.12 - skidLength / 2);
      this.visualBody.add(rearCap);

      // Angled skid struts into lower belly
      for (const sz of [-0.62, 0.92]) {
        const strut = new THREE.Mesh(
          new THREE.CylinderGeometry(0.036, 0.036, 0.52, 8),
          chromeMat
        );
        strut.position.set(sx * 0.82, 0.25, sz);
        strut.rotation.z = sx > 0 ? 0.62 : -0.62;
        strut.castShadow = true;
        this.visualBody.add(strut);
      }
    }

    // 2. Contoured Fuselage Cabin & Nose Cowling
    const belly = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.12, 2.48), interiorMat);
    belly.position.set(0, 0.39, 0.34);
    belly.castShadow = true;
    belly.receiveShadow = true;
    this.visualBody.add(belly);

    const bellyStripe = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.08, 2.36), paintMat);
    bellyStripe.position.set(0, 0.41, 0.34);
    this.visualBody.add(bellyStripe);

    // Sculpted nose cone + chin landing spotlight
    const noseLower = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.38, 0.62), paintMat);
    noseLower.position.set(0, 0.58, 1.72);
    noseLower.rotation.x = 0.24;
    noseLower.castShadow = true;
    this.visualBody.add(noseLower);

    const noseAccent = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.08, 0.52), accentMat);
    noseAccent.position.set(0, 0.66, 1.78);
    noseAccent.rotation.x = 0.24;
    this.visualBody.add(noseAccent);

    const noseLightHousing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.13, 0.12, 12),
      darkMetalMat
    );
    noseLightHousing.rotation.x = Math.PI / 2 + 0.18;
    noseLightHousing.position.set(0, 0.5, 2.02);
    this.visualBody.add(noseLightHousing);

    const noseLens = new THREE.Mesh(new THREE.CircleGeometry(0.095, 12), this._landingLightMat);
    noseLens.position.set(0, 0.49, 2.085);
    noseLens.rotation.x = 0.18;
    this.visualBody.add(noseLens);

    // Co-pilot (-X) full lower sill + pilot (+X) step sill leaving hinged door opening
    const copilotSill = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 1.95), paintMat);
    copilotSill.position.set(-0.71, 0.66, 0.42);
    copilotSill.castShadow = true;
    const copilotTrim = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.07, 1.92), accentMat);
    copilotTrim.position.set(-0.71, 0.84, 0.42);
    this.visualBody.add(copilotSill, copilotTrim);

    const pilotStepSill = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 1.95), paintMat);
    pilotStepSill.position.set(0.71, 0.52, 0.42);
    pilotStepSill.castShadow = true;
    this.visualBody.add(pilotStepSill);

    // Hinged Pilot Side Cabin Door (+X, swinging outward around front hinge at z = 1.18)
    const doorLower = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.44, 1.04), paintMat);
    doorLower.position.set(0, -0.14, -0.52);
    doorLower.castShadow = true;
    const doorAccent = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 1.02), accentMat);
    doorAccent.position.set(0, -0.1, -0.52);
    const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.88, 0.94), canopyGlassMat);
    doorGlass.position.set(0, 0.52, -0.52);
    const doorRearFrame = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.96, 0.07), darkMetalMat);
    doorRearFrame.position.set(0, 0.5, -1.01);
    const doorTopFrame = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 1.04), darkMetalMat);
    doorTopFrame.position.set(0, 0.96, -0.52);
    const doorHandle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.16), chromeMat);
    doorHandle.position.set(0.04, -0.02, -0.84);
    this.cabinDoorPivot.add(
      doorLower,
      doorAccent,
      doorGlass,
      doorRearFrame,
      doorTopFrame,
      doorHandle
    );

    // Rear cabin bulkhead & side aft fairings
    const bulkhead = new THREE.Mesh(new THREE.BoxGeometry(1.46, 1.62, 0.28), paintMat);
    bulkhead.position.set(0, 1.24, -0.78);
    bulkhead.castShadow = true;
    this.visualBody.add(bulkhead);

    for (const sx of [-0.67, 0.67]) {
      const rearPanel = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.48, 0.54), paintMat);
      rearPanel.position.set(sx, 1.26, -0.52);
      rearPanel.castShadow = true;
      this.visualBody.add(rearPanel);
    }

    // Cabin roof panel
    const cabinRoof = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.12, 1.72), paintMat);
    cabinRoof.position.set(0, 2.06, 0.18);
    cabinRoof.castShadow = true;
    this.visualBody.add(cabinRoof);

    // Overhead A-pillars & B-pillars
    for (const sx of [-0.67, 0.67]) {
      const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.26, 0.08), darkMetalMat);
      aPillar.position.set(sx, 1.46, 1.28);
      aPillar.rotation.x = 0.44;
      this.visualBody.add(aPillar);

      const bPillar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.18, 0.08), darkMetalMat);
      bPillar.position.set(sx, 1.46, 0.12);
      this.visualBody.add(bPillar);
    }

    // Translucent tinted canopy glass (opacity 0.28)
    const frontWindshield = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.04, 1.26), canopyGlassMat);
    frontWindshield.position.set(0, 1.54, 1.38);
    frontWindshield.rotation.x = Math.PI / 2 - 0.45;
    this.visualBody.add(frontWindshield);

    const chinGlass = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.04, 0.42), canopyGlassMat);
    chinGlass.position.set(0, 0.86, 1.76);
    chinGlass.rotation.x = Math.PI / 2 - 0.85;
    this.visualBody.add(chinGlass);

    // Co-pilot (-X) side glass
    const copilotGlass = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.06, 1.38), canopyGlassMat);
    copilotGlass.position.set(-0.71, 1.42, 0.56);
    this.visualBody.add(copilotGlass);

    // 3. Cockpit Interior: Dual Seats, Instrument Dash & Cyclic Stick
    for (const sx of [-0.34, 0.34]) {
      const seatBase = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), darkMetalMat);
      seatBase.position.set(sx, 0.66, 0.62);
      const seatPan = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.1, 0.46), seatMat);
      seatPan.position.set(sx, 0.91, 0.64);
      const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.62, 0.11), seatMat);
      seatBack.position.set(sx, 1.22, 0.42);
      seatBack.rotation.x = -0.14;
      const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.1), seatMat);
      headrest.position.set(sx, 1.58, 0.37);
      this.visualBody.add(seatBase, seatPan, seatBack, headrest);
    }

    // Center console & forward instrument dash
    const centerConsole = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.46, 0.88), interiorMat);
    centerConsole.position.set(0, 0.68, 0.92);
    const dashPedestal = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.32, 0.34), interiorMat);
    dashPedestal.position.set(0, 0.94, 1.36);
    const mfdLeft = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.04), avionicsMat);
    mfdLeft.position.set(0.28, 0.98, 1.19);
    mfdLeft.rotation.x = -0.3;
    const mfdRight = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.04), avionicsMat);
    mfdRight.position.set(-0.28, 0.98, 1.19);
    mfdRight.rotation.x = -0.3;
    this.visualBody.add(centerConsole, dashPedestal, mfdLeft, mfdRight);

    // Pilot cyclic control stick & collective lever
    const cyclicShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.44, 8), darkMetalMat);
    cyclicShaft.position.set(0.34, 0.98, 1.02);
    cyclicShaft.rotation.x = -0.22;
    const cyclicGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.11, 8), interiorMat);
    cyclicGrip.position.set(0.34, 1.18, 0.97);
    cyclicGrip.rotation.x = 0.25;
    const collectiveArm = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.42, 8), darkMetalMat);
    collectiveArm.position.set(0.58, 0.86, 0.84);
    collectiveArm.rotation.x = Math.PI / 2 - 0.45;
    this.visualBody.add(cyclicShaft, cyclicGrip, collectiveArm);

    // 4. Turbine Engine Cowling, Twin Exhaust Pipes & Rotor Mast
    const turbineCowling = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.56, 1.56), paintMat);
    turbineCowling.position.set(0, 2.34, -0.32);
    turbineCowling.castShadow = true;
    this.visualBody.add(turbineCowling);

    const cowlingCap = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.16, 1.24), accentMat);
    cowlingCap.position.set(0, 2.64, -0.28);
    this.visualBody.add(cowlingCap);

    for (const sx of [-0.62, 0.62]) {
      const intake = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.3, 0.54), darkMetalMat);
      intake.position.set(sx, 2.34, 0.14);
      this.visualBody.add(intake);

      const exhaustPipe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.13, 0.42, 12),
        chromeMat
      );
      exhaustPipe.rotation.x = Math.PI / 2 - 0.14;
      exhaustPipe.position.set(sx * 0.45, 2.28, -1.16);
      this.visualBody.add(exhaustPipe);

      const exhaustBore = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.08, 0.06, 10),
        interiorMat
      );
      exhaustBore.rotation.x = Math.PI / 2 - 0.14;
      exhaustBore.position.set(sx * 0.45, 2.3, -1.35);
      this.visualBody.add(exhaustBore);
    }

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.11, 0.42, 12), chromeMat);
    mast.position.set(0, 2.74, 0.05);
    this.visualBody.add(mast);

    // 5. Tapered Tail Boom, Stabilizers & Navigation Beacons
    const tailBoomBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.36, 1.25, 12),
      paintMat
    );
    tailBoomBase.rotation.x = Math.PI / 2 - 0.08;
    tailBoomBase.position.set(0, 1.54, -1.42);
    tailBoomBase.castShadow = true;
    this.visualBody.add(tailBoomBase);

    const tailBoomMid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.24, 1.78, 12),
      paintMat
    );
    tailBoomMid.rotation.x = Math.PI / 2 - 0.04;
    tailBoomMid.position.set(0, 1.46, -2.78);
    tailBoomMid.castShadow = true;
    this.visualBody.add(tailBoomMid);

    // Horizontal tailplane stabilizers
    const horizStab = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.06, 0.42), accentMat);
    horizStab.position.set(0, 1.45, -2.84);
    horizStab.castShadow = true;
    this.visualBody.add(horizStab);

    for (const sx of [-0.86, 0.86]) {
      const endPlate = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.28, 0.44), paintMat);
      endPlate.position.set(sx, 1.48, -2.84);
      this.visualBody.add(endPlate);
    }

    // Vertical tail fin & ventral rotor guard skid
    const vertFin = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.96, 0.56), paintMat);
    vertFin.position.set(0, 1.88, -3.55);
    vertFin.rotation.x = -0.32;
    vertFin.castShadow = true;
    this.visualBody.add(vertFin);

    const finStripe = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, 0.48), accentMat);
    finStripe.position.set(0, 2.18, -3.66);
    finStripe.rotation.x = -0.32;
    this.visualBody.add(finStripe);

    const tailSkid = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.58, 8), darkMetalMat);
    tailSkid.position.set(0, 1.18, -3.48);
    tailSkid.rotation.x = 0.48;
    this.visualBody.add(tailSkid);

    // Port (red) and Starboard (green) navigation beacons + tail strobe
    const portNav = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), this._beaconMatRed);
    portNav.position.set(0.76, 1.92, 0.22);
    const stbdNav = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), this._beaconMatGreen);
    stbdNav.position.set(-0.76, 1.92, 0.22);
    const tailBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), this._beaconMatRed);
    tailBeacon.position.set(0, 2.38, -3.72);
    this.visualBody.add(portNav, stbdNav, tailBeacon);

    // 6. Articulated 4-Blade Main Rotor
    const hubCap = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.16, 12), darkMetalMat);
    const hubDome = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), chromeMat);
    hubDome.position.y = 0.08;
    this.mainRotorGroup.add(hubCap, hubDome);

    const bladeLength = 3.25;
    for (let i = 0; i < 4; i++) {
      const armPivot = new THREE.Group();
      armPivot.rotation.y = (i * Math.PI) / 2;

      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 0.34), chromeMat);
      grip.position.z = 0.24;

      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.028, bladeLength), bladeMat);
      blade.position.z = 0.36 + bladeLength / 2;
      blade.castShadow = true;

      const bladeTip = new THREE.Mesh(new THREE.BoxGeometry(0.245, 0.032, 0.28), tipMat);
      bladeTip.position.z = 0.36 + bladeLength - 0.14;

      armPivot.add(grip, blade, bladeTip);
      this.mainRotorGroup.add(armPivot);
    }

    const rotorBlurDisc = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 3.62, 32),
      this._rotorBlurMat
    );
    rotorBlurDisc.rotation.x = -Math.PI / 2;
    rotorBlurDisc.position.y = -0.02;
    this.mainRotorGroup.add(rotorBlurDisc);

    // 7. Articulated Tail Rotor
    const tailGearbox = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.18, 10),
      darkMetalMat
    );
    tailGearbox.rotation.z = Math.PI / 2;
    tailGearbox.position.set(0.12, 1.84, -3.62);
    this.visualBody.add(tailGearbox);

    const tailHub = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.09, 10), chromeMat);
    tailHub.rotation.z = Math.PI / 2;
    this.tailRotorGroup.add(tailHub);

    for (let i = 0; i < 2; i++) {
      const tBlade = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.96, 0.095), bladeMat);
      tBlade.rotation.x = (i * Math.PI) / 2;
      const tTip = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.12, 0.1), tipMat);
      tTip.rotation.x = (i * Math.PI) / 2;
      if (i === 0) {
        tTip.position.set(0, 0.42, 0);
      } else {
        tTip.position.set(0, 0, 0.42);
      }
      this.tailRotorGroup.add(tBlade, tTip);
    }
  }

  getAltitudeAboveGround() {
    const rawGroundY = this.collisionSystem?.getGroundHeightAt
      ? this.collisionSystem.getGroundHeightAt(this.position.x, this.position.z, this.position.y + 1.5)
      : 0;
    const floorY = Math.max(0.05, rawGroundY);
    return Math.max(0, this.position.y - floorY);
  }

  canExit() {
    return this.getAltitudeAboveGround() < 2.2;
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
    if (this.isDespawned) {
      return this.position.clone();
    }

    const offsets = [
      new THREE.Vector3(2.15, 0, 0.55), // Left skid beside cockpit
      new THREE.Vector3(-2.15, 0, 0.55), // Right skid fallback
      new THREE.Vector3(2.15, 0, -0.65),
      new THREE.Vector3(0, 0, 2.7)
    ];

    const yawQuat = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      this.yaw
    );

    for (const off of offsets) {
      off.applyQuaternion(yawQuat);
      const candidate = this.position.clone().add(off);
      const groundY = this.collisionSystem
        ? this.collisionSystem.getGroundHeightAt(candidate.x, candidate.z, this.position.y + 1.2)
        : this.position.y;

      // Keep exit safe on the same deck/ground without stepping onto walls or dropping off roofs
      if (groundY - this.position.y > 0.65) continue;
      if (this.position.y - groundY > 2.4) continue;

      candidate.y = Math.max(groundY, this.position.y > 0.5 ? groundY : this.position.y);
      if (this.collisionSystem?.resolvePlayer) {
        const before = candidate.clone();
        this.collisionSystem.resolvePlayer(candidate, 0.38, 1.8);
        const horizMoved = Math.hypot(candidate.x - before.x, candidate.z - before.z);
        if (horizMoved < 0.65 && Math.abs(candidate.y - groundY) < 0.5) {
          return candidate;
        }
      } else {
        return candidate;
      }
    }

    const fallbackOffset = new THREE.Vector3(2.05, 0, 0.55).applyQuaternion(yawQuat);
    const fx = this.position.x + fallbackOffset.x;
    const fz = this.position.z + fallbackOffset.z;
    const safeGround = this.collisionSystem
      ? this.collisionSystem.getGroundHeightAt(fx, fz, this.position.y + 1.0)
      : this.position.y;
    const safeY = Math.abs(this.position.y - safeGround) <= 2.2 ? safeGround : this.position.y;
    return new THREE.Vector3(fx, safeY, fz);
  }

  getDriveHudState() {
    return {
      modelName: this.modelName,
      categoryLabel: this.categoryLabel,
      kmh: Math.round(Math.hypot(this.vx, this.vz) * 3.6),
      gear: this.autoLanding ? 'LAND' : this.isAirborne ? 'AIR' : 'PAD',
      fuel: Math.round(this.fuel),
      condition: Math.round(this.condition),
      isBraking: false
    };
  }

  _isFarFromSpawnHelipad() {
    if (!this.isHelipadAircraft) return true;
    return this.position.distanceTo(this.spawnPosition) > 8;
  }

  setOccupied(occupied) {
    if (this.isDespawned) return;
    this.isOccupied = occupied;
    this.abandonedTimer = 0;
    this.autoLanding = false;

    if (occupied) {
      this.hasBeenDrivenByPlayer = true;
      this.entryAnimTimer = 1.4;
      this._startupExhaustTimer = 0;
      this._flightExhaustTimer = 0;
      this.onPlayerBoard?.(this);
      if (this._landingLightMat) this._landingLightMat.emissiveIntensity = 1.9;
    } else {
      this.yawRate = 0;
      this.isBraking = false;
      this.entryAnimTimer = 0;
      this.cabinDoorPivot.rotation.y = 0;
      this.visualBody.position.y = 0;
      if (this._landingLightMat) this._landingLightMat.emissiveIntensity = 0.45;
    }
  }

  _emitTurbineExhaust(scale = 1.0) {
    if (!this.exhaustSystem?.emit) return;
    const yawQuat = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      this.yaw
    );
    const backDirX = -Math.sin(this.yaw);
    const backDirZ = -Math.cos(this.yaw);

    for (let i = 0; i < this._exhaustOffsets.length; i++) {
      this._tmpExhaustPos
        .copy(this._exhaustOffsets[i])
        .applyQuaternion(yawQuat)
        .add(this.position);
      this._tmpExhaustVel.set(
        backDirX * (1.8 + Math.random() * 0.8) + (Math.random() - 0.5) * 0.45,
        0.95 + Math.random() * 0.6,
        backDirZ * (1.8 + Math.random() * 0.8) + (Math.random() - 0.5) * 0.45
      );
      this.exhaustSystem.emit(this._tmpExhaustPos, {
        vel: this._tmpExhaustVel,
        color: 0xdbe4ee,
        size: 0.24 * scale,
        grow: 1.85,
        life: 0.85,
        opacity: 0.46
      });
    }
  }

  _despawnAbandoned() {
    if (this.isDespawned) return;
    this.isDespawned = true;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.speed = 0;
    this.rotorSpeed = 0;
    this.autoLanding = false;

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

  _resolveHorizontalCollisions() {
    if (!this.collisionSystem) return;
    const radius = this.collisionRadius;
    const pos = this.position;

    if (this.collisionSystem.colliders) {
      for (let i = 0; i < this.collisionSystem.colliders.length; i++) {
        const c = this.collisionSystem.colliders[i];
        // Skip surfaces beneath the skids or well above the main rotor
        if (c.maxY <= pos.y + 0.55 || c.minY >= pos.y + this.height) continue;
        if (
          pos.x + radius <= c.minX ||
          pos.x - radius >= c.maxX ||
          pos.z + radius <= c.minZ ||
          pos.z - radius >= c.maxZ
        ) {
          continue;
        }

        const closestX = Math.max(c.minX, Math.min(pos.x, c.maxX));
        const closestZ = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
        const dx = pos.x - closestX;
        const dz = pos.z - closestZ;
        const distSq = dx * dx + dz * dz;

        if (distSq < radius * radius) {
          let nx = 1;
          let nz = 0;
          let push = radius;
          if (distSq > 1e-6) {
            const dist = Math.sqrt(distSq);
            nx = dx / dist;
            nz = dz / dist;
            push = radius - dist;
          }
          pos.x += nx * push;
          pos.z += nz * push;

          const vn = this.vx * nx + this.vz * nz;
          if (vn < 0) {
            if (Math.abs(vn) > 4.5) {
              this.onImpact?.(Math.min(1, Math.abs(vn) / 24), this);
              this.condition = Math.max(20, this.condition - Math.min(10, (Math.abs(vn) - 4) * 0.45));
            }
            this.vx -= nx * vn * 1.2;
            this.vz -= nz * vn * 1.2;
          }
        }
      }
    }

    if (this.collisionSystem.worldBounds) {
      const b = this.collisionSystem.worldBounds;
      const minX = b.minX + radius;
      const maxX = b.maxX - radius;
      const minZ = b.minZ + radius;
      const maxZ = b.maxZ - radius;
      if (pos.x < minX) {
        pos.x = minX;
        if (this.vx < 0) this.vx = 0;
      } else if (pos.x > maxX) {
        pos.x = maxX;
        if (this.vx > 0) this.vx = 0;
      }
      if (pos.z < minZ) {
        pos.z = minZ;
        if (this.vz < 0) this.vz = 0;
      } else if (pos.z > maxZ) {
        pos.z = maxZ;
        if (this.vz > 0) this.vz = 0;
      }
    }
  }

  _readFlightControls(input) {
    if (!input) {
      return { throttle: 0, steer: 0, ascend: 0, descend: 0, autoLandPressed: false };
    }

    const drive = input.getDriveAxis
      ? input.getDriveAxis()
      : { steer: -(input.getMovementAxis?.().x || 0), throttle: input.getMovementAxis?.().y || 0 };

    let ascend = 0;
    let descend = 0;

    if (typeof input.getFlightAxis === 'function') {
      const f = input.getFlightAxis();
      ascend = Math.max(0, f.vertical || 0);
      descend = Math.max(0, -(f.vertical || 0));
    } else {
      if (typeof input.isHeliAscend === 'function' && input.isHeliAscend()) {
        ascend = 1;
      } else if (
        typeof input.isKeyDown === 'function' &&
        (input.isKeyDown('Space') || input.virtualDrive?.handbrake)
      ) {
        ascend = 1;
      } else if (
        typeof input.isHeliAscend !== 'function' &&
        typeof input.isKeyDown !== 'function' &&
        input.isBraking?.()
      ) {
        ascend = 1;
      }

      if (typeof input.isHeliDescend === 'function' && input.isHeliDescend()) {
        descend = 1;
      }
      if (
        typeof input.isKeyDown === 'function' &&
        (input.isKeyDown('ShiftLeft') ||
          input.isKeyDown('ShiftRight') ||
          input.isKeyDown('KeyC') ||
          input.isKeyDown('ControlLeft') ||
          input.isKeyDown('ControlRight'))
      ) {
        descend = 1;
      } else if (
        typeof input.isHeliDescend !== 'function' &&
        typeof input.isKeyDown !== 'function' &&
        input.isSprinting?.()
      ) {
        descend = 1;
      }
    }

    const autoLandPressed = Boolean(
      input.consumeAutoLand?.() ||
        input.consumeJustPressed?.('KeyL') ||
        input.isKeyDown?.('KeyL')
    );

    return {
      throttle: drive.throttle || 0,
      steer: drive.steer || 0,
      ascend,
      descend,
      autoLandPressed
    };
  }

  update(dt, input) {
    if (this.isDespawned) return;

    this._elapsed += dt;
    const rawGroundY = this.collisionSystem?.getGroundHeightAt
      ? this.collisionSystem.getGroundHeightAt(this.position.x, this.position.z, this.position.y + 1.5)
      : 0;
    const minSurfaceY = Math.max(0.05, rawGroundY);
    this.altitudeAboveGround = Math.max(0, this.position.y - minSurfaceY);

    if (!this.isOccupied) {
      // Abandoned cleanup (only if non-helipad OR landed/abandoned far from spawn helipad)
      if (this.hasBeenDrivenByPlayer && this._isFarFromSpawnHelipad()) {
        const limit = this.isMissionActive?.() ? 30.0 : 10.0;
        this.abandonedTimer += dt;
        if (this.abandonedTimer >= limit) {
          this._despawnAbandoned();
          return;
        }
      }

      // Wind down rotor RPM smoothly
      this.rotorSpeed = THREE.MathUtils.lerp(this.rotorSpeed, 0, 1 - Math.exp(-1.9 * dt));
      if (this.rotorSpeed < 0.03) this.rotorSpeed = 0;

      // Gently settle onto surface if exited mid-air
      if (this.position.y > minSurfaceY + 0.01) {
        this.vy = Math.max(-12, this.vy - 12 * dt);
        this.position.y += this.vy * dt;
        if (this.position.y <= minSurfaceY) {
          this.position.y = minSurfaceY;
          this.vy = 0;
        }
      } else {
        this.position.y = minSurfaceY;
        this.vy = 0;
      }

      const horizDrag = Math.exp(-3.5 * dt);
      this.vx *= horizDrag;
      this.vz *= horizDrag;
      if (Math.hypot(this.vx, this.vz) < 0.04) {
        this.vx = 0;
        this.vz = 0;
      }
      this.position.x += this.vx * dt;
      this.position.z += this.vz * dt;
      this._resolveHorizontalCollisions();

      this.speed = Math.hypot(this.vx, this.vz);
      this.altitudeAboveGround = Math.max(0, this.position.y - minSurfaceY);
      this.isAirborne = this.altitudeAboveGround > 0.25;
      this.pitchAngle = THREE.MathUtils.lerp(this.pitchAngle, 0, 1 - Math.exp(-7 * dt));
      this.leanAngle = THREE.MathUtils.lerp(this.leanAngle, 0, 1 - Math.exp(-7 * dt));
      this.cabinDoorPivot.rotation.y = THREE.MathUtils.lerp(
        this.cabinDoorPivot.rotation.y,
        0,
        1 - Math.exp(-9 * dt)
      );
      this.visualBody.position.y = THREE.MathUtils.lerp(
        this.visualBody.position.y,
        0,
        1 - Math.exp(-12 * dt)
      );
      this._updateRotorsAndVisuals(dt);
      this.syncMeshTransform();
      return;
    }

    if (input?.consumeHorn?.()) {
      this.onHorn?.('helicopter');
    }

    // 1.4s Boarding & Startup Sequence: side door swings open -> closes -> turbine spools + exhaust
    let startupBuzz = 0;
    if (this.entryAnimTimer > 0) {
      this.entryAnimTimer = Math.max(0, this.entryAnimTimer - dt);
      const p = 1 - this.entryAnimTimer / 1.4; // 0 -> 1

      let targetDoorAngle = 0;
      if (p < 0.38) {
        targetDoorAngle = -1.12 * (p / 0.38);
      } else if (p < 0.72) {
        const closeT = (p - 0.38) / 0.34;
        targetDoorAngle = -1.12 * (1 - closeT);
      } else {
        targetDoorAngle = 0;
      }
      this.cabinDoorPivot.rotation.y = targetDoorAngle;

      // Realistic gradual spool: slow visible blade spin early, accelerating to high RPM
      if (p < 0.45) {
        this.rotorSpeed = THREE.MathUtils.lerp(this.rotorSpeed, 3.8, 1 - Math.exp(-4.0 * dt));
      } else {
        this.rotorSpeed = THREE.MathUtils.lerp(
          this.rotorSpeed,
          this.maxRotorSpeed,
          1 - Math.exp(-3.2 * dt)
        );
      }

      if (p >= 0.45) {
        startupBuzz = Math.sin(this._elapsed * 48) * 0.016 * (1 - (p - 0.45) / 0.55);
        this._startupExhaustTimer -= dt;
        if (this._startupExhaustTimer <= 0) {
          this._startupExhaustTimer = 0.14;
          this._emitTurbineExhaust(1.1);
        }
      }
    } else {
      this.cabinDoorPivot.rotation.y = THREE.MathUtils.lerp(
        this.cabinDoorPivot.rotation.y,
        0,
        1 - Math.exp(-10 * dt)
      );
      this.rotorSpeed = THREE.MathUtils.lerp(
        this.rotorSpeed,
        this.maxRotorSpeed,
        1 - Math.exp(-3.4 * dt)
      );
    }

    const liftAuthority = Math.max(0.45, Math.min(1, this.rotorSpeed / 14));
    const { throttle, steer, ascend, descend, autoLandPressed } = this._readFlightControls(input);

    // Space cancels Auto-Land immediately; KeyL engages Auto-Land while airborne
    if (ascend > 0) {
      this.autoLanding = false;
    } else if (autoLandPressed && this.isAirborne) {
      this.autoLanding = true;
    }

    let forwardVel = 0;
    if (this.autoLanding) {
      // Smoothly slow horizontal drift, level attitude, and descend onto surface underneath
      this.yawRate = THREE.MathUtils.lerp(this.yawRate, 0, 1 - Math.exp(-6 * dt));
      const damp = Math.exp(-4.5 * dt);
      this.vx *= damp;
      this.vz *= damp;

      const alt = Math.max(0, this.position.y - minSurfaceY);
      const targetVy = alt > 3.2 ? -7.8 : -4.2;
      this.vy = THREE.MathUtils.lerp(this.vy, targetVy, 1 - Math.exp(-6 * dt));
      this.position.y += this.vy * dt;

      if (this.position.y <= minSurfaceY + 0.04) {
        this.position.y = minSurfaceY;
        this.vy = 0;
        this.vx = 0;
        this.vz = 0;
        this.autoLanding = false;
      }
    } else {
      // Yaw control
      const targetYawRate = steer * 1.85;
      this.yawRate = THREE.MathUtils.lerp(this.yawRate, targetYawRate, 1 - Math.exp(-7.5 * dt));
      this.yaw += this.yawRate * dt;

      // Vertical lift / descent
      const netVert = ascend - descend;
      const targetVy =
        netVert > 0 ? 11.0 * netVert * liftAuthority : netVert < 0 ? 9.5 * netVert : 0;
      this.vy = THREE.MathUtils.lerp(this.vy, targetVy, 1 - Math.exp(-5.5 * dt));
      this.position.y += this.vy * dt;

      if (this.position.y >= this.maxAltitude) {
        this.position.y = this.maxAltitude;
        if (this.vy > 0) this.vy = 0;
      }
    }

    // Recompute surface below after vertical update
    const surfaceNow = this.collisionSystem?.getGroundHeightAt
      ? this.collisionSystem.getGroundHeightAt(this.position.x, this.position.z, this.position.y + 1.5)
      : 0;
    const floorY = Math.max(0.05, surfaceNow);
    if (this.position.y <= floorY) {
      this.position.y = floorY;
      if (this.vy < 0) this.vy = 0;
      this.autoLanding = false;
    }

    this.altitudeAboveGround = Math.max(0, this.position.y - floorY);
    this.isAirborne = this.altitudeAboveGround > 0.25;

    // Horizontal flight & aerodynamic drag
    if (!this.autoLanding) {
      const fwdX = Math.sin(this.yaw);
      const fwdZ = Math.cos(this.yaw);
      const rightX = Math.cos(this.yaw);
      const rightZ = -Math.sin(this.yaw);

      const conditionFactor = 0.78 + (this.condition / 100) * 0.22;
      const fuelFactor = this.fuel > 0 ? 1 : 0.5;
      const airSpeedCap = this.isAirborne ? this.maxSpeed : 4.5;
      const effectiveMax = airSpeedCap * conditionFactor * fuelFactor;
      const effectiveReverse = (this.isAirborne ? 12.0 : 3.0) * conditionFactor * fuelFactor;

      forwardVel = this.vx * fwdX + this.vz * fwdZ;
      let lateralVel = this.vx * rightX + this.vz * rightZ;

      if (throttle > 0.02) {
        forwardVel = THREE.MathUtils.lerp(
          forwardVel,
          effectiveMax * throttle,
          1 - Math.exp(-3.2 * dt)
        );
      } else if (throttle < -0.02) {
        forwardVel = THREE.MathUtils.lerp(
          forwardVel,
          effectiveReverse * throttle,
          1 - Math.exp(-3.4 * dt)
        );
      } else {
        forwardVel *= Math.exp(-2.3 * dt);
        if (Math.abs(forwardVel) < 0.05) forwardVel = 0;
      }

      // Lateral velocity bleeds cleanly so turns carve through the air
      lateralVel *= Math.exp(-4.2 * dt);

      this.vx = fwdX * forwardVel + rightX * lateralVel;
      this.vz = fwdZ * forwardVel + rightZ * lateralVel;
    }

    this.position.x += this.vx * dt;
    this.position.z += this.vz * dt;
    this._resolveHorizontalCollisions();

    // Clamp onto new ground/roof after horizontal movement so we never clip into roofs
    const postMoveSurface = this.collisionSystem?.getGroundHeightAt
      ? this.collisionSystem.getGroundHeightAt(this.position.x, this.position.z, this.position.y + 1.5)
      : 0;
    const postFloorY = Math.max(0.05, postMoveSurface);
    if (this.position.y < postFloorY) {
      this.position.y = postFloorY;
      if (this.vy < 0) this.vy = 0;
      this.autoLanding = false;
    }
    this.altitudeAboveGround = Math.max(0, this.position.y - postFloorY);
    this.isAirborne = this.altitudeAboveGround > 0.25;

    this.speed = Math.hypot(this.vx, this.vz);

    if (this.fuel > 0 && (this.isAirborne || Math.abs(throttle) > 0.05 || ascend > 0)) {
      this.fuel = Math.max(0, this.fuel - 0.12 * dt);
    }

    // Subtle turbine vapor puffs under heavy climb/thrust
    if (this.entryAnimTimer <= 0 && (ascend > 0 || Math.abs(throttle) > 0.5)) {
      this._flightExhaustTimer -= dt;
      if (this._flightExhaustTimer <= 0) {
        this._flightExhaustTimer = 0.22;
        this._emitTurbineExhaust(0.75);
      }
    }

    // Visual banking pitch & roll tilt
    const targetPitch =
      this.isAirborne && !this.autoLanding
        ? THREE.MathUtils.clamp((forwardVel / this.maxSpeed) * 0.24 + throttle * 0.07, -0.22, 0.28)
        : 0;
    const speedBlend = 0.35 + 0.65 * Math.min(1, this.speed / 12);
    const targetRoll =
      this.isAirborne && !this.autoLanding
        ? THREE.MathUtils.clamp(-this.yawRate * 0.22 * speedBlend, -0.36, 0.36)
        : 0;

    this.pitchAngle = THREE.MathUtils.lerp(this.pitchAngle, targetPitch, 1 - Math.exp(-6.5 * dt));
    this.leanAngle = THREE.MathUtils.lerp(this.leanAngle, targetRoll, 1 - Math.exp(-6.5 * dt));
    this.visualBody.position.y = startupBuzz;

    this._updateRotorsAndVisuals(dt, startupBuzz);
    this.syncMeshTransform();
  }

  _updateRotorsAndVisuals(dt, startupBuzz = 0) {
    this.mainRotorGroup.rotation.y += this.rotorSpeed * dt;
    this.tailRotorGroup.rotation.x += this.rotorSpeed * 1.45 * dt;

    if (this._rotorBlurMat) {
      const rpmRatio = Math.min(1, this.rotorSpeed / this.maxRotorSpeed);
      this._rotorBlurMat.opacity = rpmRatio > 0.35 ? (rpmRatio - 0.35) * 0.26 : 0;
    }

    // Subtle anti-collision strobe pulse
    const pulse = 0.55 + 0.45 * Math.sin(this._elapsed * 7.5);
    if (this._beaconMatRed) {
      this._beaconMatRed.emissiveIntensity = this.isOccupied ? 0.6 + pulse * 1.4 : 0.45;
    }
    if (this._beaconMatGreen) {
      this._beaconMatGreen.emissiveIntensity = this.isOccupied ? 0.6 + pulse * 1.2 : 0.45;
    }

    this.visualBody.rotation.x = this.pitchAngle;
    this.visualBody.rotation.z = this.leanAngle + startupBuzz * 0.8;
  }

  syncMeshTransform() {
    this.mesh.position.copy(this.position);
    this.mesh.rotation.y = this.yaw;
  }

  dispose() {
    if (!this.isDespawned) {
      this._despawnAbandoned();
    }
    const materials = new Set();
    this.mesh.traverse((child) => {
      if (child.geometry) {
        child.geometry.dispose();
      }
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
