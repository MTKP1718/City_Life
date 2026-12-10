import * as THREE from 'three';

/**
 * Drivable & walkable Ferry/Cargo Ship entity (~22m x 6.4m) with sculpted hull,
 * bow anchors, underwater spinning propeller & articulated rudder, walkable main deck,
 * shipping containers, deck crane, muster lifeboats, multi-deck bridge wheelhouse with
 * openable watertight door, smokestack funnel exhaust, and hinged boarding gangway.
 */
export class Ship {
  constructor(scene, collisionSystem, config = {}) {
    this.scene = scene;
    this.collisionSystem = collisionSystem;

    this.type = 'ship';
    this.variant = 'ferry-cargo';
    this.isTraffic = false;
    this.isPermanentVessel = true;
    this.modelName = config.modelName || 'MV Oakwood Harbor';
    this.categoryLabel = 'SHIP';
    this.color = config.color ?? 0x1e3a5f;

    this.waterY = config.y ?? -0.35;
    this.position = new THREE.Vector3(config.x || 0, this.waterY, config.z || 0);
    this.spawnPosition = this.position.clone();
    this.yaw = config.rotY || 0;

    // Propulsion & sailing kinematics
    this.speed = 0;
    this.maxSpeed = 13;
    this.maxReverseSpeed = 5.5;
    this.acceleration = 5.4;
    this.brakeDecel = 7.2;
    this.turnRate = 0.72;
    this.rudderAngle = 0;
    this.pitchAngle = 0;
    this.rollAngle = 0;
    this.propSpin = 0;
    this.isBraking = false;

    this.isOccupied = false;
    this.hasBeenDrivenByPlayer = false;
    this.isDespawned = false;
    this.fuel = 100;
    this.condition = 100;

    this.exhaustSystem = config.exhaustSystem || null;
    this.vehicleAudio = config.vehicleAudio || null;
    this.onPlayerBoard = config.onPlayerBoard || null;
    this.onImpact = config.onImpact || null;
    this.onHorn = config.onHorn || null;
    this.isMissionActive = config.isMissionActive || null;
    this.onAbandonedDespawn = config.onAbandonedDespawn || null;

    this.collisionRadius = 3.2;
    this.height = 6.4;
    this.halfExtents = { x: 3.2, z: 11.0 };

    this._elapsed = 0;
    this._startupTimer = 0;
    this._smokeAccum = 0;
    this._doorOpenAmount = 0;
    this._gangwayDeploy = 1;

    this._propellerGroup = null;
    this._rudderGroup = null;
    this._radarGroup = null;
    this._cabinDoorPivot = null;
    this._gangwayPivot = null;
    this._beaconRedMat = null;
    this._beaconGreenMat = null;
    this._windowGlowMat = null;

    this._funnelLocalPos = new THREE.Vector3(0, 5.45, -7.7);
    this._helmInteractLocal = new THREE.Vector3(0, 2.35, -4.8);
    this._helmInteractWorld = new THREE.Vector3();
    this._tmpVec = new THREE.Vector3();
    this._tmpQuat = new THREE.Quaternion();
    this._upAxis = new THREE.Vector3(0, 1, 0);

    this.mesh = new THREE.Group();
    this.visualBody = new THREE.Group();
    this.mesh.add(this.visualBody);

    // Bridge helm anchor inside the wheelhouse (standing at helm facing +Z bow)
    this.helmAnchor = new THREE.Group();
    this.helmAnchor.position.set(0, 2.25, -5.85);
    this.visualBody.add(this.helmAnchor);
    this.driverAnchor = this.helmAnchor;
    this.riderAnchor = this.helmAnchor;

    this._buildShipMesh();
    this._registerDeckColliders();
    this.syncMeshTransform();

    this.scene?.add(this.mesh);
    this.collisionSystem?.registerVehicle?.(this);

    this.interactable = {
      position: this._helmInteractWorld,
      priority: 1.5,
      prompt: () => 'Sail ' + this.modelName,
      isEnabled: () => !this.isOccupied && !this.isDespawned,
      onInteract: (player) => {
        if (this.isDespawned) return '';
        player.enterVehicle(this);
        return `Sailing ${this.modelName} — [W/S] Thrust/Reverse, [A/D] Rudder, [SPACE] Brake, [H] Horn, [E] Exit`;
      }
    };
    this.collisionSystem?.registerInteractable?.(this.interactable);
  }

  _buildShipMesh() {
    const hullMat = new THREE.MeshStandardMaterial({
      color: this.color,
      roughness: 0.42,
      metalness: 0.35
    });
    const antiFoulMat = new THREE.MeshStandardMaterial({
      color: 0x991b1b,
      roughness: 0.55,
      metalness: 0.2
    });
    const whiteMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.38,
      metalness: 0.18
    });
    const deckMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.85,
      metalness: 0.12
    });
    const woodDeckMat = new THREE.MeshStandardMaterial({
      color: 0x926239,
      roughness: 0.82
    });
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.52,
      metalness: 0.68
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.28,
      metalness: 0.86
    });
    const safetyOrangeMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      roughness: 0.4,
      metalness: 0.15
    });
    const craneYellowMat = new THREE.MeshStandardMaterial({
      color: 0xeab308,
      roughness: 0.42,
      metalness: 0.35
    });
    const wheelhouseGlassMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      roughness: 0.1,
      metalness: 0.35,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      side: THREE.DoubleSide
    });

    this._windowGlowMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.85,
      roughness: 0.2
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

    // 1. Sculpted Hull (~22m long z = -11..+11, 6.4m wide x = -3.2..+3.2, deck at y = 1.45)
    const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(6.0, 1.35, 16.5), antiFoulMat);
    lowerHull.position.set(0, 0.05, -2.5);
    lowerHull.castShadow = true;
    lowerHull.receiveShadow = true;
    this.visualBody.add(lowerHull);

    const upperHull = new THREE.Mesh(new THREE.BoxGeometry(6.35, 0.9, 16.7), hullMat);
    upperHull.position.set(0, 1.0, -2.5);
    upperHull.castShadow = true;
    upperHull.receiveShadow = true;
    this.visualBody.add(upperHull);

    const sheerStripe = new THREE.Mesh(new THREE.BoxGeometry(6.42, 0.14, 16.6), whiteMat);
    sheerStripe.position.set(0, 1.34, -2.5);
    this.visualBody.add(sheerStripe);

    // Tapered Pointed Bow (+Z from z = +5.75 to z = +11.0)
    const bowSegments = [
      { z: 6.5, w: 5.5, l: 1.6 },
      { z: 7.9, w: 4.1, l: 1.5 },
      { z: 9.2, w: 2.5, l: 1.5 },
      { z: 10.35, w: 1.05, l: 1.3 }
    ];
    for (const seg of bowSegments) {
      const bLow = new THREE.Mesh(new THREE.BoxGeometry(seg.w * 0.94, 1.35, seg.l), antiFoulMat);
      bLow.position.set(0, 0.05, seg.z);
      const bHigh = new THREE.Mesh(new THREE.BoxGeometry(seg.w, 0.92, seg.l), hullMat);
      bHigh.position.set(0, 1.01, seg.z);
      bHigh.castShadow = true;
      const bDeck = new THREE.Mesh(new THREE.BoxGeometry(seg.w * 0.94, 0.12, seg.l), deckMat);
      bDeck.position.set(0, 1.39, seg.z);
      bDeck.receiveShadow = true;
      this.visualBody.add(bLow, bHigh, bDeck);
    }

    // Bow stem prow & bulbous bow underwater
    const prow = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.45, 2.35, 8), hullMat);
    prow.position.set(0, 0.48, 10.95);
    prow.rotation.x = 0.24;
    this.visualBody.add(prow);

    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), antiFoulMat);
    bulb.scale.set(0.85, 0.75, 1.8);
    bulb.position.set(0, -0.35, 10.6);
    this.visualBody.add(bulb);

    // Twin Bow Anchors (port & starboard)
    for (const sx of [-1, 1]) {
      const hawse = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.16, 10), darkMetalMat);
      hawse.rotation.z = Math.PI / 2;
      hawse.position.set(sx * 1.95, 1.05, 8.2);

      const shank = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.72, 0.1), darkMetalMat);
      shank.position.set(sx * 2.02, 0.65, 8.2);
      const fluke = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 0.56), darkMetalMat);
      fluke.position.set(sx * 2.02, 0.34, 8.2);
      this.visualBody.add(hawse, shank, fluke);
    }

    // Flat Stern Transom (-Z at z = -10.85) + Underwater Propeller & Articulated Rudder
    const transom = new THREE.Mesh(new THREE.BoxGeometry(5.8, 1.5, 0.35), hullMat);
    transom.position.set(0, 0.7, -10.82);
    this.visualBody.add(transom);

    const propShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.1, 10), brassMat);
    propShaft.rotation.x = Math.PI / 2;
    propShaft.position.set(0, -0.45, -10.85);
    this.visualBody.add(propShaft);

    this._propellerGroup = new THREE.Group();
    this._propellerGroup.position.set(0, -0.45, -11.35);
    const propHub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.24, 10), brassMat);
    propHub.rotation.x = Math.PI / 2;
    this._propellerGroup.add(propHub);
    for (let i = 0; i < 4; i++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.62, 0.04), brassMat);
      blade.position.set(
        Math.cos((i * Math.PI) / 2) * 0.28,
        Math.sin((i * Math.PI) / 2) * 0.28,
        0
      );
      blade.rotation.z = (i * Math.PI) / 2;
      blade.rotation.y = 0.38;
      this._propellerGroup.add(blade);
    }
    this.visualBody.add(this._propellerGroup);

    this._rudderGroup = new THREE.Group();
    this._rudderGroup.position.set(0, -0.4, -11.65);
    const rudderBlade = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.95, 0.68), antiFoulMat);
    rudderBlade.position.z = -0.25;
    this._rudderGroup.add(rudderBlade);
    this.visualBody.add(this._rudderGroup);

    // 2. Walkable Main Cargo & Passenger Deck (top surface strictly at local y = 1.45)
    const mainDeck = new THREE.Mesh(new THREE.BoxGeometry(6.1, 0.16, 16.6), deckMat);
    mainDeck.position.set(0, 1.37, -2.5);
    mainDeck.receiveShadow = true;
    this.visualBody.add(mainDeck);

    const aftWalkway = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.04, 4.6), woodDeckMat);
    aftWalkway.position.set(0, 1.46, -2.2);
    aftWalkway.receiveShadow = true;
    this.visualBody.add(aftWalkway);

    // Perimeter Deck Railings (leaving a boarding gate gap on port -X side z = -1.1..+1.1)
    this._buildRailSection(-3.04, 1.45, -10.5, -3.04, 1.45, -1.15, whiteMat);
    this._buildRailSection(-3.04, 1.45, 1.15, -3.04, 1.45, 5.7, whiteMat);
    this._buildRailSection(3.04, 1.45, -10.5, 3.04, 1.45, 5.7, whiteMat);
    this._buildRailSection(-3.04, 1.45, 5.7, -0.5, 1.45, 10.6, whiteMat);
    this._buildRailSection(3.04, 1.45, 5.7, 0.5, 1.45, 10.6, whiteMat);
    this._buildRailSection(-3.0, 1.45, -10.75, 3.0, 1.45, -10.75, whiteMat);

    // Mooring bollards
    for (const [bx, bz] of [[-2.8, 4.5], [-2.8, -1.5], [2.8, 4.5], [2.8, -1.5]]) {
      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.34, 8), darkMetalMat);
      bollard.position.set(bx, 1.62, bz);
      this.visualBody.add(bollard);
    }

    // 3. Stacked Colorful Shipping Containers (forward cargo bay, leaving port/starboard walkways)
    const containers = [
      { x: 0.7, y: 1.45, z: 4.2, color: 0xd97706 },
      { x: 0.7, y: 1.45, z: 1.6, color: 0x0d9488 },
      { x: -1.15, y: 1.45, z: 4.2, color: 0xdc2626 },
      { x: 0.7, y: 2.75, z: 4.2, color: 0x2563eb }
    ];
    for (const c of containers) {
      const cMat = new THREE.MeshStandardMaterial({ color: c.color, roughness: 0.55, metalness: 0.25 });
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.28, 2.35), cMat);
      box.position.set(c.x, c.y + 0.64, c.z);
      box.castShadow = true;
      box.receiveShadow = true;
      this.visualBody.add(box);

      const ribMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 });
      for (const rz of [-0.95, 0, 0.95]) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(1.58, 1.22, 0.06), ribMat);
        rib.position.set(c.x, c.y + 0.64, c.z + rz);
        this.visualBody.add(rib);
      }
    }

    // Small Deck Cargo Crane (starboard +X, z = -0.3)
    const craneBase = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 1.6, 12), craneYellowMat);
    craneBase.position.set(2.05, 2.25, -0.3);
    craneBase.castShadow = true;
    const craneCab = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.68, 0.85), craneYellowMat);
    craneCab.position.set(2.05, 3.15, -0.3);
    const craneBoom = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 3.8), craneYellowMat);
    craneBoom.position.set(1.65, 4.15, 1.15);
    craneBoom.rotation.x = -0.45;
    craneBoom.rotation.y = -0.22;
    craneBoom.castShadow = true;
    const hoistCable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.4, 6), darkMetalMat);
    hoistCable.position.set(1.22, 4.15, 2.65);
    this.visualBody.add(craneBase, craneCab, craneBoom, hoistCable);

    // Muster Lifeboats on Davits (port & starboard aft)
    for (const sx of [-1, 1]) {
      const boatHull = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.56, 2.15), safetyOrangeMat);
      boatHull.position.set(sx * 2.85, 2.48, -3.5);
      boatHull.castShadow = true;
      const boatCanopy = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.28, 1.45), whiteMat);
      boatCanopy.position.set(sx * 2.85, 2.86, -3.5);
      for (const dz of [-4.25, -2.75]) {
        const davit = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.45, 0.12), whiteMat);
        davit.position.set(sx * 2.62, 2.18, dz);
        this.visualBody.add(davit);
      }
      this.visualBody.add(boatHull, boatCanopy);
    }

    // 4. Multi-Deck Bridge Superstructure (z = -4.8 .. -9.5)
    // Lower cabin house with openable watertight doorway facing forward deck
    const cabinBack = new THREE.Mesh(new THREE.BoxGeometry(4.8, 2.0, 2.9), whiteMat);
    cabinBack.position.set(0, 2.45, -7.25);
    cabinBack.castShadow = true;
    cabinBack.receiveShadow = true;
    this.visualBody.add(cabinBack);

    const cabinLeftWall = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.0, 1.5), whiteMat);
    cabinLeftWall.position.set(-1.52, 2.45, -5.05);
    const cabinRightWall = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.0, 1.5), whiteMat);
    cabinRightWall.position.set(1.52, 2.45, -5.05);
    const cabinHeader = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.45, 1.5), whiteMat);
    cabinHeader.position.set(0, 3.22, -5.05);
    this.visualBody.add(cabinLeftWall, cabinRightWall, cabinHeader);

    // Wheelhouse floor & helm platform (y = 2.25) + stepped stairs from main deck (y = 1.45)
    const helmFloor = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.12, 2.2), woodDeckMat);
    helmFloor.position.set(0, 2.19, -5.35);
    helmFloor.receiveShadow = true;
    this.visualBody.add(helmFloor);

    for (let s = 0; s < 3; s++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.24, 0.42), darkMetalMat);
      step.position.set(0, 1.57 + s * 0.24, -3.55 - s * 0.38);
      this.visualBody.add(step);
    }

    // Openable Watertight Cabin Door (at entrance z = -4.32)
    this._cabinDoorPivot = new THREE.Group();
    this._cabinDoorPivot.position.set(-0.6, 2.25, -4.32);
    const wtDoor = new THREE.Mesh(new THREE.BoxGeometry(1.12, 1.55, 0.08), safetyOrangeMat);
    wtDoor.position.set(0.56, 0.77, 0);
    const wtWindow = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.1), this._windowGlowMat);
    wtWindow.position.set(0.56, 1.15, 0);
    this._cabinDoorPivot.add(wtDoor, wtWindow);
    this.visualBody.add(this._cabinDoorPivot);

    // Upper Wheelhouse Bridge & Panoramic Glowing Windows (y = 3.45 .. 4.85)
    const bridgeBody = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.72, 3.4), whiteMat);
    bridgeBody.position.set(0, 3.65, -6.4);
    bridgeBody.castShadow = true;
    this.visualBody.add(bridgeBody);

    const bridgeTrim = new THREE.Mesh(new THREE.BoxGeometry(4.52, 0.14, 3.5), hullMat);
    bridgeTrim.position.set(0, 3.42, -6.4);
    this.visualBody.add(bridgeTrim);

    const bridgeRoof = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.16, 3.6), whiteMat);
    bridgeRoof.position.set(0, 4.92, -6.4);
    bridgeRoof.castShadow = true;
    this.visualBody.add(bridgeRoof);

    // Bridge corner pillars & translucent front/side windshield revealing helmAnchor
    for (const px of [-2.1, 2.1]) {
      for (const pz of [-4.8, -8.0]) {
        const bPillar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.96, 0.18), whiteMat);
        bPillar.position.set(px, 4.4, pz);
        this.visualBody.add(bPillar);
      }
    }
    const frontBridgeGlass = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.84, 0.06), wheelhouseGlassMat);
    frontBridgeGlass.position.set(0, 4.4, -4.78);
    frontBridgeGlass.rotation.x = -0.14;
    const sideGlassL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.84, 3.0), wheelhouseGlassMat);
    sideGlassL.position.set(-2.12, 4.4, -6.4);
    const sideGlassR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.84, 3.0), wheelhouseGlassMat);
    sideGlassR.position.set(2.12, 4.4, -6.4);
    this.visualBody.add(frontBridgeGlass, sideGlassL, sideGlassR);

    // Lower deck porthole windows (glowing)
    for (const sx of [-2.42, 2.42]) {
      for (const pz of [-5.8, -6.9, -8.0]) {
        const portWin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.65), this._windowGlowMat);
        portWin.position.set(sx, 2.68, pz);
        this.visualBody.add(portWin);
      }
    }

    // Helm Console & Ship Wheel inside wheelhouse (in front of helmAnchor)
    const helmConsole = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.92, 0.56), darkMetalMat);
    helmConsole.position.set(0, 2.71, -5.18);
    const helmScreen = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.28, 0.06), this._windowGlowMat);
    helmScreen.position.set(0, 3.12, -5.15);
    helmScreen.rotation.x = -0.45;
    const shipWheel = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.032, 6, 16), brassMat);
    shipWheel.position.set(0, 3.18, -5.48);
    shipWheel.rotation.x = 0.25;
    this.visualBody.add(helmConsole, helmScreen, shipWheel);

    // 5. Smokestack Funnel (emitting diesel exhaust) + Mast & Spinning Radar
    const funnelBody = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.68, 1.95, 14), hullMat);
    funnelBody.position.set(0, 4.35, -7.7);
    funnelBody.castShadow = true;
    const funnelStripe = new THREE.Mesh(new THREE.CylinderGeometry(0.59, 0.62, 0.34, 14), safetyOrangeMat);
    funnelStripe.position.set(0, 4.72, -7.7);
    const funnelRim = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.24, 14), darkMetalMat);
    funnelRim.position.set(0, 5.36, -7.7);
    this.visualBody.add(funnelBody, funnelStripe, funnelRim);

    const radarMast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 1.9, 8), whiteMat);
    radarMast.position.set(0, 5.85, -6.1);
    this.visualBody.add(radarMast);

    this._radarGroup = new THREE.Group();
    this._radarGroup.position.set(0, 6.25, -6.1);
    const radarBar = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.1, 0.16), whiteMat);
    this._radarGroup.add(radarBar);
    this.visualBody.add(this._radarGroup);

    // Navigation Beacons (Port = Red -X, Starboard = Green +X)
    const portLight = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), this._beaconRedMat);
    portLight.position.set(-2.28, 4.95, -5.2);
    const stbdLight = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), this._beaconGreenMat);
    stbdLight.position.set(2.28, 4.95, -5.2);
    this.visualBody.add(portLight, stbdLight);

    // 6. Hinged Boarding Gangway Ramp on port (-X) dock-facing side (z = 0.0 -> world z = 104)
    this._gangwayPivot = new THREE.Group();
    this._gangwayPivot.position.set(-3.05, 1.45, 0);
    const gangwayDeck = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.12, 1.85), woodDeckMat);
    gangwayDeck.position.set(-2.3, -0.06, 0);
    gangwayDeck.castShadow = true;
    gangwayDeck.receiveShadow = true;
    this._gangwayPivot.add(gangwayDeck);
    for (const gz of [-0.86, 0.86]) {
      const gRail = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.08, 0.07), safetyOrangeMat);
      gRail.position.set(-2.3, 0.78, gz);
      this._gangwayPivot.add(gRail);
      for (const gx of [-0.6, -2.3, -4.0]) {
        const gPost = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.85, 0.07), whiteMat);
        gPost.position.set(gx, 0.42, gz);
        this._gangwayPivot.add(gPost);
      }
    }
    this.visualBody.add(this._gangwayPivot);
  }

  _buildRailSection(x1, y, z1, x2, _y2, z2, mat) {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.1) return;
    const angle = Math.atan2(dx, dz);
    const railGroup = new THREE.Group();
    railGroup.position.set((x1 + x2) * 0.5, y, (z1 + z2) * 0.5);
    railGroup.rotation.y = angle;

    const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, len), mat);
    topBar.position.y = 0.92;
    const midBar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, len), mat);
    midBar.position.y = 0.5;
    railGroup.add(topBar, midBar);

    const postCount = Math.max(2, Math.floor(len / 2.2) + 1);
    for (let i = 0; i < postCount; i++) {
      const t = postCount === 1 ? 0.5 : i / (postCount - 1);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.94, 0.06), mat);
      post.position.set(0, 0.47, (t - 0.5) * len);
      railGroup.add(post);
    }
    this.visualBody.add(railGroup);
  }

  _registerDeckColliders() {
    this._deckCollider = {
      minX: Infinity,
      maxX: -Infinity,
      minY: Infinity,
      maxY: -Infinity,
      minZ: Infinity,
      maxZ: -Infinity,
      tag: 'ship-deck',
      steppable: true,
      _owner: this
    };
    this._bridgeStepCollider = {
      minX: Infinity,
      maxX: -Infinity,
      minY: Infinity,
      maxY: -Infinity,
      minZ: Infinity,
      maxZ: -Infinity,
      tag: 'ship-deck',
      steppable: true,
      _owner: this
    };
    this._gangwayCollider = {
      minX: Infinity,
      maxX: -Infinity,
      minY: Infinity,
      maxY: -Infinity,
      minZ: Infinity,
      maxZ: -Infinity,
      tag: 'ship-gangway',
      steppable: true,
      _owner: this
    };
    this.collisionSystem?.colliders?.push(
      this._deckCollider,
      this._bridgeStepCollider,
      this._gangwayCollider
    );
  }

  _syncDeckColliders() {
    if (this.isDespawned || this.isOccupied) {
      for (const c of [this._deckCollider, this._bridgeStepCollider, this._gangwayCollider]) {
        if (!c) continue;
        c.minX = Infinity;
        c.maxX = -Infinity;
        c.minY = Infinity;
        c.maxY = -Infinity;
        c.minZ = Infinity;
        c.maxZ = -Infinity;
      }
      return;
    }

    const c = Math.abs(Math.cos(this.yaw));
    const s = Math.abs(Math.sin(this.yaw));
    const hx = c * 3.05 + s * 9.8;
    const hz = s * 3.05 + c * 9.8;

    this._deckCollider.minX = this.position.x - hx;
    this._deckCollider.maxX = this.position.x + hx;
    this._deckCollider.minY = this.position.y - 0.8;
    this._deckCollider.maxY = this.position.y + 1.45;
    this._deckCollider.minZ = this.position.z - hz;
    this._deckCollider.maxZ = this.position.z + hz;

    // Steppable wheelhouse approach platform at local (0, 2.25, -4.85)
    this._tmpQuat.setFromAxisAngle(this._upAxis, this.yaw);
    this._tmpVec.set(0, 0, -4.6).applyQuaternion(this._tmpQuat).add(this.position);
    const bhx = c * 1.4 + s * 1.6;
    const bhz = s * 1.4 + c * 1.6;
    this._bridgeStepCollider.minX = this._tmpVec.x - bhx;
    this._bridgeStepCollider.maxX = this._tmpVec.x + bhx;
    this._bridgeStepCollider.minY = this.position.y + 1.4;
    this._bridgeStepCollider.maxY = this.position.y + 2.25;
    this._bridgeStepCollider.minZ = this._tmpVec.z - bhz;
    this._bridgeStepCollider.maxZ = this._tmpVec.z + bhz;

    // Hinged gangway ramp collider active when berthed near spawn
    if (this._isBerthed()) {
      this._tmpVec.set(-5.35, 0, 0).applyQuaternion(this._tmpQuat).add(this.position);
      const ghx = c * 2.5 + s * 0.95;
      const ghz = s * 2.5 + c * 0.95;
      this._gangwayCollider.minX = this._tmpVec.x - ghx;
      this._gangwayCollider.maxX = this._tmpVec.x + ghx;
      this._gangwayCollider.minY = this.position.y + 0.35;
      this._gangwayCollider.maxY = this.position.y + 1.45;
      this._gangwayCollider.minZ = this._tmpVec.z - ghz;
      this._gangwayCollider.maxZ = this._tmpVec.z + ghz;
    } else {
      this._gangwayCollider.minX = Infinity;
      this._gangwayCollider.maxX = -Infinity;
    }
  }

  _isBerthed() {
    return this.position.distanceTo(this.spawnPosition) < 5.5;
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
        tag: 'ship-deck',
        steppable: true
      };
    }
    const c = Math.abs(Math.cos(this.yaw));
    const s = Math.abs(Math.sin(this.yaw));
    const hx = c * 3.05 + s * 9.8;
    const hz = s * 3.05 + c * 9.8;
    return {
      minX: this.position.x - hx,
      maxX: this.position.x + hx,
      minY: this.position.y - 0.8,
      maxY: this.position.y + 1.45,
      minZ: this.position.z - hz,
      maxZ: this.position.z + hz,
      tag: 'ship-deck',
      steppable: true
    };
  }

  getExitPosition() {
    if (this.isDespawned) return this.position.clone();

    this._tmpQuat.setFromAxisAngle(this._upAxis, this.yaw);

    // If berthed near dock/pier, check pier/gangway landing first
    if (this._isBerthed()) {
      const dockOffsets = [
        new THREE.Vector3(-8.4, 0, 0),
        new THREE.Vector3(-6.2, 1.45, 0)
      ];
      for (const off of dockOffsets) {
        const candidate = off.clone().applyQuaternion(this._tmpQuat).add(this.position);
        const groundY = this.collisionSystem?.getGroundHeightAt
          ? this.collisionSystem.getGroundHeightAt(candidate.x, candidate.z, this.position.y + 2.8)
          : 0;
        const wz = this.collisionSystem?.getWaterZoneAt?.(candidate.x, candidate.z);
        if (!wz || groundY >= wz.waterY + 0.5) {
          candidate.y = Math.max(groundY, this.position.y + 1.15);
          return candidate;
        }
      }
    }

    // Otherwise safely disembark onto the ship's own walkable main deck in front of the bridge
    const deckSpot = new THREE.Vector3(0, 1.46, -2.2)
      .applyQuaternion(this._tmpQuat)
      .add(this.position);
    deckSpot.y = this.position.y + 1.46;
    return deckSpot;
  }

  getDriveHudState() {
    return {
      modelName: this.modelName,
      categoryLabel: this.categoryLabel,
      kmh: Math.round(Math.abs(this.speed) * 3.6),
      gear: Math.abs(this.speed) > 0.25 ? 'NAV' : 'IDLE',
      fuel: Math.round(this.fuel),
      condition: Math.round(this.condition),
      isBraking: this.isBraking
    };
  }

  setOccupied(occupied) {
    if (this.isDespawned) return;
    this.isOccupied = occupied;
    if (occupied) {
      this.hasBeenDrivenByPlayer = true;
      this._startupTimer = 1.4;
      this._smokeAccum = 0.25;
      this.onPlayerBoard?.(this);
      this.vehicleAudio?.playHorn?.('ship');
      this.onHorn?.('ship', this.position);
      this._emitFunnelSmoke(3);
    } else {
      this.isBraking = false;
      this.rudderAngle = 0;
    }
    this._syncDeckColliders();
  }

  _emitFunnelSmoke(count = 1) {
    if (!this.exhaustSystem?.emit) return;
    this._tmpQuat.setFromAxisAngle(this._upAxis, this.yaw);
    const origin = this._funnelLocalPos.clone().applyQuaternion(this._tmpQuat).add(this.position);
    for (let i = 0; i < count; i++) {
      const jitterX = (Math.random() - 0.5) * 0.35;
      const jitterZ = (Math.random() - 0.5) * 0.35;
      const spawnPos = new THREE.Vector3(origin.x + jitterX, origin.y + i * 0.22, origin.z + jitterZ);
      this.exhaustSystem.emit(spawnPos, {
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 0.45 - Math.sin(this.yaw) * 0.6,
          1.7 + Math.random() * 0.8,
          (Math.random() - 0.5) * 0.45 - Math.cos(this.yaw) * 0.6
        ),
        color: this._startupTimer > 0 ? 0x475569 : 0x64748b,
        size: this._startupTimer > 0 ? 0.62 : 0.45,
        grow: 2.3,
        life: 1.55,
        opacity: this._startupTimer > 0 ? 0.62 : 0.42
      });
    }
  }

  _resolveWaterNavigation(prevX, prevZ) {
    const pos = this.position;
    let collided = false;

    // 1. Keep vessel within deep navigable water zone & world bounds
    const wz = this.collisionSystem?.getWaterZoneAt?.(pos.x, pos.z);
    if (!wz || wz.waterY - wz.bedY < 1.0 || pos.x < 264.5) {
      pos.x = prevX;
      pos.z = prevZ;
      collided = true;
    }

    if (this.collisionSystem?.worldBounds) {
      const b = this.collisionSystem.worldBounds;
      const margin = 4.5;
      if (
        pos.x < b.minX + margin ||
        pos.x > b.maxX - margin ||
        pos.z < b.minZ + margin ||
        pos.z > b.maxZ - margin
      ) {
        pos.x = THREE.MathUtils.clamp(pos.x, b.minX + margin, b.maxX - margin);
        pos.z = THREE.MathUtils.clamp(pos.z, b.minZ + margin, b.maxZ - margin);
        collided = true;
      }
    }

    // 2. 3-circle hull collision against docks, piers, and solid coastal structures
    if (this.collisionSystem?.colliders) {
      const r = 2.48;
      const span = 7.4;
      const fx = Math.sin(this.yaw);
      const fz = Math.cos(this.yaw);

      for (let i = 0; i < this.collisionSystem.colliders.length; i++) {
        const c = this.collisionSystem.colliders[i];
        if (c._owner === this) continue;
        if (c.tag === 'seabed' || c.tag === 'water') continue;
        if (c.maxY <= this.waterY + 0.1 || c.minY >= this.waterY + this.height) continue;

        for (let s = -1; s <= 1; s++) {
          const cx = pos.x + fx * (s * span);
          const cz = pos.z + fz * (s * span);
          if (cx + r <= c.minX || cx - r >= c.maxX || cz + r <= c.minZ || cz - r >= c.maxZ) {
            continue;
          }
          const closestX = Math.max(c.minX, Math.min(cx, c.maxX));
          const closestZ = Math.max(c.minZ, Math.min(cz, c.maxZ));
          const dx = cx - closestX;
          const dz = cz - closestZ;
          const distSq = dx * dx + dz * dz;
          if (distSq < r * r) {
            collided = true;
            if (distSq > 1e-6) {
              const dist = Math.sqrt(distSq);
              const push = r - dist;
              pos.x += (dx / dist) * push;
              pos.z += (dz / dist) * push;
            } else {
              pos.x = prevX;
              pos.z = prevZ;
            }
          }
        }
      }
    }

    return collided;
  }

  update(dt, input) {
    if (this.isDespawned) return;
    this._elapsed += dt;

    let throttle = 0;
    let steer = 0;
    let brake = false;

    if (this.isOccupied) {
      if (input?.consumeHorn?.()) {
        this.vehicleAudio?.playHorn?.('ship');
        this.onHorn?.('ship', this.position);
      }

      if (this._startupTimer > 0) {
        this._startupTimer = Math.max(0, this._startupTimer - dt);
        this._smokeAccum += dt;
        if (this._smokeAccum >= 0.22) {
          this._smokeAccum = 0;
          this._emitFunnelSmoke(1);
        }
      }

      const drive = input?.getDriveAxis
        ? input.getDriveAxis()
        : {
            steer: -(input?.getMovementAxis?.().x || 0),
            throttle: input?.getMovementAxis?.().y || 0
          };
      throttle = drive.throttle || 0;
      steer = drive.steer || 0;
      brake = Boolean(input?.isBraking?.() || input?.isKeyDown?.('Space'));
      this.isBraking = brake;

      const conditionFactor = 0.78 + (this.condition / 100) * 0.22;
      const fuelFactor = this.fuel > 0 ? 1 : 0.45;
      const effectiveMax = this.maxSpeed * conditionFactor * fuelFactor;

      if (brake) {
        this.speed = THREE.MathUtils.lerp(this.speed, 0, 1 - Math.exp(-3.4 * dt));
      } else if (throttle > 0.02) {
        const rate = this.speed < 0 ? this.brakeDecel : this.acceleration;
        this.speed = Math.min(effectiveMax, this.speed + rate * throttle * dt);
      } else if (throttle < -0.02) {
        if (this.speed > 0.4) {
          this.speed = Math.max(0, this.speed - this.brakeDecel * Math.abs(throttle) * dt);
        } else {
          this.speed = Math.max(
            -this.maxReverseSpeed,
            this.speed - this.acceleration * 0.7 * Math.abs(throttle) * dt
          );
        }
      } else {
        this.speed *= Math.exp(-0.85 * dt);
        if (Math.abs(this.speed) < 0.04) this.speed = 0;
      }

      if (this.fuel > 0 && Math.abs(throttle) > 0.05) {
        this.fuel = Math.max(0, this.fuel - 0.1 * Math.abs(throttle) * dt);
      }

      // Cruising funnel smoke
      if (this._startupTimer <= 0 && (Math.abs(this.speed) > 0.6 || Math.abs(throttle) > 0.1)) {
        this._smokeAccum += dt;
        if (this._smokeAccum >= 0.32) {
          this._smokeAccum = 0;
          this._emitFunnelSmoke(1);
        }
      }
    } else {
      // Gently drift to rest when unmanned (never auto-despawn)
      this.speed *= Math.exp(-1.2 * dt);
      if (Math.abs(this.speed) < 0.03) this.speed = 0;
      this.isBraking = false;
    }

    // Rudder turning & marine movement
    this.rudderAngle = THREE.MathUtils.lerp(this.rudderAngle, steer * 0.55, 1 - Math.exp(-7 * dt));
    const speedAuthority = 0.25 + 0.75 * Math.min(1, Math.abs(this.speed) / 4.5);
    const reverseSign = this.speed >= -0.05 ? 1 : -1;
    if (Math.abs(this.speed) > 0.12 || (this.isOccupied && Math.abs(steer) > 0.05)) {
      this.yaw += steer * this.turnRate * speedAuthority * reverseSign * dt;
    }

    const prevX = this.position.x;
    const prevZ = this.position.z;
    this.position.x += Math.sin(this.yaw) * this.speed * dt;
    this.position.z += Math.cos(this.yaw) * this.speed * dt;

    const hit = this._resolveWaterNavigation(prevX, prevZ);
    if (hit) {
      if (Math.abs(this.speed) > 3.2) {
        this.onImpact?.(Math.min(1, Math.abs(this.speed) / 14), this);
        this.condition = Math.max(25, this.condition - Math.min(8, Math.abs(this.speed) * 0.4));
      }
      this.speed *= -0.25;
    }

    // Gentle ocean wave heave, pitch & roll stabilization
    const waveHeave = Math.sin(this._elapsed * 1.45) * 0.045;
    this.position.y = this.waterY + waveHeave;

    const targetPitch =
      Math.sin(this._elapsed * 1.2) * 0.012 - (this.speed / this.maxSpeed) * 0.028;
    const targetRoll =
      Math.cos(this._elapsed * 1.05) * 0.016 +
      steer * Math.min(1, Math.abs(this.speed) / 8) * 0.045;
    this.pitchAngle = THREE.MathUtils.lerp(this.pitchAngle, targetPitch, 1 - Math.exp(-4.5 * dt));
    this.rollAngle = THREE.MathUtils.lerp(this.rollAngle, targetRoll, 1 - Math.exp(-4.5 * dt));

    // Mechanical animations: propeller, rudder, radar, door, gangway, startup rumble
    const propRpm = this.isOccupied ? 4 + Math.abs(this.speed) * 1.8 : 0;
    this.propSpin += propRpm * dt;
    if (this._propellerGroup) this._propellerGroup.rotation.z = this.propSpin;
    if (this._rudderGroup) this._rudderGroup.rotation.y = -this.rudderAngle;
    if (this._radarGroup && this.isOccupied) this._radarGroup.rotation.y += 2.6 * dt;

    const doorTarget = this.isOccupied && this._startupTimer > 0.7 ? 1 : 0;
    this._doorOpenAmount = THREE.MathUtils.lerp(
      this._doorOpenAmount,
      doorTarget,
      1 - Math.exp(-8 * dt)
    );
    if (this._cabinDoorPivot) {
      this._cabinDoorPivot.rotation.y = -this._doorOpenAmount * 1.4;
    }

    const gangwayTarget = !this.isOccupied && this._isBerthed() ? 1 : 0;
    this._gangwayDeploy = THREE.MathUtils.lerp(
      this._gangwayDeploy,
      gangwayTarget,
      1 - Math.exp(-5.5 * dt)
    );
    if (this._gangwayPivot) {
      // 1 -> lowered flat (-0.08 rad toward pier); 0 -> stowed up (+1.28 rad)
      this._gangwayPivot.rotation.z = THREE.MathUtils.lerp(1.28, -0.06, this._gangwayDeploy);
    }

    const rumble =
      this.isOccupied && this._startupTimer > 0 ? Math.sin(this._elapsed * 42) * 0.014 : 0;
    this.visualBody.position.y = rumble;
    this.visualBody.rotation.x = this.pitchAngle;
    this.visualBody.rotation.z = this.rollAngle;

    this._syncDeckColliders();
    this.syncMeshTransform();
  }

  syncMeshTransform() {
    this.mesh.position.copy(this.position);
    this.mesh.rotation.y = this.yaw;

    this._tmpQuat.setFromAxisAngle(this._upAxis, this.yaw);
    this._helmInteractWorld
      .copy(this._helmInteractLocal)
      .applyQuaternion(this._tmpQuat)
      .add(this.position);
  }

  dispose() {
    if (this.isDespawned) return;
    this.isDespawned = true;
    this.speed = 0;

    this.scene?.remove(this.mesh);

    if (this.collisionSystem?.colliders) {
      for (const c of [this._deckCollider, this._bridgeStepCollider, this._gangwayCollider]) {
        const idx = this.collisionSystem.colliders.indexOf(c);
        if (idx !== -1) this.collisionSystem.colliders.splice(idx, 1);
      }
    }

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
