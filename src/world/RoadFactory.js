import * as THREE from 'three';

/**
 * Generates connected suburban residential roads, intersections, raised grassy
 * block pads with concrete curbs, perimeter sidewalks, driveways with curb ramps,
 * road markings, and storm drain grates.
 */
export class RoadFactory {
  constructor(scene, collisionSystem) {
    this.scene = scene;
    this.collisionSystem = collisionSystem;
    this._disposables = [];
    this.materials = this._createMaterials();
    this.group = new THREE.Group();
    this.scene.add(this.group);
  }

  _createMaterials() {
    // 1. Weathered residential asphalt texture + subtle hairline cracks & wear
    const asphaltCanvas = document.createElement('canvas');
    asphaltCanvas.width = 512;
    asphaltCanvas.height = 512;
    const actx = asphaltCanvas.getContext('2d');
    actx.fillStyle = '#5a5d62';
    actx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 18000; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const v = 72 + Math.floor(Math.random() * 38);
      actx.fillStyle = `rgb(${v}, ${v + 1}, ${v + 3})`;
      actx.fillRect(x, y, 2, 2);
    }
    // Subtle sun-bleached patches
    for (let p = 0; p < 12; p++) {
      const gx = Math.random() * 512;
      const gy = Math.random() * 512;
      const rad = 32 + Math.random() * 54;
      const grad = actx.createRadialGradient(gx, gy, 2, gx, gy, rad);
      grad.addColorStop(0, 'rgba(135, 138, 142, 0.14)');
      grad.addColorStop(1, 'rgba(90, 93, 98, 0)');
      actx.fillStyle = grad;
      actx.beginPath();
      actx.arc(gx, gy, rad, 0, Math.PI * 2);
      actx.fill();
    }
    // Fine realistic hairline asphalt cracks (subtle, not heavily damaged)
    actx.strokeStyle = 'rgba(38, 40, 44, 0.35)';
    actx.lineWidth = 1;
    for (let c = 0; c < 6; c++) {
      let cx = Math.random() * 512;
      let cy = Math.random() * 512;
      actx.beginPath();
      actx.moveTo(cx, cy);
      for (let s = 0; s < 5; s++) {
        cx += (Math.random() - 0.5) * 32;
        cy += (Math.random() - 0.5) * 32;
        actx.lineTo(cx, cy);
      }
      actx.stroke();
    }

    const asphaltTex = new THREE.CanvasTexture(asphaltCanvas);
    asphaltTex.wrapS = THREE.RepeatWrapping;
    asphaltTex.wrapT = THREE.RepeatWrapping;
    asphaltTex.repeat.set(28, 28);
    asphaltTex.colorSpace = THREE.SRGBColorSpace;
    asphaltTex.anisotropy = 4;

    // 2. Natural suburban lawn grass texture with organic clover & soil variation
    const lawnCanvas = document.createElement('canvas');
    lawnCanvas.width = 512;
    lawnCanvas.height = 512;
    const lctx = lawnCanvas.getContext('2d');
    lctx.fillStyle = '#537e37';
    lctx.fillRect(0, 0, 512, 512);

    // Subtle lawn mowing bands
    for (let s = 0; s < 16; s++) {
      lctx.fillStyle = s % 2 === 0 ? 'rgba(108, 152, 65, 0.15)' : 'rgba(56, 92, 34, 0.14)';
      lctx.fillRect(s * 32, 0, 32, 512);
    }
    // Natural patchy hue variation
    for (let p = 0; p < 14; p++) {
      const lx = Math.random() * 512;
      const ly = Math.random() * 512;
      const rad = 28 + Math.random() * 48;
      const grad = lctx.createRadialGradient(lx, ly, 2, lx, ly, rad);
      grad.addColorStop(0, p % 2 === 0 ? 'rgba(120, 155, 68, 0.18)' : 'rgba(65, 92, 38, 0.18)');
      grad.addColorStop(1, 'rgba(83, 126, 55, 0)');
      lctx.fillStyle = grad;
      lctx.beginPath();
      lctx.arc(lx, ly, rad, 0, Math.PI * 2);
      lctx.fill();
    }
    // Fine grass blade speckle
    for (let i = 0; i < 16000; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const g = 90 + Math.floor(Math.random() * 58);
      lctx.fillStyle = `rgb(${Math.floor(g * 0.63)}, ${g}, ${Math.floor(g * 0.42)})`;
      lctx.fillRect(x, y, 2, 2);
    }

    const lawnTex = new THREE.CanvasTexture(lawnCanvas);
    lawnTex.wrapS = THREE.RepeatWrapping;
    lawnTex.wrapT = THREE.RepeatWrapping;
    lawnTex.repeat.set(18, 18);
    lawnTex.colorSpace = THREE.SRGBColorSpace;
    lawnTex.anisotropy = 4;

    // 3. Brushed concrete sidewalk & driveway texture
    const concreteCanvas = document.createElement('canvas');
    concreteCanvas.width = 256;
    concreteCanvas.height = 256;
    const cctx = concreteCanvas.getContext('2d');
    cctx.fillStyle = '#b6b8b4';
    cctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 3500; i++) {
      const shade = 165 + Math.floor(Math.random() * 32);
      cctx.fillStyle = `rgb(${shade}, ${shade}, ${shade - 3})`;
      cctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }
    cctx.strokeStyle = 'rgba(85, 88, 84, 0.35)';
    cctx.lineWidth = 2;
    for (let g = 0; g <= 256; g += 64) {
      cctx.beginPath();
      cctx.moveTo(0, g);
      cctx.lineTo(256, g);
      cctx.stroke();
      cctx.beginPath();
      cctx.moveTo(g, 0);
      cctx.lineTo(g, 256);
      cctx.stroke();
    }

    const concreteTex = new THREE.CanvasTexture(concreteCanvas);
    concreteTex.wrapS = THREE.RepeatWrapping;
    concreteTex.wrapT = THREE.RepeatWrapping;
    concreteTex.repeat.set(6, 6);
    concreteTex.colorSpace = THREE.SRGBColorSpace;
    concreteTex.anisotropy = 4;

    const mats = {
      asphalt: new THREE.MeshStandardMaterial({
        map: asphaltTex,
        bumpMap: asphaltTex,
        bumpScale: 0.012,
        roughness: 0.88,
        metalness: 0.04
      }),
      lawn: new THREE.MeshStandardMaterial({
        map: lawnTex,
        bumpMap: lawnTex,
        bumpScale: 0.014,
        roughness: 0.94,
        metalness: 0.0
      }),
      sidewalk: new THREE.MeshStandardMaterial({
        map: concreteTex,
        bumpMap: concreteTex,
        bumpScale: 0.01,
        roughness: 0.85,
        metalness: 0.03
      }),
      curb: new THREE.MeshStandardMaterial({
        color: 0xa2a5a0,
        roughness: 0.85
      }),
      whitePaint: new THREE.MeshStandardMaterial({
        color: 0xe6e8eb,
        roughness: 0.7
      }),
      tireTrack: new THREE.MeshStandardMaterial({
        color: 0x3b3e44,
        transparent: true,
        opacity: 0.28,
        roughness: 0.88,
        depthWrite: false
      }),
      grate: new THREE.MeshStandardMaterial({
        color: 0x262b33,
        roughness: 0.5,
        metalness: 0.7
      })
    };

    this._disposables.push(
      asphaltTex,
      lawnTex,
      concreteTex,
      ...Object.values(mats)
    );
    return mats;
  }

  /**
   * Builds the connected residential road network and raised neighborhood blocks.
   * Streets:
   * - Maple Ave (Z = 0, width 9.0m)
   * - Cedar St  (Z = -52, width 9.0m)
   * - Willow Ln (Z = +52, width 9.0m)
   * - Elm St    (X = -38, width 8.6m)
   * - Birch Dr  (X = +38, width 8.6m)
   */
  buildSuburbanStreets() {
    // Base asphalt plane covering Oakwood streets up to the west riverbank (x = -130..68)
    const roadGeo = new THREE.PlaneGeometry(198, 260);
    this._disposables.push(roadGeo);
    const roadMesh = new THREE.Mesh(roadGeo, this.materials.asphalt);
    roadMesh.rotation.x = -Math.PI / 2;
    roadMesh.position.set(-31, 0, 0);
    roadMesh.receiveShadow = true;
    this.group.add(roadMesh);

    const blockHeight = 0.12;
    const xBands = [
      { min: -84, max: -42.3 },
      { min: -33.7, max: 33.7 },
      { min: 42.3, max: 68 }
    ];
    const zBands = [
      { min: -84, max: -56.5 },
      { min: -47.5, max: -4.5 },
      { min: 4.5, max: 47.5 },
      { min: 56.5, max: 84 }
    ];

    for (const xb of xBands) {
      for (const zb of zBands) {
        this._createResidentialBlock(xb.min, xb.max, zb.min, zb.max, blockHeight);
      }
    }

    this._buildRoadMarkings();
    this._buildDrainGrates();
  }

  _createResidentialBlock(minX, maxX, minZ, maxZ, height) {
    const width = maxX - minX;
    const depth = maxZ - minZ;
    const cx = (minX + maxX) * 0.5;
    const cz = (minZ + maxZ) * 0.5;

    // 1. Raised lawn pad
    const padGeo = new THREE.BoxGeometry(width, height, depth);
    this._disposables.push(padGeo);
    const pad = new THREE.Mesh(padGeo, this.materials.lawn);
    pad.position.set(cx, height * 0.5, cz);
    pad.receiveShadow = true;
    this.group.add(pad);

    // 2. Concrete curb edging around the block
    const curbW = 0.22;
    const curbMat = this.materials.curb;
    const addCurb = (x, z, w, d) => {
      const g = new THREE.BoxGeometry(w, height + 0.006, d);
      this._disposables.push(g);
      const m = new THREE.Mesh(g, curbMat);
      m.position.set(x, (height + 0.006) * 0.5, z);
      m.receiveShadow = true;
      this.group.add(m);
    };
    addCurb(cx, minZ + curbW * 0.5, width, curbW);
    addCurb(cx, maxZ - curbW * 0.5, width, curbW);
    addCurb(minX + curbW * 0.5, cz, curbW, depth);
    addCurb(maxX - curbW * 0.5, cz, curbW, depth);

    // 3. Concrete perimeter sidewalk ring (inset 1.8m behind the grass verge)
    const verge = 1.85;
    const swWidth = 1.55;
    const innerW = width - verge * 2;
    const innerD = depth - verge * 2;
    if (innerW > swWidth * 2 && innerD > swWidth * 2) {
      const addWalk = (x, z, w, d) => {
        const g = new THREE.BoxGeometry(w, 0.016, d);
        this._disposables.push(g);
        const m = new THREE.Mesh(g, this.materials.sidewalk);
        m.position.set(x, height + 0.008, z);
        m.receiveShadow = true;
        this.group.add(m);
      };
      addWalk(cx, minZ + verge + swWidth * 0.5, innerW, swWidth);
      addWalk(cx, maxZ - verge - swWidth * 0.5, innerW, swWidth);
      addWalk(minX + verge + swWidth * 0.5, cz, swWidth, innerD - swWidth * 2);
      addWalk(maxX - verge - swWidth * 0.5, cz, swWidth, innerD - swWidth * 2);
    }

    // Register block pad as steppable ground collider & minimap lawn area
    this.collisionSystem.addBoxCollider(minX, 0, minZ, maxX, height, maxZ, {
      tag: 'sidewalk',
      steppable: true
    });
    this.collisionSystem.addMinimapRect(cx, cz, width, depth, 'sidewalk');
  }

  /**
   * Adds a residential concrete driveway + curb apron ramp connecting street to garage.
   */
  addDriveway(x, z, width, length, facingDir = 'south') {
    const blockH = 0.12;
    const mat = this.materials.sidewalk;

    const isVertical = facingDir === 'south' || facingDir === 'north';
    const dw = isVertical ? width : length;
    const dd = isVertical ? length : width;

    const driveGeo = new THREE.BoxGeometry(dw, 0.02, dd);
    this._disposables.push(driveGeo);
    const drive = new THREE.Mesh(driveGeo, mat);
    drive.position.set(x, blockH + 0.01, z);
    drive.receiveShadow = true;
    this.group.add(drive);

    // Sloped curb apron connecting street (y = 0) to driveway edge (y = blockH)
    const apronDepth = 0.9;
    const apronGeo = new THREE.BoxGeometry(
      isVertical ? width + 0.5 : apronDepth,
      blockH * 0.6,
      isVertical ? apronDepth : width + 0.5
    );
    this._disposables.push(apronGeo);
    const apron = new THREE.Mesh(apronGeo, this.materials.curb);

    let ax = x;
    let az = z;
    if (facingDir === 'south') az = z + dd * 0.5 + apronDepth * 0.45;
    else if (facingDir === 'north') az = z - dd * 0.5 - apronDepth * 0.45;
    else if (facingDir === 'east') ax = x + dw * 0.5 + apronDepth * 0.45;
    else ax = x - dw * 0.5 - apronDepth * 0.45;

    apron.position.set(ax, blockH * 0.3, az);
    apron.rotation.x = facingDir === 'south' ? 0.14 : facingDir === 'north' ? -0.14 : 0;
    apron.rotation.z = facingDir === 'east' ? -0.14 : facingDir === 'west' ? 0.14 : 0;
    apron.receiveShadow = true;
    this.group.add(apron);
  }

  /**
   * Adds a brushed concrete front walkway apron connecting a house porch to the perimeter sidewalk.
   */
  addPorchWalkway(x, z, width, length, facingDir = 'south') {
    if (length <= 0.1) return;
    const blockH = 0.12;
    const isVertical = facingDir === 'south' || facingDir === 'north';
    const ww = isVertical ? width : length;
    const wd = isVertical ? length : width;
    const walkGeo = new THREE.BoxGeometry(ww, 0.018, wd);
    this._disposables.push(walkGeo);
    const walk = new THREE.Mesh(walkGeo, this.materials.sidewalk);
    walk.position.set(x, blockH + 0.009, z);
    walk.receiveShadow = true;
    this.group.add(walk);
  }

  _buildRoadMarkings() {
    const y = 0.012;

    // Subtle longitudinal tire wear tracks along quiet residential streets (matching reference)
    for (const roadZ of [-52, 0, 52]) {
      for (const offset of [-2.2, -0.9, 0.9, 2.2]) {
        this._addStripe(-5, roadZ + offset, 142, 0.42, y, this.materials.tireTrack);
      }
    }
    for (const roadX of [-38, 38]) {
      for (const offset of [-2.0, -0.8, 0.8, 2.0]) {
        this._addStripe(roadX + offset, 0, 0.42, 152, y, this.materials.tireTrack);
      }
    }

    // Subtle faded stop bars at cross-street intersections & traffic signal stop lines
    const stopMat = this.materials.whitePaint;
    for (const ix of [-38, 38]) {
      for (const iz of [-52, 0, 52]) {
        // Westbound / Eastbound stop lines before intersection zebra crossings (x = ix +- 8.6)
        this._addStripe(ix - 8.4, iz + 2.2, 0.28, 3.6, y + 0.002, stopMat);
        this._addStripe(ix + 8.4, iz - 2.2, 0.28, 3.6, y + 0.002, stopMat);
        // Northbound / Southbound stop lines before intersection zebra crossings (z = iz +- 8.8)
        this._addStripe(ix - 2.2, iz - 8.6, 3.6, 0.28, y + 0.002, stopMat);
        this._addStripe(ix + 2.2, iz + 8.6, 3.6, 0.28, y + 0.002, stopMat);
      }
    }
    // Mid-Maple crosswalk stop lines (before x = 16.5 crossing)
    this._addStripe(14.0, 2.2, 0.26, 3.6, y + 0.002, stopMat);
    this._addStripe(19.0, -2.2, 0.26, 3.6, y + 0.002, stopMat);

    // Pedestrian zebra crossing markings at intersections and mid-Maple crossing
    const zebraMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.72,
      transparent: true,
      opacity: 0.94
    });
    const waitPadMat = new THREE.MeshStandardMaterial({
      color: 0xd9a74a,
      roughness: 0.85
    });
    this._disposables.push(zebraMat, waitPadMat);

    // Crossings across Maple Ave, Cedar St, Willow Ln (at Elm St & Birch Dr)
    for (const roadZ of [0, -52, 52]) {
      for (const crossX of [-31.1, 31.1]) {
        this._addCrosswalk(crossX, roadZ, false, 2.1, 8.2, y + 0.003, zebraMat);
        // Tactile sidewalk pedestrian waiting aprons on both curbs
        this._addStripe(crossX, roadZ - 5.1, 2.1, 1.1, 0.132, waitPadMat);
        this._addStripe(crossX, roadZ + 5.1, 2.1, 1.1, 0.132, waitPadMat);
      }
    }
    this._addCrosswalk(16.5, 0, false, 2.2, 8.2, y + 0.003, zebraMat);
    this._addStripe(16.5, -5.1, 2.2, 1.1, 0.132, waitPadMat);
    this._addStripe(16.5, 5.1, 2.2, 1.1, 0.132, waitPadMat);

    // Crossings across Elm St & Birch Dr
    for (const roadX of [-38, 38]) {
      for (const crossZ of [-7.1, 7.1, -44.9, 44.9]) {
        this._addCrosswalk(roadX, crossZ, true, 2.1, 7.8, y + 0.003, zebraMat);
        this._addStripe(roadX - 5.0, crossZ, 1.1, 2.1, 0.132, waitPadMat);
        this._addStripe(roadX + 5.0, crossZ, 1.1, 2.1, 0.132, waitPadMat);
      }
    }
  }

  /**
   * Builds a recessed roadside parking bay clear of both moving road lanes and sidewalks.
   */
  addRoadsideParkingBay(x, z, side = 'north') {
    const bayW = 5.8;
    const bayD = 2.0;
    const padGeo = new THREE.BoxGeometry(bayW, 0.04, bayD);
    this._disposables.push(padGeo);
    const pad = new THREE.Mesh(padGeo, this.materials.asphalt);
    pad.position.set(x, 0.02, z);
    pad.receiveShadow = true;
    this.group.add(pad);

    // Painted white bay outline lines (open on street side)
    const borderZ = side === 'north' ? z - bayD * 0.48 : z + bayD * 0.48;
    this._addStripe(x, borderZ, bayW, 0.1, 0.044, this.materials.whitePaint);
    this._addStripe(x - bayW * 0.48, z, 0.1, bayD, 0.044, this.materials.whitePaint);
    this._addStripe(x + bayW * 0.48, z, 0.1, bayD, 0.044, this.materials.whitePaint);
  }

  _addCrosswalk(cx, cz, alongX, width, length, y, mat) {
    const barCount = 5;
    const barSpacing = length / (barCount + 0.4);
    for (let i = 0; i < barCount; i++) {
      const offset = -length * 0.5 + (i + 0.7) * barSpacing;
      if (alongX) {
        this._addStripe(cx + offset, cz, 0.46, width, y, mat);
      } else {
        this._addStripe(cx, cz + offset, width, 0.46, y, mat);
      }
    }
  }

  _buildDrainGrates() {
    const grateGeo = new THREE.BoxGeometry(0.65, 0.02, 1.0);
    this._disposables.push(grateGeo);

    for (const ix of [-38, 38]) {
      for (const iz of [0, -52, 52]) {
        for (const [ox, oz] of [
          [-5.2, -5.2],
          [5.2, -5.2],
          [-5.2, 5.2],
          [5.2, 5.2]
        ]) {
          const grate = new THREE.Mesh(grateGeo, this.materials.grate);
          grate.position.set(ix + ox, 0.012, iz + oz);
          grate.receiveShadow = true;
          this.group.add(grate);
        }
      }
    }
  }

  _addStripe(x, z, width, depth, y, material) {
    const geo = new THREE.PlaneGeometry(width, depth);
    this._disposables.push(geo);
    const mesh = new THREE.Mesh(geo, material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  dispose() {
    for (const item of this._disposables) {
      item?.dispose?.();
    }
    this._disposables.length = 0;
  }
}
