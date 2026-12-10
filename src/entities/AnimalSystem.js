import * as THREE from 'three';

const DOG_VARIANTS = [
  { id: 'golden', coat: 0xd89b44, secondary: 0xedd3a1, collar: 0xd9423a, spotted: false, scale: 1.04 },
  { id: 'brown', coat: 0x6b4228, secondary: 0x472a18, collar: 0x2e8b82, spotted: false, scale: 0.98 },
  { id: 'bicolor', coat: 0x252830, secondary: 0xf0ede6, collar: 0x3b6ea5, spotted: true, scale: 0.94 },
  { id: 'spotted', coat: 0xf1efe9, secondary: 0x24262b, collar: 0xd65d3b, spotted: true, scale: 1.0 },
  { id: 'rust', coat: 0xb96834, secondary: 0xe6c9a2, collar: 0x458b57, spotted: false, scale: 0.9 }
];

const CAT_VARIANTS = [
  { id: 'ginger', coat: 0xd67834, bib: 0xf2dec6, eye: 0x73b84b, scale: 0.98 },
  { id: 'tuxedo', coat: 0x20232a, bib: 0xf3f4f6, eye: 0xd8a82e, scale: 0.95 },
  { id: 'silver', coat: 0x8f96a2, bib: 0xdde2e8, eye: 0x5fb076, scale: 0.92 },
  { id: 'calico', coat: 0xe8dcc8, bib: 0x855336, eye: 0xd49c2a, scale: 0.96 },
  { id: 'siamese', coat: 0xdfd3be, bib: 0x4f3b2f, eye: 0x4c8ec9, scale: 0.94 }
];

const BIRD_VARIANTS = [
  { id: 'seagull', body: 0xf4f7fb, wing: 0xdce4ee, tip: 0x38414d, beak: 0xe8a825, scale: 1.05 },
  { id: 'tern', body: 0xeff3f7, wing: 0xb8c3cf, tip: 0x2b313a, beak: 0xd96e27, scale: 0.92 },
  { id: 'park-dove', body: 0xa2aab5, wing: 0x838c99, tip: 0x4c5460, beak: 0xc99648, scale: 0.85 },
  { id: 'sparrow-gull', body: 0x8d6f56, wing: 0x705641, tip: 0x453528, beak: 0xd69f3a, scale: 0.8 }
];

const DUCK_VARIANTS = [
  { id: 'mallard-drake', body: 0x8b8175, head: 0x1d6b47, wing: 0x61564a, ring: true, scale: 1.0 },
  { id: 'mallard-hen', body: 0x7e6248, head: 0x755940, wing: 0x5c4430, ring: false, scale: 0.94 },
  { id: 'shorebird', body: 0xe6e1d6, head: 0xdcd6c8, wing: 0x9fa6b0, ring: false, scale: 0.86 }
];

/**
 * Manages ambient articulated 3D wildlife across Oakwood Suburbs, Oakwood Park,
 * Harbor River, City Library/Central Park, and Sunset Bay Beach & Resort:
 * - Dogs (walking, trotting, sitting, bark-bobbing, wagging tails)
 * - Cats (prowling, walking, loafing, swaying tails)
 * - Seagulls & Park Birds (smooth elliptical / figure-8 soaring & flapping)
 * - Ducks & Shorebirds (water-edge paddling & shoreline waddling)
 *
 * Uses pooled shared geometries/materials, ground height clamping, soft player
 * personal-space avoidance, graphics-preset shadow/LOD scaling, and distance culling.
 */
export class AnimalSystem {
  constructor(scene, collisionSystem, isMobile = false) {
    this.scene = scene;
    this.collisionSystem = collisionSystem;
    this.isMobile = isMobile;

    this.animals = [];
    this.dogs = [];
    this.cats = [];
    this.birds = [];
    this.ducks = [];

    this._sharedGeos = null;
    this._matCache = new Map();
    this._disposables = [];

    this.cullDistSq = 75 * 75;
    this.shadowsEnabled = !isMobile;
    this.lodLevel = isMobile ? 'medium' : 'high';
    this.visibleCount = 0;

    this._tmpVec = new THREE.Vector3();
    this._avoidVec = new THREE.Vector3();
  }

  /**
   * Populates wildlife across world zones. Accepts optional anchor config:
   * { parkAnchors, libraryPlaza, townPlazas, beachShore, riverSky }
   * Falling back to sensible defaults covering Oakwood Suburbs, Harbor River,
   * City Library/Central Park, and Sunset Bay Beach/Resort.
   */
  populate(anchors = {}) {
    this._clearEntities();
    this._ensureSharedAssets();

    const resolved = this._resolveAnchors(anchors || {});

    this._spawnDogs(resolved);
    this._spawnCats(resolved);
    this._spawnBirds(resolved);
    this._spawnDucks(resolved);

    this.applyGraphicsSettings({
      lodLevel: this.lodLevel,
      shadowQuality: this.shadowsEnabled ? 'medium' : 'off'
    });
  }

  _resolveAnchors(anchors) {
    const defaultParks = [
      { x: 0, y: 0.14, z: 66.2, radius: 6.8, label: 'oakwood-park' },
      { x: -18, y: 0.14, z: 7.1, radius: 6.5, label: 'oakwood-maple-west' },
      { x: 20, y: 0.14, z: -7.1, radius: 6.5, label: 'oakwood-maple-east' },
      { x: 180, y: 0.14, z: 30, radius: 15.0, label: 'city-central-park' }
    ];

    const defaultLibrary = [
      { x: 178, y: 0.16, z: -24, radius: 7.0, label: 'city-library-plaza' }
    ];

    const defaultTownPlazas = [
      { x: -16, y: 0.02, z: 22, radius: 4.5, label: 'oakwood-yard-sw' },
      { x: 18, y: 0.02, z: -23, radius: 4.5, label: 'oakwood-yard-ne' },
      { x: 142, y: 0.14, z: -18, radius: 6.5, label: 'town-courtyard' },
      { x: 230, y: 0.14, z: -42, radius: 6.8, label: 'resort-patio' }
    ];

    const defaultBeach = {
      x: 248,
      y: 0.0,
      z: 10,
      shoreX: 256,
      waterX: 261,
      waterY: -0.35,
      minZ: -64,
      maxZ: 64,
      radius: 16
    };

    const defaultRiver = {
      x: 96,
      y: 15,
      z: 0,
      bankLeftX: 72.5,
      bankRightX: 119.5,
      waterY: -0.35,
      minZ: -85,
      maxZ: 85,
      radius: 20
    };

    const parkAnchors = this._normalizeAnchorList(anchors.parkAnchors, defaultParks, 8.0);
    const libraryPlaza = this._normalizeAnchorList(anchors.libraryPlaza, defaultLibrary, 7.0);
    const townPlazas = this._normalizeAnchorList(anchors.townPlazas, defaultTownPlazas, 6.0);

    const beachList = this._normalizeAnchorList(anchors.beachShore, [defaultBeach], 14.0);
    const beachRaw = Array.isArray(anchors.beachShore) ? anchors.beachShore[0] : anchors.beachShore;
    const beachPrimary = {
      ...defaultBeach,
      ...beachList[0],
      shoreX: beachRaw?.shoreX ?? (beachList[0].x + 8),
      waterX: beachRaw?.waterX ?? (beachList[0].x + 13),
      waterY: beachRaw?.waterY ?? -0.35,
      minZ: beachRaw?.minZ ?? (beachList[0].z - 60),
      maxZ: beachRaw?.maxZ ?? (beachList[0].z + 60)
    };

    const riverList = this._normalizeAnchorList(anchors.riverSky, [defaultRiver], 18.0);
    const riverRaw = Array.isArray(anchors.riverSky) ? anchors.riverSky[0] : anchors.riverSky;
    const riverPrimary = {
      ...defaultRiver,
      ...riverList[0],
      bankLeftX: riverRaw?.bankLeftX ?? (riverList[0].x - 23.5),
      bankRightX: riverRaw?.bankRightX ?? (riverList[0].x + 23.5),
      waterY: riverRaw?.waterY ?? -0.35,
      minZ: riverRaw?.minZ ?? (riverList[0].z - 80),
      maxZ: riverRaw?.maxZ ?? (riverList[0].z + 80)
    };

    return {
      parkAnchors,
      libraryPlaza,
      townPlazas,
      beachShore: beachPrimary,
      beachList,
      riverSky: riverPrimary,
      riverList
    };
  }

  _normalizeAnchorList(input, fallbacks, defaultRadius = 7.0) {
    if (!input) return fallbacks.map((f) => ({ ...f }));
    const rawItems = Array.isArray(input)
      ? input
      : (typeof input === 'object' && ('x' in input || 'pos' in input || 'center' in input || 'isVector3' in input))
        ? [input]
        : Object.values(input);

    const parsed = [];
    for (const item of rawItems) {
      if (!item) continue;
      const src = item.pos || item.center || item.position || item;
      if (typeof src.x === 'number' && typeof src.z === 'number') {
        parsed.push({
          x: src.x,
          y: typeof src.y === 'number' ? src.y : 0.14,
          z: src.z,
          radius: item.radius ?? (item.width ? Math.min(item.width, item.depth || item.width) * 0.42 : defaultRadius)
        });
      }
    }
    return parsed.length > 0 ? parsed : fallbacks.map((f) => ({ ...f }));
  }

  _ensureSharedAssets() {
    if (this._sharedGeos) return;

    const geos = {
      // Shared eye / nose
      eye: new THREE.SphereGeometry(0.015, 6, 6),

      // Dog parts
      dogTorso: new THREE.CapsuleGeometry(0.112, 0.27, 6, 10),
      dogChest: new THREE.SphereGeometry(0.128, 10, 8),
      dogRump: new THREE.SphereGeometry(0.112, 10, 8),
      dogNeck: new THREE.CylinderGeometry(0.064, 0.086, 0.14, 8),
      dogHead: new THREE.SphereGeometry(0.098, 10, 8),
      dogSnout: new THREE.CapsuleGeometry(0.042, 0.064, 5, 8),
      dogNose: new THREE.SphereGeometry(0.021, 6, 6),
      dogEar: new THREE.CapsuleGeometry(0.024, 0.072, 4, 6),
      dogTail: new THREE.CapsuleGeometry(0.021, 0.145, 4, 6),
      dogUpperLeg: new THREE.CapsuleGeometry(0.028, 0.105, 4, 6),
      dogLowerLeg: new THREE.CapsuleGeometry(0.021, 0.098, 4, 6),
      dogPaw: new THREE.SphereGeometry(0.027, 6, 6),
      dogCollar: new THREE.TorusGeometry(0.078, 0.014, 6, 12),
      dogSpot: new THREE.SphereGeometry(0.052, 8, 6),

      // Cat parts
      catTorso: new THREE.CapsuleGeometry(0.072, 0.21, 6, 10),
      catChest: new THREE.SphereGeometry(0.076, 8, 8),
      catHaunch: new THREE.SphereGeometry(0.078, 8, 8),
      catHead: new THREE.SphereGeometry(0.068, 10, 8),
      catMuzzle: new THREE.SphereGeometry(0.029, 8, 6),
      catEar: new THREE.ConeGeometry(0.024, 0.058, 4),
      catInnerEar: new THREE.ConeGeometry(0.013, 0.034, 4),
      catWhisker: new THREE.CylinderGeometry(0.002, 0.001, 0.09, 4),
      catTailBase: new THREE.CapsuleGeometry(0.015, 0.12, 4, 6),
      catTailTip: new THREE.CapsuleGeometry(0.012, 0.10, 4, 6),
      catLeg: new THREE.CapsuleGeometry(0.017, 0.12, 4, 6),
      catPaw: new THREE.SphereGeometry(0.019, 6, 6),

      // Bird / Seagull parts
      birdBody: new THREE.SphereGeometry(0.11, 10, 8),
      birdHead: new THREE.SphereGeometry(0.062, 8, 8),
      birdBeak: new THREE.ConeGeometry(0.021, 0.092, 6),
      birdTail: new THREE.ConeGeometry(0.074, 0.16, 4),
      birdInnerWing: new THREE.CylinderGeometry(0.044, 0.056, 0.27, 6),
      birdOuterWing: new THREE.ConeGeometry(0.046, 0.27, 5),

      // Duck / Shorebird parts
      duckBody: new THREE.SphereGeometry(0.12, 10, 8),
      duckWingFold: new THREE.SphereGeometry(0.088, 8, 6),
      duckNeck: new THREE.CylinderGeometry(0.036, 0.05, 0.09, 8),
      duckRing: new THREE.TorusGeometry(0.04, 0.008, 5, 10),
      duckHead: new THREE.SphereGeometry(0.064, 8, 8),
      duckBill: new THREE.CapsuleGeometry(0.023, 0.052, 4, 6),
      duckTail: new THREE.ConeGeometry(0.042, 0.095, 5),
      duckLeg: new THREE.CylinderGeometry(0.011, 0.01, 0.085, 5),
      duckFoot: new THREE.ConeGeometry(0.032, 0.048, 3)
    };

    // Orient capsule torsos along Z (+Z forward) once on shared geo where convenient
    geos.dogTorso.rotateX(Math.PI / 2);
    geos.dogSnout.rotateX(Math.PI / 2);
    geos.catTorso.rotateX(Math.PI / 2);
    geos.duckBill.rotateX(Math.PI / 2);
    geos.birdBeak.rotateX(Math.PI / 2);
    geos.birdTail.rotateX(-Math.PI / 2);

    for (const geo of Object.values(geos)) {
      this._disposables.push(geo);
    }
    this._sharedGeos = geos;
  }

  _getMat(hex, roughness = 0.78, metalness = 0.02) {
    const key = `${hex}_${roughness}_${metalness}`;
    let mat = this._matCache.get(key);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({
        color: hex,
        roughness,
        metalness
      });
      this._matCache.set(key, mat);
      this._disposables.push(mat);
    }
    return mat;
  }

  _buildDogRig(variant) {
    const g = this._sharedGeos;
    const coatMat = this._getMat(variant.coat, 0.84);
    const secMat = this._getMat(variant.secondary, 0.84);
    const collarMat = this._getMat(variant.collar, 0.55);
    const darkMat = this._getMat(0x16171c, 0.25, 0.05);

    const root = new THREE.Group();
    const visualPivot = new THREE.Group();
    visualPivot.scale.setScalar(variant.scale);
    root.add(visualPivot);

    const bodyPivot = new THREE.Group();
    bodyPivot.position.set(0, 0.36, 0);
    visualPivot.add(bodyPivot);

    const torso = new THREE.Mesh(g.dogTorso, coatMat);
    const chest = new THREE.Mesh(g.dogChest, variant.spotted ? coatMat : secMat);
    chest.position.set(0, 0.02, 0.14);
    chest.scale.set(0.95, 1.08, 1.0);
    const rump = new THREE.Mesh(g.dogRump, coatMat);
    rump.position.set(0, -0.01, -0.14);
    bodyPivot.add(torso, chest, rump);

    if (variant.spotted) {
      const spot1 = new THREE.Mesh(g.dogSpot, secMat);
      spot1.position.set(0.065, 0.055, 0.02);
      spot1.scale.set(0.75, 0.65, 1.25);
      const spot2 = new THREE.Mesh(g.dogSpot, secMat);
      spot2.position.set(-0.072, 0.04, -0.09);
      spot2.scale.set(0.7, 0.6, 1.0);
      bodyPivot.add(spot1, spot2);
    }

    // Neck + Collar + Head Pivot
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.11, 0.20);
    bodyPivot.add(headPivot);

    const neck = new THREE.Mesh(g.dogNeck, coatMat);
    neck.rotation.x = 0.35;
    neck.position.set(0, 0.05, 0.03);

    const collar = new THREE.Mesh(g.dogCollar, collarMat);
    collar.rotation.x = Math.PI / 2 - 0.35;
    collar.position.set(0, 0.035, 0.025);

    const head = new THREE.Mesh(g.dogHead, coatMat);
    head.position.set(0, 0.145, 0.075);
    head.scale.set(0.96, 0.94, 1.06);

    const snout = new THREE.Mesh(g.dogSnout, secMat);
    snout.position.set(0, 0.118, 0.175);

    const nose = new THREE.Mesh(g.dogNose, darkMat);
    nose.position.set(0, 0.132, 0.228);

    const eyeL = new THREE.Mesh(g.eye, darkMat);
    eyeL.position.set(0.046, 0.168, 0.155);
    const eyeR = new THREE.Mesh(g.eye, darkMat);
    eyeR.position.set(-0.046, 0.168, 0.155);

    const leftEarPivot = new THREE.Group();
    leftEarPivot.position.set(0.088, 0.17, 0.058);
    const leftEar = new THREE.Mesh(g.dogEar, secMat);
    leftEar.position.set(0.01, -0.05, -0.005);
    leftEar.rotation.z = -0.22;
    leftEarPivot.add(leftEar);

    const rightEarPivot = new THREE.Group();
    rightEarPivot.position.set(-0.088, 0.17, 0.058);
    const rightEar = new THREE.Mesh(g.dogEar, secMat);
    rightEar.position.set(-0.01, -0.05, -0.005);
    rightEar.rotation.z = 0.22;
    rightEarPivot.add(rightEar);

    headPivot.add(neck, collar, head, snout, nose, eyeL, eyeR, leftEarPivot, rightEarPivot);

    // Wagging Tail Pivot
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.06, -0.22);
    const tail = new THREE.Mesh(g.dogTail, coatMat);
    tail.rotation.x = -0.75;
    tail.position.set(0, 0.065, -0.06);
    tailPivot.add(tail);
    bodyPivot.add(tailPivot);

    // 4 Articulated Legs
    const buildLeg = (x, z, pawMat) => {
      const hipPivot = new THREE.Group();
      hipPivot.position.set(x, -0.03, z);
      const upper = new THREE.Mesh(g.dogUpperLeg, coatMat);
      upper.position.set(0, -0.075, 0);
      const kneePivot = new THREE.Group();
      kneePivot.position.set(0, -0.145, 0);
      const lower = new THREE.Mesh(g.dogLowerLeg, coatMat);
      lower.position.set(0, -0.065, 0);
      const paw = new THREE.Mesh(g.dogPaw, pawMat);
      paw.scale.set(1.0, 0.68, 1.28);
      paw.position.set(0, -0.135, 0.012);
      kneePivot.add(lower, paw);
      hipPivot.add(upper, kneePivot);
      bodyPivot.add(hipPivot);
      return { hipPivot, kneePivot };
    };

    const pawMat = variant.spotted ? secMat : coatMat;
    const fl = buildLeg(0.075, 0.14, pawMat);
    const fr = buildLeg(-0.075, 0.14, pawMat);
    const bl = buildLeg(0.075, -0.14, pawMat);
    const br = buildLeg(-0.075, -0.14, pawMat);

    return {
      root,
      visualPivot,
      bodyPivot,
      headPivot,
      leftEarPivot,
      rightEarPivot,
      tailPivot,
      legs: { fl, fr, bl, br }
    };
  }

  _buildCatRig(variant) {
    const g = this._sharedGeos;
    const coatMat = this._getMat(variant.coat, 0.8);
    const bibMat = this._getMat(variant.bib, 0.82);
    const eyeMat = this._getMat(variant.eye, 0.2, 0.05);
    const noseMat = this._getMat(0xd98389, 0.55);
    const whiskerMat = this._getMat(0xebeef2, 0.4);

    const root = new THREE.Group();
    const visualPivot = new THREE.Group();
    visualPivot.scale.setScalar(variant.scale);
    root.add(visualPivot);

    const bodyPivot = new THREE.Group();
    bodyPivot.position.set(0, 0.24, 0);
    visualPivot.add(bodyPivot);

    const torso = new THREE.Mesh(g.catTorso, coatMat);
    const chest = new THREE.Mesh(g.catChest, bibMat);
    chest.position.set(0, -0.008, 0.115);
    const haunch = new THREE.Mesh(g.catHaunch, coatMat);
    haunch.position.set(0, 0.008, -0.11);
    bodyPivot.add(torso, chest, haunch);

    // Head + Triangular Ears + Whiskers
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.07, 0.16);
    bodyPivot.add(headPivot);

    const head = new THREE.Mesh(g.catHead, coatMat);
    head.position.set(0, 0.055, 0.035);
    head.scale.set(1.04, 0.94, 0.98);

    const muzzle = new THREE.Mesh(g.catMuzzle, bibMat);
    muzzle.position.set(0, 0.038, 0.095);
    muzzle.scale.set(1.1, 0.82, 0.85);

    const nose = new THREE.Mesh(g.dogNose, noseMat);
    nose.scale.setScalar(0.55);
    nose.position.set(0, 0.046, 0.118);

    const eyeL = new THREE.Mesh(g.eye, eyeMat);
    eyeL.scale.setScalar(0.85);
    eyeL.position.set(0.031, 0.068, 0.092);
    const eyeR = new THREE.Mesh(g.eye, eyeMat);
    eyeR.scale.setScalar(0.85);
    eyeR.position.set(-0.031, 0.068, 0.092);

    // Triangular ears
    const earL = new THREE.Mesh(g.catEar, coatMat);
    earL.position.set(0.044, 0.125, 0.032);
    earL.rotation.set(0.12, 0.25, -0.24);
    const earLIn = new THREE.Mesh(g.catInnerEar, noseMat);
    earLIn.position.set(0.045, 0.122, 0.041);
    earLIn.rotation.copy(earL.rotation);

    const earR = new THREE.Mesh(g.catEar, coatMat);
    earR.position.set(-0.044, 0.125, 0.032);
    earR.rotation.set(0.12, -0.25, 0.24);
    const earRIn = new THREE.Mesh(g.catInnerEar, noseMat);
    earRIn.position.set(-0.045, 0.122, 0.041);
    earRIn.rotation.copy(earR.rotation);

    headPivot.add(head, muzzle, nose, eyeL, eyeR, earL, earLIn, earR, earRIn);

    // Whiskers (3 per side)
    for (const side of [-1, 1]) {
      for (const tilt of [-0.18, 0, 0.18]) {
        const w = new THREE.Mesh(g.catWhisker, whiskerMat);
        w.rotation.z = Math.PI / 2 + side * tilt;
        w.rotation.y = side * -0.18;
        w.position.set(side * 0.055, 0.038 + tilt * 0.018, 0.098);
        headPivot.add(w);
      }
    }

    // Articulated 2-segment Expressive Tail
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.035, -0.165);
    const tailBase = new THREE.Mesh(g.catTailBase, coatMat);
    tailBase.rotation.x = -0.65;
    tailBase.position.set(0, 0.055, -0.045);

    const tailTipPivot = new THREE.Group();
    tailTipPivot.position.set(0, 0.105, -0.09);
    const tailTip = new THREE.Mesh(g.catTailTip, bibMat);
    tailTip.rotation.x = -0.22;
    tailTip.position.set(0, 0.055, -0.015);
    tailTipPivot.add(tailTip);
    tailPivot.add(tailBase, tailTipPivot);
    bodyPivot.add(tailPivot);

    const buildLeg = (x, z) => {
      const hipPivot = new THREE.Group();
      hipPivot.position.set(x, -0.025, z);
      const leg = new THREE.Mesh(g.catLeg, coatMat);
      leg.position.set(0, -0.085, 0);
      const paw = new THREE.Mesh(g.catPaw, bibMat);
      paw.scale.set(1, 0.65, 1.25);
      paw.position.set(0, -0.165, 0.01);
      hipPivot.add(leg, paw);
      bodyPivot.add(hipPivot);
      return { hipPivot };
    };

    const fl = buildLeg(0.046, 0.105);
    const fr = buildLeg(-0.046, 0.105);
    const bl = buildLeg(0.048, -0.105);
    const br = buildLeg(-0.048, -0.105);

    return {
      root,
      visualPivot,
      bodyPivot,
      headPivot,
      tailPivot,
      tailTipPivot,
      legs: { fl, fr, bl, br }
    };
  }

  _buildBirdRig(variant) {
    const g = this._sharedGeos;
    const bodyMat = this._getMat(variant.body, 0.72);
    const wingMat = this._getMat(variant.wing, 0.74);
    const tipMat = this._getMat(variant.tip, 0.76);
    const beakMat = this._getMat(variant.beak, 0.5);
    const eyeMat = this._getMat(0x14151a, 0.25);

    const root = new THREE.Group();
    const visualPivot = new THREE.Group();
    visualPivot.scale.setScalar(variant.scale);
    root.add(visualPivot);

    const body = new THREE.Mesh(g.birdBody, bodyMat);
    body.scale.set(0.75, 0.68, 1.55);

    const head = new THREE.Mesh(g.birdHead, bodyMat);
    head.position.set(0, 0.036, 0.175);

    const beak = new THREE.Mesh(g.birdBeak, beakMat);
    beak.position.set(0, 0.03, 0.26);

    const eyeL = new THREE.Mesh(g.eye, eyeMat);
    eyeL.scale.setScalar(0.62);
    eyeL.position.set(0.042, 0.052, 0.205);
    const eyeR = new THREE.Mesh(g.eye, eyeMat);
    eyeR.scale.setScalar(0.62);
    eyeR.position.set(-0.042, 0.052, 0.205);

    const tail = new THREE.Mesh(g.birdTail, wingMat);
    tail.scale.set(1.2, 0.22, 1.0);
    tail.position.set(0, 0.015, -0.21);

    const buildWing = (side) => {
      const wingPivot = new THREE.Group();
      wingPivot.position.set(side * 0.065, 0.025, 0.02);

      const inner = new THREE.Mesh(g.birdInnerWing, wingMat);
      inner.rotation.z = Math.PI / 2;
      inner.scale.set(0.32, 1.0, 1.35);
      inner.position.set(side * 0.13, 0, -0.01);

      const outer = new THREE.Mesh(g.birdOuterWing, tipMat);
      outer.rotation.z = side * -Math.PI / 2;
      outer.rotation.y = side * -0.24;
      outer.scale.set(0.28, 1.0, 1.25);
      outer.position.set(side * 0.37, 0.01, -0.045);

      wingPivot.add(inner, outer);
      visualPivot.add(wingPivot);
      return wingPivot;
    };

    const leftWingPivot = buildWing(1);
    const rightWingPivot = buildWing(-1);
    visualPivot.add(body, head, beak, eyeL, eyeR, tail);

    return {
      root,
      visualPivot,
      leftWingPivot,
      rightWingPivot
    };
  }

  _buildDuckRig(variant) {
    const g = this._sharedGeos;
    const bodyMat = this._getMat(variant.body, 0.78);
    const headMat = this._getMat(variant.head, 0.65);
    const wingMat = this._getMat(variant.wing, 0.8);
    const billMat = this._getMat(0xe08322, 0.52);
    const eyeMat = this._getMat(0x14151a, 0.22);

    const root = new THREE.Group();
    const visualPivot = new THREE.Group();
    visualPivot.scale.setScalar(variant.scale);
    root.add(visualPivot);

    const bodyPivot = new THREE.Group();
    bodyPivot.position.set(0, 0.145, 0);
    visualPivot.add(bodyPivot);

    const body = new THREE.Mesh(g.duckBody, bodyMat);
    body.scale.set(0.84, 0.72, 1.26);

    const wingL = new THREE.Mesh(g.duckWingFold, wingMat);
    wingL.scale.set(0.34, 0.62, 1.12);
    wingL.position.set(0.088, 0.018, -0.01);
    const wingR = new THREE.Mesh(g.duckWingFold, wingMat);
    wingR.scale.set(0.34, 0.62, 1.12);
    wingR.position.set(-0.088, 0.018, -0.01);

    const tail = new THREE.Mesh(g.duckTail, wingMat);
    tail.rotation.x = -0.85;
    tail.position.set(0, 0.055, -0.155);

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.06, 0.105);

    const neck = new THREE.Mesh(g.duckNeck, headMat);
    neck.position.set(0, 0.045, 0.005);

    const head = new THREE.Mesh(g.duckHead, headMat);
    head.position.set(0, 0.105, 0.02);

    const bill = new THREE.Mesh(g.duckBill, billMat);
    bill.scale.set(1.25, 0.55, 1.0);
    bill.position.set(0, 0.095, 0.088);

    const eyeL = new THREE.Mesh(g.eye, eyeMat);
    eyeL.scale.setScalar(0.68);
    eyeL.position.set(0.042, 0.118, 0.058);
    const eyeR = new THREE.Mesh(g.eye, eyeMat);
    eyeR.scale.setScalar(0.68);
    eyeR.position.set(-0.042, 0.118, 0.058);

    headPivot.add(neck, head, bill, eyeL, eyeR);
    if (variant.ring) {
      const ring = new THREE.Mesh(g.duckRing, this._getMat(0xf4f4ef, 0.8));
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, 0.032, 0.006);
      headPivot.add(ring);
    }

    const buildDuckLeg = (x) => {
      const legPivot = new THREE.Group();
      legPivot.position.set(x, -0.06, 0.01);
      const leg = new THREE.Mesh(g.duckLeg, billMat);
      leg.position.set(0, -0.042, 0);
      const foot = new THREE.Mesh(g.duckFoot, billMat);
      foot.scale.set(1.0, 0.25, 1.15);
      foot.rotation.x = Math.PI / 2;
      foot.position.set(0, -0.085, 0.02);
      legPivot.add(leg, foot);
      bodyPivot.add(legPivot);
      return legPivot;
    };

    const leftLegPivot = buildDuckLeg(0.048);
    const rightLegPivot = buildDuckLeg(-0.048);

    bodyPivot.add(body, wingL, wingR, tail, headPivot);

    return {
      root,
      visualPivot,
      bodyPivot,
      headPivot,
      leftLegPivot,
      rightLegPivot
    };
  }

  _spawnDogs(anchors) {
    const spots = [
      { anchor: anchors.parkAnchors[0], ox: -1.8, oz: 1.5, variant: 0 },
      { anchor: anchors.parkAnchors[1] || anchors.parkAnchors[0], ox: 1.2, oz: 0.4, variant: 2 },
      { anchor: anchors.parkAnchors[2] || anchors.parkAnchors[0], ox: -1.0, oz: -0.6, variant: 4 },
      { anchor: anchors.parkAnchors[3] || anchors.parkAnchors[0], ox: 4.5, oz: -3.2, variant: 1 },
      { anchor: anchors.parkAnchors[3] || anchors.parkAnchors[0], ox: -5.2, oz: 4.8, variant: 3 },
      { anchor: anchors.beachShore, ox: -4.0, oz: -14.0, variant: 0 },
      { anchor: anchors.beachShore, ox: -2.0, oz: 18.0, variant: 3 }
    ];

    spots.forEach((cfg, idx) => {
      const variant = DOG_VARIANTS[cfg.variant % DOG_VARIANTS.length];
      const rig = this._buildDogRig(variant);
      const sx = cfg.anchor.x + cfg.ox;
      const sz = cfg.anchor.z + cfg.oz;
      const sy = this._sampleGroundHeight(sx, sz);

      rig.root.position.set(sx, sy, sz);
      this.scene.add(rig.root);

      const animal = {
        id: `dog_${idx}`,
        kind: 'dog',
        rig,
        pos: new THREE.Vector3(sx, sy, sz),
        home: new THREE.Vector3(cfg.anchor.x, sy, cfg.anchor.z),
        homeRadius: Math.min(14, cfg.anchor.radius || 8),
        target: new THREE.Vector3(sx, sy, sz),
        yaw: (idx * 1.4) % (Math.PI * 2),
        state: idx % 4 === 0 ? 'sitting' : 'walking',
        stateTimer: 2.5 + (idx % 3) * 1.8,
        walkSpeed: 1.45,
        trotSpeed: 2.75,
        animPhase: idx * 1.3,
        wagSpeed: 7.5 + (idx % 3) * 1.4,
        barkPhase: 0,
        dodgeRadius: 1.75,
        visible: true
      };
      this._pickNewWanderTarget(animal);
      this.dogs.push(animal);
      this.animals.push(animal);
    });
  }

  _spawnCats(anchors) {
    const spots = [
      { anchor: anchors.townPlazas[0] || anchors.parkAnchors[0], ox: 1.2, oz: -0.8, variant: 0 },
      { anchor: anchors.townPlazas[1] || anchors.parkAnchors[0], ox: -1.4, oz: 1.0, variant: 1 },
      { anchor: anchors.townPlazas[2] || anchors.libraryPlaza[0], ox: 2.0, oz: -1.5, variant: 2 },
      { anchor: anchors.libraryPlaza[0], ox: -2.2, oz: 1.8, variant: 3 },
      { anchor: anchors.townPlazas[3] || anchors.libraryPlaza[0], ox: 1.6, oz: 2.4, variant: 4 },
      { anchor: anchors.parkAnchors[0], ox: 2.6, oz: -2.0, variant: 0 }
    ];

    spots.forEach((cfg, idx) => {
      const variant = CAT_VARIANTS[cfg.variant % CAT_VARIANTS.length];
      const rig = this._buildCatRig(variant);
      const sx = cfg.anchor.x + cfg.ox;
      const sz = cfg.anchor.z + cfg.oz;
      const sy = this._sampleGroundHeight(sx, sz);

      rig.root.position.set(sx, sy, sz);
      this.scene.add(rig.root);

      const animal = {
        id: `cat_${idx}`,
        kind: 'cat',
        rig,
        pos: new THREE.Vector3(sx, sy, sz),
        home: new THREE.Vector3(cfg.anchor.x, sy, cfg.anchor.z),
        homeRadius: Math.min(10, cfg.anchor.radius || 6),
        target: new THREE.Vector3(sx, sy, sz),
        yaw: (idx * 2.1) % (Math.PI * 2),
        state: idx % 2 === 0 ? 'loafing' : 'walking',
        stateTimer: 4.0 + (idx % 3) * 2.2,
        walkSpeed: 0.92,
        prowlSpeed: 1.45,
        animPhase: idx * 1.9,
        dodgeRadius: 2.35,
        visible: true
      };
      this._pickNewWanderTarget(animal);
      this.cats.push(animal);
      this.animals.push(animal);
    });
  }

  _spawnBirds(anchors) {
    const river = anchors.riverSky;
    const beach = anchors.beachShore;
    const oakwoodPark = anchors.parkAnchors[0];
    const cityPark = anchors.parkAnchors[3] || anchors.parkAnchors[anchors.parkAnchors.length - 1];

    const flightZones = [
      { cx: river.x, cz: -32, alt: 16.5, rx: 16, rz: 24, figure8: false, variant: 0 },
      { cx: river.x, cz: 26, alt: 19.0, rx: 18, rz: 28, figure8: true, variant: 1 },
      { cx: river.x + 4, cz: 0, alt: 22.0, rx: 14, rz: 36, figure8: false, variant: 0 },
      { cx: oakwoodPark.x, cz: oakwoodPark.z - 8, alt: 15.5, rx: 19, rz: 15, figure8: true, variant: 2 },
      { cx: oakwoodPark.x + 12, cz: 10, alt: 18.0, rx: 24, rz: 20, figure8: false, variant: 3 },
      { cx: cityPark.x, cz: cityPark.z, alt: 17.0, rx: 20, rz: 18, figure8: true, variant: 2 },
      { cx: cityPark.x - 6, cz: -28, alt: 21.0, rx: 22, rz: 16, figure8: false, variant: 0 },
      { cx: beach.waterX + 12, cz: -22, alt: 15.0, rx: 18, rz: 26, figure8: true, variant: 0 },
      { cx: beach.waterX + 18, cz: 24, alt: 18.5, rx: 22, rz: 30, figure8: false, variant: 1 },
      { cx: beach.shoreX + 6, cz: 4, alt: 13.5, rx: 15, rz: 22, figure8: true, variant: 0 }
    ];

    flightZones.forEach((fz, idx) => {
      const variant = BIRD_VARIANTS[fz.variant % BIRD_VARIANTS.length];
      const rig = this._buildBirdRig(variant);
      this.scene.add(rig.root);

      const animal = {
        id: `bird_${idx}`,
        kind: 'bird',
        rig,
        pos: new THREE.Vector3(fz.cx, fz.alt, fz.cz),
        centerX: fz.cx,
        centerZ: fz.cz,
        altitude: fz.alt,
        rx: fz.rx,
        rz: fz.rz,
        figure8: fz.figure8,
        angularSpeed: (idx % 2 === 0 ? 1 : -1) * (0.24 + (idx % 4) * 0.045),
        phase: idx * 0.85,
        flapPhase: idx * 1.7,
        yaw: 0,
        visible: true
      };
      this.birds.push(animal);
      this.animals.push(animal);
    });
  }

  _spawnDucks(anchors) {
    const river = anchors.riverSky;
    const beach = anchors.beachShore;

    const duckSpots = [
      { x: river.bankLeftX + 2.2, z: -26, mode: 'swimming', waterY: river.waterY, radius: 5.5, variant: 0 },
      { x: river.bankLeftX + 1.8, z: -23.5, mode: 'swimming', waterY: river.waterY, radius: 5.5, variant: 1 },
      { x: river.bankRightX - 2.2, z: 22, mode: 'swimming', waterY: river.waterY, radius: 5.5, variant: 0 },
      { x: river.bankLeftX - 1.5, z: 18, mode: 'shore', waterY: river.waterY, radius: 4.0, variant: 1 },
      { x: beach.waterX - 1.5, z: -12, mode: 'shore', waterY: beach.waterY, radius: 7.0, variant: 2 },
      { x: beach.waterX + 1.5, z: 34, mode: 'swimming', waterY: beach.waterY, radius: 6.5, variant: 2 }
    ];

    duckSpots.forEach((cfg, idx) => {
      const variant = DUCK_VARIANTS[cfg.variant % DUCK_VARIANTS.length];
      const rig = this._buildDuckRig(variant);
      const sy = cfg.mode === 'swimming' ? cfg.waterY : this._sampleShoreHeight(cfg.x, cfg.z, cfg.waterY);
      rig.root.position.set(cfg.x, sy, cfg.z);
      this.scene.add(rig.root);

      const animal = {
        id: `duck_${idx}`,
        kind: 'duck',
        rig,
        mode: cfg.mode,
        waterY: cfg.waterY,
        pos: new THREE.Vector3(cfg.x, sy, cfg.z),
        home: new THREE.Vector3(cfg.x, sy, cfg.z),
        homeRadius: cfg.radius,
        target: new THREE.Vector3(cfg.x, sy, cfg.z),
        yaw: (idx * 1.1) % (Math.PI * 2),
        state: cfg.mode === 'swimming' ? 'paddling' : 'waddling',
        stateTimer: 3.0 + (idx % 3) * 1.6,
        walkSpeed: cfg.mode === 'swimming' ? 0.65 : 0.78,
        animPhase: idx * 1.6,
        dodgeRadius: 2.2,
        visible: true
      };
      this._pickNewWanderTarget(animal);
      this.ducks.push(animal);
      this.animals.push(animal);
    });
  }

  _sampleGroundHeight(x, z) {
    if (this.collisionSystem?.getGroundHeightAt) {
      return this.collisionSystem.getGroundHeightAt(x, z, 2.5);
    }
    return 0;
  }

  _sampleShoreHeight(x, z, waterY = -0.35) {
    const colY = this._sampleGroundHeight(x, z);
    if (colY > 0.02) return colY;
    // Gentle slope toward river or ocean water edge
    if (x > 246 && x < 262) {
      const t = THREE.MathUtils.clamp((x - 246) / 14, 0, 1);
      return THREE.MathUtils.lerp(0.06, waterY + 0.06, t);
    }
    if (x >= 68 && x <= 75) {
      const t = THREE.MathUtils.clamp((x - 68) / 6, 0, 1);
      return THREE.MathUtils.lerp(0.05, waterY + 0.06, t);
    }
    if (x >= 117 && x <= 124) {
      const t = THREE.MathUtils.clamp((124 - x) / 6, 0, 1);
      return THREE.MathUtils.lerp(0.05, waterY + 0.06, t);
    }
    return colY;
  }

  _pickNewWanderTarget(animal) {
    const angle = Math.random() * Math.PI * 2;
    const dist = (0.25 + Math.random() * 0.72) * animal.homeRadius;
    animal.target.set(
      animal.home.x + Math.cos(angle) * dist,
      animal.home.y,
      animal.home.z + Math.sin(angle) * dist
    );
  }

  _applyObstacleAvoidance(animal, nextX, nextZ) {
    const avoid = this._avoidVec.set(0, 0, 0);
    const radius = animal.kind === 'dog' ? 0.42 : 0.3;

    if (this.collisionSystem?.colliders) {
      const cols = this.collisionSystem.colliders;
      for (let i = 0; i < cols.length; i++) {
        const c = cols[i];
        if (c.tag === 'sidewalk' || (c.steppable && c.maxY <= 0.25)) continue;
        if (c.minY > 1.2 || c.maxY < 0.25) continue;

        const cx = Math.max(c.minX, Math.min(nextX, c.maxX));
        const cz = Math.max(c.minZ, Math.min(nextZ, c.maxZ));
        const dx = nextX - cx;
        const dz = nextZ - cz;
        const distSq = dx * dx + dz * dz;
        if (distSq < radius * radius) {
          if (distSq > 1e-5) {
            const dist = Math.sqrt(distSq);
            const push = radius - dist;
            avoid.x += (dx / dist) * push;
            avoid.z += (dz / dist) * push;
          } else {
            avoid.x += radius;
          }
        }
      }
    }

    if (this.collisionSystem?.vehicles) {
      const vehicles = this.collisionSystem.vehicles;
      for (let i = 0; i < vehicles.length; i++) {
        const v = vehicles[i];
        if (!v || v.isDespawned) continue;
        const safeR = (v.collisionRadius || 1.4) + radius + 0.35;
        const dx = nextX - v.position.x;
        const dz = nextZ - v.position.z;
        const distSq = dx * dx + dz * dz;
        if (distSq < safeR * safeR && distSq > 1e-5) {
          const dist = Math.sqrt(distSq);
          const push = safeR - dist;
          avoid.x += (dx / dist) * push;
          avoid.z += (dz / dist) * push;
        }
      }
    }

    return avoid;
  }

  _stepGroundMovement(animal, dt, moveSpeed, playerPos) {
    let dirX = animal.target.x - animal.pos.x;
    let dirZ = animal.target.z - animal.pos.z;
    const distToTarget = Math.hypot(dirX, dirZ);

    if (distToTarget < 0.45) {
      this._pickNewWanderTarget(animal);
      dirX = animal.target.x - animal.pos.x;
      dirZ = animal.target.z - animal.pos.z;
    }

    const len = Math.max(0.001, Math.hypot(dirX, dirZ));
    dirX /= len;
    dirZ /= len;

    let playerNear = false;
    if (playerPos) {
      const pdx = animal.pos.x - playerPos.x;
      const pdz = animal.pos.z - playerPos.z;
      const pDistSq = pdx * pdx + pdz * pdz;
      const dodgeR = animal.dodgeRadius || 2.0;
      if (pDistSq < dodgeR * dodgeR && pDistSq > 1e-4) {
        playerNear = true;
        const pDist = Math.sqrt(pDistSq);
        const weight = ((dodgeR - pDist) / dodgeR) * 1.9;
        dirX += (pdx / pDist) * weight;
        dirZ += (pdz / pDist) * weight;
      }
    }

    const norm = Math.max(0.001, Math.hypot(dirX, dirZ));
    dirX /= norm;
    dirZ /= norm;

    const speed = playerNear ? Math.max(moveSpeed, 1.85) : moveSpeed;
    let nextX = animal.pos.x + dirX * speed * dt;
    let nextZ = animal.pos.z + dirZ * speed * dt;

    // Keep within home anchor zone
    const hdx = nextX - animal.home.x;
    const hdz = nextZ - animal.home.z;
    const hDist = Math.hypot(hdx, hdz);
    if (hDist > animal.homeRadius) {
      nextX = animal.home.x + (hdx / hDist) * animal.homeRadius;
      nextZ = animal.home.z + (hdz / hDist) * animal.homeRadius;
      this._pickNewWanderTarget(animal);
    }

    const avoid = this._applyObstacleAvoidance(animal, nextX, nextZ);
    if (avoid.x !== 0 || avoid.z !== 0) {
      nextX += avoid.x;
      nextZ += avoid.z;
      if (Math.hypot(avoid.x, avoid.z) > 0.08) {
        this._pickNewWanderTarget(animal);
      }
    }

    const moveDx = nextX - animal.pos.x;
    const moveDz = nextZ - animal.pos.z;
    if (moveDx * moveDx + moveDz * moveDz > 1e-5) {
      const targetYaw = Math.atan2(moveDx, moveDz);
      animal.yaw = this._lerpAngle(animal.yaw, targetYaw, 1 - Math.exp(-8.0 * dt));
    }

    animal.pos.x = nextX;
    animal.pos.z = nextZ;

    const targetY =
      animal.kind === 'duck'
        ? (animal.mode === 'swimming' ? animal.waterY : this._sampleShoreHeight(nextX, nextZ, animal.waterY))
        : this._sampleGroundHeight(nextX, nextZ);

    animal.pos.y = THREE.MathUtils.lerp(animal.pos.y, targetY, 1 - Math.exp(-10 * dt));
    return playerNear;
  }

  _lerpAngle(current, target, alpha) {
    let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return current + diff * alpha;
  }

  _updateDog(dog, dt, elapsedSec, playerPos) {
    dog.stateTimer -= dt;
    if (dog.stateTimer <= 0) {
      const r = Math.random();
      if (r < 0.42) {
        dog.state = 'walking';
        dog.stateTimer = 4.0 + Math.random() * 4.5;
        this._pickNewWanderTarget(dog);
      } else if (r < 0.7) {
        dog.state = 'trotting';
        dog.stateTimer = 3.0 + Math.random() * 3.5;
        this._pickNewWanderTarget(dog);
      } else if (r < 0.87) {
        dog.state = 'sitting';
        dog.stateTimer = 3.2 + Math.random() * 3.0;
      } else {
        dog.state = 'barking';
        dog.stateTimer = 1.8 + Math.random() * 1.1;
        dog.barkPhase = 0;
      }
    }

    // Soft personal-space check interrupts sit if player gets too close
    if (playerPos && (dog.state === 'sitting' || dog.state === 'barking')) {
      const pdSq = (dog.pos.x - playerPos.x) ** 2 + (dog.pos.z - playerPos.z) ** 2;
      if (pdSq < dog.dodgeRadius * dog.dodgeRadius) {
        dog.state = 'trotting';
        dog.stateTimer = 2.5;
      }
    }

    const rig = dog.rig;
    const relax = 1 - Math.exp(-10 * dt);
    const isMoving = dog.state === 'walking' || dog.state === 'trotting';

    if (isMoving) {
      const spd = dog.state === 'trotting' ? dog.trotSpeed : dog.walkSpeed;
      this._stepGroundMovement(dog, dt, spd, playerPos);
      dog.animPhase += dt * (dog.state === 'trotting' ? 12.5 : 7.8);

      const stride = dog.state === 'trotting' ? 0.58 : 0.42;
      const sA = Math.sin(dog.animPhase) * stride;
      const sB = Math.sin(dog.animPhase + Math.PI) * stride;

      rig.legs.fl.hipPivot.rotation.x = sA;
      rig.legs.br.hipPivot.rotation.x = sA;
      rig.legs.fr.hipPivot.rotation.x = sB;
      rig.legs.bl.hipPivot.rotation.x = sB;

      rig.legs.fl.kneePivot.rotation.x = Math.max(0, -Math.cos(dog.animPhase)) * 0.45;
      rig.legs.fr.kneePivot.rotation.x = Math.max(0, Math.cos(dog.animPhase)) * 0.45;
      rig.legs.bl.kneePivot.rotation.x = -Math.max(0, Math.cos(dog.animPhase)) * 0.35;
      rig.legs.br.kneePivot.rotation.x = -Math.max(0, -Math.cos(dog.animPhase)) * 0.35;

      rig.bodyPivot.position.y = THREE.MathUtils.lerp(
        rig.bodyPivot.position.y,
        0.36 + Math.abs(Math.sin(dog.animPhase)) * 0.025,
        relax
      );
      rig.bodyPivot.rotation.x = THREE.MathUtils.lerp(
        rig.bodyPivot.rotation.x,
        Math.cos(dog.animPhase) * 0.04,
        relax
      );
      rig.headPivot.rotation.x = THREE.MathUtils.lerp(
        rig.headPivot.rotation.x,
        Math.sin(dog.animPhase) * 0.06,
        relax
      );
      rig.leftEarPivot.rotation.z = Math.sin(dog.animPhase * 1.2) * 0.14;
      rig.rightEarPivot.rotation.z = -Math.sin(dog.animPhase * 1.2) * 0.14;
    } else if (dog.state === 'sitting') {
      const groundY = this._sampleGroundHeight(dog.pos.x, dog.pos.z);
      dog.pos.y = THREE.MathUtils.lerp(dog.pos.y, groundY, relax);

      rig.bodyPivot.position.y = THREE.MathUtils.lerp(rig.bodyPivot.position.y, 0.27, relax);
      rig.bodyPivot.rotation.x = THREE.MathUtils.lerp(rig.bodyPivot.rotation.x, -0.34, relax);
      rig.headPivot.rotation.x = THREE.MathUtils.lerp(rig.headPivot.rotation.x, 0.26, relax);

      rig.legs.fl.hipPivot.rotation.x = THREE.MathUtils.lerp(rig.legs.fl.hipPivot.rotation.x, 0.25, relax);
      rig.legs.fr.hipPivot.rotation.x = THREE.MathUtils.lerp(rig.legs.fr.hipPivot.rotation.x, 0.25, relax);
      rig.legs.bl.hipPivot.rotation.x = THREE.MathUtils.lerp(rig.legs.bl.hipPivot.rotation.x, -0.85, relax);
      rig.legs.br.hipPivot.rotation.x = THREE.MathUtils.lerp(rig.legs.br.hipPivot.rotation.x, -0.85, relax);
      rig.legs.bl.kneePivot.rotation.x = THREE.MathUtils.lerp(rig.legs.bl.kneePivot.rotation.x, 1.1, relax);
      rig.legs.br.kneePivot.rotation.x = THREE.MathUtils.lerp(rig.legs.br.kneePivot.rotation.x, 1.1, relax);
    } else {
      // Bark-bob
      dog.barkPhase += dt * 13.5;
      const barkBob = Math.max(0, Math.sin(dog.barkPhase));
      rig.bodyPivot.position.y = THREE.MathUtils.lerp(
        rig.bodyPivot.position.y,
        0.36 + barkBob * 0.035,
        relax
      );
      rig.bodyPivot.rotation.x = THREE.MathUtils.lerp(
        rig.bodyPivot.rotation.x,
        -barkBob * 0.12,
        relax
      );
      rig.headPivot.rotation.x = THREE.MathUtils.lerp(
        rig.headPivot.rotation.x,
        -barkBob * 0.28,
        relax
      );
      rig.leftEarPivot.rotation.z = barkBob * 0.26;
      rig.rightEarPivot.rotation.z = -barkBob * 0.26;
      for (const leg of Object.values(rig.legs)) {
        leg.hipPivot.rotation.x = THREE.MathUtils.lerp(leg.hipPivot.rotation.x, 0, relax);
        leg.kneePivot.rotation.x = THREE.MathUtils.lerp(leg.kneePivot.rotation.x, 0, relax);
      }
    }

    // Continuous happy tail wag
    const wagMult = dog.state === 'barking' ? 1.55 : 1.0;
    rig.tailPivot.rotation.y = Math.sin(elapsedSec * dog.wagSpeed * wagMult + dog.animPhase) * 0.45;
    rig.tailPivot.rotation.x = Math.cos(elapsedSec * dog.wagSpeed * 0.5) * 0.12;

    rig.root.position.copy(dog.pos);
    rig.visualPivot.rotation.y = dog.yaw;
  }

  _updateCat(cat, dt, elapsedSec, playerPos) {
    cat.stateTimer -= dt;
    if (cat.stateTimer <= 0) {
      const r = Math.random();
      if (r < 0.45) {
        cat.state = 'walking';
        cat.stateTimer = 4.2 + Math.random() * 4.0;
        this._pickNewWanderTarget(cat);
      } else if (r < 0.68) {
        cat.state = 'prowling';
        cat.stateTimer = 2.8 + Math.random() * 2.5;
        this._pickNewWanderTarget(cat);
      } else {
        cat.state = 'loafing';
        cat.stateTimer = 5.0 + Math.random() * 4.5;
      }
    }

    if (playerPos && cat.state === 'loafing') {
      const pdSq = (cat.pos.x - playerPos.x) ** 2 + (cat.pos.z - playerPos.z) ** 2;
      if (pdSq < cat.dodgeRadius * cat.dodgeRadius) {
        cat.state = 'prowling';
        cat.stateTimer = 3.0;
      }
    }

    const rig = cat.rig;
    const relax = 1 - Math.exp(-9 * dt);
    const isMoving = cat.state === 'walking' || cat.state === 'prowling';

    if (isMoving) {
      const spd = cat.state === 'prowling' ? cat.prowlSpeed : cat.walkSpeed;
      this._stepGroundMovement(cat, dt, spd, playerPos);
      cat.animPhase += dt * (cat.state === 'prowling' ? 9.2 : 6.4);

      const stride = cat.state === 'prowling' ? 0.48 : 0.36;
      const sA = Math.sin(cat.animPhase) * stride;
      const sB = Math.sin(cat.animPhase + Math.PI) * stride;
      rig.legs.fl.hipPivot.rotation.x = sA;
      rig.legs.br.hipPivot.rotation.x = sA;
      rig.legs.fr.hipPivot.rotation.x = sB;
      rig.legs.bl.hipPivot.rotation.x = sB;

      const crouch = cat.state === 'prowling' ? -0.025 : 0;
      rig.bodyPivot.position.y = THREE.MathUtils.lerp(
        rig.bodyPivot.position.y,
        0.24 + crouch + Math.abs(Math.sin(cat.animPhase)) * 0.012,
        relax
      );
      rig.headPivot.rotation.y = Math.sin(elapsedSec * 1.1 + cat.animPhase * 0.1) * 0.12;
      rig.headPivot.rotation.x = THREE.MathUtils.lerp(rig.headPivot.rotation.x, 0, relax);
    } else {
      // Calm loafing pose
      const groundY = this._sampleGroundHeight(cat.pos.x, cat.pos.z);
      cat.pos.y = THREE.MathUtils.lerp(cat.pos.y, groundY, relax);
      rig.bodyPivot.position.y = THREE.MathUtils.lerp(rig.bodyPivot.position.y, 0.125, relax);

      rig.legs.fl.hipPivot.rotation.x = THREE.MathUtils.lerp(rig.legs.fl.hipPivot.rotation.x, -1.15, relax);
      rig.legs.fr.hipPivot.rotation.x = THREE.MathUtils.lerp(rig.legs.fr.hipPivot.rotation.x, -1.15, relax);
      rig.legs.bl.hipPivot.rotation.x = THREE.MathUtils.lerp(rig.legs.bl.hipPivot.rotation.x, 1.1, relax);
      rig.legs.br.hipPivot.rotation.x = THREE.MathUtils.lerp(rig.legs.br.hipPivot.rotation.x, 1.1, relax);

      rig.headPivot.rotation.y = Math.sin(elapsedSec * 0.8 + cat.animPhase) * 0.24;
      rig.headPivot.rotation.x = Math.sin(elapsedSec * 0.5) * 0.06;
    }

    // Expressive sinuous tail sway
    rig.tailPivot.rotation.y = Math.sin(elapsedSec * 2.1 + cat.animPhase) * 0.34;
    rig.tailTipPivot.rotation.y = Math.sin(elapsedSec * 2.1 + cat.animPhase - 0.9) * 0.42;

    rig.root.position.copy(cat.pos);
    rig.visualPivot.rotation.y = cat.yaw;
  }

  _updateBird(bird, dt, elapsedSec) {
    bird.phase += dt * bird.angularSpeed;
    const t = bird.phase;

    const prevX = bird.pos.x;
    const prevZ = bird.pos.z;

    let nextX;
    let nextZ;
    if (bird.figure8) {
      nextX = bird.centerX + Math.sin(t) * bird.rx;
      nextZ = bird.centerZ + Math.sin(t * 2) * (bird.rz * 0.55);
    } else {
      nextX = bird.centerX + Math.cos(t) * bird.rx;
      nextZ = bird.centerZ + Math.sin(t) * bird.rz;
    }

    const nextY = bird.altitude + Math.sin(elapsedSec * 0.85 + bird.flapPhase) * 0.85;
    bird.pos.set(nextX, nextY, nextZ);

    const dx = nextX - prevX;
    const dz = nextZ - prevZ;
    let bank = 0;
    if (dx * dx + dz * dz > 1e-6) {
      const targetYaw = Math.atan2(dx, dz);
      let diff = ((targetYaw - bird.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diff < -Math.PI) diff += Math.PI * 2;
      bank = THREE.MathUtils.clamp(-diff * 4.5, -0.45, 0.45);
      bird.yaw = targetYaw;
    }

    // Alternate soaring glide with rhythmic wing flapping bursts
    const cycle = (elapsedSec * 0.42 + bird.flapPhase) % 3.2;
    const isFlapping = cycle < 1.35;
    const flapAngle = isFlapping
      ? Math.sin(elapsedSec * 14.5 + bird.flapPhase) * 0.58
      : 0.08 + Math.sin(elapsedSec * 2.2) * 0.04;

    bird.rig.leftWingPivot.rotation.z = flapAngle;
    bird.rig.rightWingPivot.rotation.z = -flapAngle;
    bird.rig.visualPivot.rotation.y = bird.yaw;
    bird.rig.visualPivot.rotation.z = THREE.MathUtils.lerp(
      bird.rig.visualPivot.rotation.z,
      bank,
      1 - Math.exp(-6 * dt)
    );
    bird.rig.root.position.copy(bird.pos);
  }

  _updateDuck(duck, dt, elapsedSec, playerPos) {
    duck.stateTimer -= dt;
    if (duck.stateTimer <= 0) {
      duck.state =
        duck.mode === 'swimming'
          ? (Math.random() < 0.72 ? 'paddling' : 'resting')
          : (Math.random() < 0.7 ? 'waddling' : 'resting');
      duck.stateTimer = 2.8 + Math.random() * 3.5;
      if (duck.state !== 'resting') {
        this._pickNewWanderTarget(duck);
      }
    }

    const rig = duck.rig;
    const relax = 1 - Math.exp(-8 * dt);

    if (duck.state === 'paddling' || duck.state === 'waddling') {
      this._stepGroundMovement(duck, dt, duck.walkSpeed, playerPos);
      duck.animPhase += dt * (duck.mode === 'swimming' ? 5.2 : 8.5);
      if (duck.mode === 'swimming') {
        // Gentle water bobbing and tucked paddling feet
        rig.bodyPivot.position.y = 0.06 + Math.sin(elapsedSec * 2.6 + duck.animPhase) * 0.02;
        rig.bodyPivot.rotation.z = Math.sin(duck.animPhase) * 0.05;
        rig.leftLegPivot.rotation.x = 0.65 + Math.sin(duck.animPhase) * 0.35;
        rig.rightLegPivot.rotation.x = 0.65 - Math.sin(duck.animPhase) * 0.35;
      } else {
        // Cute side-to-side shore waddle
        rig.bodyPivot.position.y = THREE.MathUtils.lerp(rig.bodyPivot.position.y, 0.145, relax);
        rig.bodyPivot.rotation.z = Math.sin(duck.animPhase) * 0.11;
        rig.leftLegPivot.rotation.x = Math.sin(duck.animPhase) * 0.45;
        rig.rightLegPivot.rotation.x = -Math.sin(duck.animPhase) * 0.45;
      }
      rig.headPivot.rotation.x = Math.sin(duck.animPhase * 0.5) * 0.09;
    } else {
      // Dabbling / resting
      rig.bodyPivot.rotation.z = THREE.MathUtils.lerp(rig.bodyPivot.rotation.z, 0, relax);
      rig.leftLegPivot.rotation.x = THREE.MathUtils.lerp(rig.leftLegPivot.rotation.x, duck.mode === 'swimming' ? 0.6 : 0, relax);
      rig.rightLegPivot.rotation.x = THREE.MathUtils.lerp(rig.rightLegPivot.rotation.x, duck.mode === 'swimming' ? 0.6 : 0, relax);
      rig.headPivot.rotation.x = Math.max(0, Math.sin(elapsedSec * 1.4 + duck.animPhase)) * 0.35;
      if (duck.mode === 'swimming') {
        rig.bodyPivot.position.y = 0.06 + Math.sin(elapsedSec * 2.4 + duck.animPhase) * 0.02;
      }
    }

    rig.root.position.copy(duck.pos);
    rig.visualPivot.rotation.y = duck.yaw;
  }

  /**
   * Scales LOD distance culling & shadow casting to match GraphicsManager settings.
   */
  applyGraphicsSettings(settings = {}) {
    const lod = settings.lodLevel || (this.isMobile ? 'medium' : 'high');
    this.lodLevel = lod;

    if (lod === 'low') {
      this.cullDistSq = 55 * 55;
    } else if (lod === 'medium') {
      this.cullDistSq = 75 * 75;
    } else {
      this.cullDistSq = this.isMobile ? 75 * 75 : 90 * 90;
    }

    const allowShadows =
      settings.shadowQuality !== 'off' && lod !== 'low' && !this.isMobile;
    this.shadowsEnabled = allowShadows;

    for (let i = 0; i < this.animals.length; i++) {
      const a = this.animals[i];
      if (a.kind === 'bird') continue;
      a.rig.root.traverse((obj) => {
        if (obj.isMesh) {
          obj.castShadow = allowShadows;
        }
      });
    }
  }

  update(dt, elapsedSec = 0, playerPos = null) {
    if (!this.animals.length) return;
    const clampedDt = Math.min(dt || 0.016, 0.05);
    const birdCullSq = this.lodLevel === 'high' && !this.isMobile ? this.cullDistSq * 1.35 : this.cullDistSq;
    let visCount = 0;

    for (let i = 0; i < this.animals.length; i++) {
      const a = this.animals[i];
      if (playerPos) {
        const dx = a.pos.x - playerPos.x;
        const dz = a.pos.z - playerPos.z;
        const distSq = dx * dx + dz * dz;
        const limitSq = a.kind === 'bird' ? birdCullSq : this.cullDistSq;
        const shouldShow = distSq <= limitSq;
        if (a.visible !== shouldShow) {
          a.visible = shouldShow;
          a.rig.root.visible = shouldShow;
        }
        if (!shouldShow) {
          // Birds continue lightweight orbit phase silently so they stay distributed
          if (a.kind === 'bird') {
            a.phase += clampedDt * a.angularSpeed;
          }
          continue;
        }
      }

      visCount += 1;
      if (a.kind === 'dog') {
        this._updateDog(a, clampedDt, elapsedSec, playerPos);
      } else if (a.kind === 'cat') {
        this._updateCat(a, clampedDt, elapsedSec, playerPos);
      } else if (a.kind === 'bird') {
        this._updateBird(a, clampedDt, elapsedSec);
      } else if (a.kind === 'duck') {
        this._updateDuck(a, clampedDt, elapsedSec, playerPos);
      }
    }

    this.visibleCount = visCount;
  }

  getStats() {
    return {
      total: this.animals.length,
      visible: this.visibleCount,
      culled: Math.max(0, this.animals.length - this.visibleCount),
      dogs: this.dogs.length,
      cats: this.cats.length,
      birds: this.birds.length,
      ducks: this.ducks.length,
      cullDistance: Math.round(Math.sqrt(this.cullDistSq))
    };
  }

  _clearEntities() {
    for (let i = 0; i < this.animals.length; i++) {
      const root = this.animals[i].rig?.root;
      if (root?.parent) {
        root.parent.remove(root);
      }
    }
    this.animals.length = 0;
    this.dogs.length = 0;
    this.cats.length = 0;
    this.birds.length = 0;
    this.ducks.length = 0;
    this.visibleCount = 0;
  }

  dispose() {
    this._clearEntities();
    for (const d of this._disposables) {
      d?.dispose?.();
    }
    this._disposables.length = 0;
    this._matCache.clear();
    this._sharedGeos = null;
  }
}
