import * as THREE from 'three';

/**
 * Generates varied detached suburban family houses (1-storey & 2-storey)
 * with pitched gable/hipped shingle roofs, chimneys, framed windows with shutters,
 * stepped front porches with columns, attached garages, and optional walk-in interiors.
 */
export class BuildingFactory {
  constructor(scene, collisionSystem) {
    this.scene = scene;
    this.collisionSystem = collisionSystem;
    this._disposables = [];
    this._textureCache = new Map();
    this.lods = [];

    this.sharedMaterials = {
      trim: new THREE.MeshStandardMaterial({ color: 0xf2efe9, roughness: 0.65 }),
      gutter: new THREE.MeshStandardMaterial({ color: 0xe6e4de, roughness: 0.45, metalness: 0.35 }),
      brass: new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.24, metalness: 0.88 }),
      glass: new THREE.MeshStandardMaterial({
        color: 0x1e3a52,
        roughness: 0.06,
        metalness: 0.92,
        envMapIntensity: 1.65
      }),
      brick: new THREE.MeshStandardMaterial({
        map: this._getBrickTexture(),
        roughness: 0.88
      }),
      porchConcrete: new THREE.MeshStandardMaterial({ color: 0xb5b7b2, roughness: 0.85 }),
      garageDoor: new THREE.MeshStandardMaterial({
        map: this._getGarageDoorTexture(),
        roughness: 0.5,
        metalness: 0.16
      }),
      porchGlow: new THREE.MeshStandardMaterial({
        color: 0xfff3d1,
        emissive: 0xfde68a,
        emissiveIntensity: 1.1
      })
    };
    this._disposables.push(...Object.values(this.sharedMaterials));
  }

  _getSidingTexture(hexColor) {
    const key = `siding-${hexColor}`;
    if (this._textureCache.has(key)) return this._textureCache.get(key);

    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = hexColor;
    ctx.fillRect(0, 0, 256, 256);

    // Horizontal clapboard siding with subtle plank shade & woodgrain variation
    for (let y = 0; y < 256; y += 16) {
      const tint = ((y / 16) % 3 === 0 ? -7 : (y / 16) % 2 === 0 ? 5 : 0);
      ctx.fillStyle = tint > 0 ? 'rgba(255,255,255,0.04)' : tint < 0 ? 'rgba(0,0,0,0.04)' : 'rgba(0,0,0,0)';
      ctx.fillRect(0, y, 256, 14);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
      ctx.fillRect(0, y + 14, 256, 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
      ctx.fillRect(0, y, 256, 2);
    }
    for (let i = 0; i < 600; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.035)' : 'rgba(255,255,255,0.03)';
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 18 + Math.random() * 26, 1);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    tex.colorSpace = THREE.SRGBColorSpace;
    this._textureCache.set(key, tex);
    this._disposables.push(tex);
    return tex;
  }

  _getShingleTexture(hexColor) {
    const key = `shingle-${hexColor}`;
    if (this._textureCache.has(key)) return this._textureCache.get(key);

    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = hexColor;
    ctx.fillRect(0, 0, 256, 256);

    for (let r = 0; r < 16; r++) {
      const y = r * 16;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
      ctx.fillRect(0, y + 14, 256, 2);
      const offset = (r % 2) * 16;
      for (let c = -1; c < 9; c++) {
        ctx.fillStyle = (c + r) % 3 === 0 ? 'rgba(0,0,0,0.11)' : 'rgba(255,255,255,0.05)';
        ctx.fillRect(c * 32 + offset, y, 30, 14);
      }
    }
    for (let i = 0; i < 1400; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.05)';
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    tex.colorSpace = THREE.SRGBColorSpace;
    this._textureCache.set(key, tex);
    this._disposables.push(tex);
    return tex;
  }

  _getBrickTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#a89f96';
    ctx.fillRect(0, 0, 256, 256);

    const tones = ['#8b4536', '#7d3d2f', '#964f3e', '#6f3629'];
    const rowH = 16;
    const colW = 32;
    for (let r = 0; r < 16; r++) {
      const off = (r % 2) * 16;
      for (let c = -1; c < 9; c++) {
        ctx.fillStyle = tones[(r * 7 + c * 3 + 100) % tones.length];
        ctx.fillRect(c * colW + off + 2, r * rowH + 2, colW - 3, rowH - 3);
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    tex.colorSpace = THREE.SRGBColorSpace;
    this._disposables.push(tex);
    return tex;
  }

  _getGarageDoorTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#eceae4';
    ctx.fillRect(0, 0, 256, 256);
    for (let r = 0; r < 4; r++) {
      const y = r * 64;
      ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      ctx.lineWidth = 3;
      ctx.strokeRect(4, y + 4, 248, 56);
      for (let c = 0; c < 4; c++) {
        ctx.strokeStyle = 'rgba(0,0,0,0.12)';
        ctx.lineWidth = 2;
        ctx.strokeRect(14 + c * 58, y + 12, 48, 40);
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this._disposables.push(tex);
    return tex;
  }

  _createGableRoofGeometry(width, height, depth, ridgeAlongX = false) {
    const hw = width * 0.5;
    const hd = depth * 0.5;
    // When ridgeAlongX is true, roof slopes face +/-Z (street-facing Cape Cod slope for dormers)
    const vertices = ridgeAlongX
      ? new Float32Array([
          // Left gable triangle (-X)
          -hw, 0, hd,  -hw, 0, -hd,  -hw, height, 0,
          // Right gable triangle (+X)
          hw, 0, -hd,  hw, 0, hd,  hw, height, 0,
          // Front slope (+Z)
          -hw, 0, hd,  hw, 0, hd,  hw, height, 0,
          -hw, 0, hd,  hw, height, 0,  -hw, height, 0,
          // Back slope (-Z)
          hw, 0, -hd,  -hw, 0, -hd,  -hw, height, 0,
          hw, 0, -hd,  -hw, height, 0,  hw, height, 0,
          // Bottom soffit
          -hw, 0, -hd,  hw, 0, -hd,  hw, 0, hd,
          -hw, 0, -hd,  hw, 0, hd,  -hw, 0, hd
        ])
      : new Float32Array([
          // Front triangle (+Z)
          -hw, 0, hd,  hw, 0, hd,  0, height, hd,
          // Back triangle (-Z)
          hw, 0, -hd,  -hw, 0, -hd,  0, height, -hd,
          // Left slope
          -hw, 0, -hd,  -hw, 0, hd,  0, height, hd,
          -hw, 0, -hd,  0, height, hd,  0, height, -hd,
          // Right slope
          hw, 0, hd,  hw, 0, -hd,  0, height, -hd,
          hw, 0, hd,  0, height, -hd,  0, height, hd,
          // Bottom soffit
          -hw, 0, -hd,  hw, 0, -hd,  hw, 0, hd,
          -hw, 0, -hd,  hw, 0, hd,  -hw, 0, hd
        ]);
    const uvs = new Float32Array([
      0, 0, 1, 0, 0.5, 1,
      0, 0, 1, 0, 0.5, 1,
      0, 0, 1, 0, 1, 1,
      0, 0, 1, 1, 0, 1,
      0, 0, 1, 0, 1, 1,
      0, 0, 1, 1, 0, 1,
      0, 0, 1, 0, 1, 1,
      0, 0, 1, 1, 0, 1
    ]);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.computeVertexNormals();
    this._disposables.push(geo);
    return geo;
  }

  /**
   * Builds a detached suburban house centered at (x, z) facing `facing` ('south'|'north'|'east'|'west').
   * Returns garage driveway anchor info in world space so driveways/bins align cleanly.
   */
  createHouse(config) {
    const {
      x,
      z,
      facing = 'south',
      stories = 2,
      mainW = 9.2,
      mainD = 8.4,
      sidingHex = '#e6dfd3',
      roofHex = '#4b4e54',
      roofStyle = 'gable',
      doorColor = 0x1e40af,
      shutterColor = 0x2c3e50,
      hasBrickBase = false,
      hasDormer = false,
      widePorch = false,
      garageSide = 'right', // 'left' | 'right'
      garageW = 5.4,
      garageD = 6.6,
      enterable = false,
      addressLabel = '104 MAPLE AVE'
    } = config;

    const baseY = 0.12;
    const rotY =
      facing === 'south'
        ? 0
        : facing === 'north'
          ? Math.PI
          : facing === 'east'
            ? Math.PI / 2
            : -Math.PI / 2;

    const houseGroup = new THREE.Group();
    houseGroup.position.set(x, baseY, z);
    houseGroup.rotation.y = rotY;

    const sidingTex = this._getSidingTexture(sidingHex);
    const roofTex = this._getShingleTexture(roofHex);
    const sidingMat = new THREE.MeshStandardMaterial({
      map: sidingTex,
      bumpMap: sidingTex,
      bumpScale: 0.015,
      roughness: 0.78
    });
    const roofMat = new THREE.MeshStandardMaterial({
      map: roofTex,
      bumpMap: roofTex,
      bumpScale: 0.028,
      roughness: 0.88
    });
    const doorMat = new THREE.MeshStandardMaterial({ color: doorColor, roughness: 0.55 });
    const shutterMat = new THREE.MeshStandardMaterial({ color: shutterColor, roughness: 0.7 });
    this._disposables.push(sidingMat, roofMat, doorMat, shutterMat);

    const floorH = 3.15;
    const bodyH = stories === 2 ? floorH * 2 : stories === 1.5 ? floorH + 0.35 : floorH + 0.25;
    const mainCenterX = garageSide === 'right' ? -garageW * 0.38 : garageW * 0.38;
    const garageX =
      garageSide === 'right'
        ? mainCenterX + mainW * 0.5 + garageW * 0.5 - 0.15
        : mainCenterX - mainW * 0.5 - garageW * 0.5 + 0.15;
    const garageZ = (mainD - garageD) * 0.5 - 0.2;

    // 1. Main house structure (hollow walk-in ground floor if enterable, solid otherwise)
    if (enterable) {
      this._buildEnterableGroundShell(
        houseGroup,
        mainCenterX,
        0,
        mainW,
        mainD,
        floorH,
        bodyH,
        sidingMat,
        doorMat,
        addressLabel,
        x,
        z,
        baseY,
        rotY
      );
    } else {
      const bodyGeo = new THREE.BoxGeometry(mainW, bodyH, mainD);
      this._disposables.push(bodyGeo);
      const bodyMesh = new THREE.Mesh(bodyGeo, sidingMat);
      bodyMesh.position.set(mainCenterX, bodyH * 0.5, 0);
      bodyMesh.castShadow = true;
      bodyMesh.receiveShadow = true;
      houseGroup.add(bodyMesh);

      this._addRotatedCollider(x, baseY, z, rotY, mainCenterX, 0, 0, mainW, bodyH + 1.5, mainD, {
        tag: 'building',
        steppable: false
      });
    }

    // Optional brick wainscoting on lower facade
    if (hasBrickBase) {
      const wainGeo = new THREE.BoxGeometry(mainW + 0.08, 1.15, mainD + 0.08);
      this._disposables.push(wainGeo);
      const wain = new THREE.Mesh(wainGeo, this.sharedMaterials.brick);
      wain.position.set(mainCenterX, 0.58, 0);
      wain.receiveShadow = true;
      houseGroup.add(wain);
    }

    // 2. Main Roof (Gable or Hipped) + Optional Shed Dormer + Brick Chimney
    const roofH = stories === 2 ? 2.45 : stories === 1.5 ? 2.85 : 2.15;
    if (roofStyle === 'hip') {
      const hipGeo = new THREE.ConeGeometry(Math.max(mainW, mainD) * 0.78, roofH, 4);
      this._disposables.push(hipGeo);
      const hip = new THREE.Mesh(hipGeo, roofMat);
      hip.rotation.y = Math.PI / 4;
      hip.position.set(mainCenterX, bodyH + roofH * 0.5 - 0.05, 0);
      hip.scale.set(mainW / Math.max(mainW, mainD), 1, mainD / Math.max(mainW, mainD));
      hip.castShadow = true;
      hip.receiveShadow = true;
      houseGroup.add(hip);
    } else {
      const gableGeo = this._createGableRoofGeometry(mainW + 0.85, roofH, mainD + 0.85, hasDormer);
      const gable = new THREE.Mesh(gableGeo, roofMat);
      gable.position.set(mainCenterX, bodyH - 0.02, 0);
      gable.castShadow = true;
      gable.receiveShadow = true;
      houseGroup.add(gable);
    }

    // Cape Cod Shed Dormer protruding from front roof slope (+Z)
    if (hasDormer && roofStyle !== 'hip') {
      const dormW = mainW * 0.52;
      const dormH = 1.65;
      const dormD = 3.2;
      const dormGeo = new THREE.BoxGeometry(dormW, dormH, dormD);
      const dormRoofGeo = new THREE.BoxGeometry(dormW + 0.45, 0.2, dormD + 0.45);
      const dFrameGeo = new THREE.BoxGeometry(1.12, 1.05, 0.1);
      const dPaneGeo = new THREE.BoxGeometry(0.9, 0.86, 0.12);
      const dShutGeo = new THREE.BoxGeometry(0.28, 1.0, 0.08);
      this._disposables.push(dormGeo, dormRoofGeo, dFrameGeo, dPaneGeo, dShutGeo);

      const dormZ = mainD * 0.18;
      const dormY = bodyH + roofH * 0.48;
      const dormer = new THREE.Mesh(dormGeo, sidingMat);
      dormer.position.set(mainCenterX, dormY, dormZ);
      dormer.castShadow = true;
      dormer.receiveShadow = true;

      const dRoof = new THREE.Mesh(dormRoofGeo, roofMat);
      dRoof.position.set(mainCenterX, dormY + dormH * 0.5 + 0.06, dormZ + 0.05);
      dRoof.rotation.x = 0.12;
      dRoof.castShadow = true;
      houseGroup.add(dormer, dRoof);

      for (const dwx of [-dormW * 0.24, dormW * 0.24]) {
        const df = new THREE.Mesh(dFrameGeo, this.sharedMaterials.trim);
        df.position.set(mainCenterX + dwx, dormY, dormZ + dormD * 0.5 + 0.02);
        const dp = new THREE.Mesh(dPaneGeo, this.sharedMaterials.glass);
        dp.position.set(mainCenterX + dwx, dormY, dormZ + dormD * 0.5 + 0.03);
        const dsL = new THREE.Mesh(dShutGeo, shutterMat);
        dsL.position.set(mainCenterX + dwx - 0.72, dormY, dormZ + dormD * 0.5 + 0.02);
        const dsR = new THREE.Mesh(dShutGeo, shutterMat);
        dsR.position.set(mainCenterX + dwx + 0.72, dormY, dormZ + dormD * 0.5 + 0.02);
        houseGroup.add(df, dp, dsL, dsR);
      }
    }

    // Brick Chimney
    const chimGeo = new THREE.BoxGeometry(0.75, 2.2, 0.75);
    this._disposables.push(chimGeo);
    const chim = new THREE.Mesh(chimGeo, this.sharedMaterials.brick);
    chim.position.set(mainCenterX - mainW * 0.25, bodyH + roofH * 0.65, -mainD * 0.18);
    chim.castShadow = true;
    houseGroup.add(chim);

    // 3. Stepped Covered Front Porch (+Z side) with brick column piers & railings
    const porchW = widePorch ? mainW * 0.88 : Math.min(mainW * 0.66, 5.4);
    const porchD = widePorch ? 2.25 : 2.0;
    const porchZ = mainD * 0.5 + porchD * 0.5;
    const porchDeckH = 0.3;

    const deckGeo = new THREE.BoxGeometry(porchW, porchDeckH, porchD);
    const stepGeo = new THREE.BoxGeometry(2.0, porchDeckH * 0.55, 0.6);
    const pierGeo = new THREE.BoxGeometry(0.36, 0.72, 0.36);
    const colGeo = new THREE.BoxGeometry(0.16, 1.9, 0.16);
    const porchRoofGeo = new THREE.BoxGeometry(porchW + 0.5, 0.24, porchD + 0.55);
    const railMat = new THREE.MeshStandardMaterial({ color: 0x262d38, roughness: 0.5, metalness: 0.45 });
    this._disposables.push(deckGeo, stepGeo, pierGeo, colGeo, porchRoofGeo, railMat);

    const deck = new THREE.Mesh(deckGeo, this.sharedMaterials.porchConcrete);
    deck.position.set(mainCenterX, porchDeckH * 0.5, porchZ);
    deck.receiveShadow = true;
    deck.castShadow = true;
    houseGroup.add(deck);

    const step = new THREE.Mesh(stepGeo, this.sharedMaterials.porchConcrete);
    step.position.set(mainCenterX, porchDeckH * 0.27, porchZ + porchD * 0.5 + 0.28);
    step.receiveShadow = true;
    houseGroup.add(step);

    // Steppable porch collider
    this._addRotatedCollider(x, baseY, z, rotY, mainCenterX, 0, porchZ, porchW, porchDeckH, porchD, {
      tag: 'porch',
      steppable: true
    });

    // Porch brick piers + white columns flanking center stairs
    const colXs = widePorch
      ? [-porchW * 0.45, -porchW * 0.16, porchW * 0.16, porchW * 0.45]
      : [-porchW * 0.44, porchW * 0.44];
    for (const cx of colXs) {
      const pier = new THREE.Mesh(pierGeo, this.sharedMaterials.brick);
      pier.position.set(mainCenterX + cx, porchDeckH + 0.36, porchZ + porchD * 0.4);
      pier.castShadow = true;
      const col = new THREE.Mesh(colGeo, this.sharedMaterials.trim);
      col.position.set(mainCenterX + cx, porchDeckH + 0.72 + 0.95, porchZ + porchD * 0.4);
      col.castShadow = true;
      houseGroup.add(pier, col);
    }

    // Corner trim boards & concrete foundation plinth for crisp exterior detailing
    const cornerGeo = new THREE.BoxGeometry(0.16, bodyH, 0.16);
    const foundGeo = new THREE.BoxGeometry(mainW + 0.1, 0.24, mainD + 0.1);
    this._disposables.push(cornerGeo, foundGeo);
    const found = new THREE.Mesh(foundGeo, this.sharedMaterials.porchConcrete);
    found.position.set(mainCenterX, 0.12, 0);
    houseGroup.add(found);
    for (const cx of [-mainW * 0.5 + 0.04, mainW * 0.5 - 0.04]) {
      for (const cz of [-mainD * 0.5 + 0.04, mainD * 0.5 - 0.04]) {
        const trimBoard = new THREE.Mesh(cornerGeo, this.sharedMaterials.trim);
        trimBoard.position.set(mainCenterX + cx, bodyH * 0.5, cz);
        houseGroup.add(trimBoard);
      }
    }

    // Porch railings on left and right wings (on all houses, leaving center stair opening clear)
    const wingW = porchW * 0.29;
    const railGeo = new THREE.BoxGeometry(wingW, 0.06, 0.08);
    const balusterGeo = new THREE.BoxGeometry(0.035, 0.62, 0.035);
    this._disposables.push(railGeo, balusterGeo);
    for (const sideSign of [-1, 1]) {
      const wingCX = mainCenterX + sideSign * porchW * 0.305;
      const railZ = porchZ + porchD * 0.4;
      const topRail = new THREE.Mesh(railGeo, railMat);
      topRail.position.set(wingCX, porchDeckH + 0.72, railZ);
      const botRail = new THREE.Mesh(railGeo, railMat);
      botRail.position.set(wingCX, porchDeckH + 0.12, railZ);
      houseGroup.add(topRail, botRail);
      for (let b = -2; b <= 2; b++) {
        const bal = new THREE.Mesh(balusterGeo, railMat);
        bal.position.set(wingCX + b * (wingW * 0.18), porchDeckH + 0.42, railZ);
        houseGroup.add(bal);
      }
    }

    const porchRoof = new THREE.Mesh(porchRoofGeo, roofMat);
    porchRoof.position.set(mainCenterX, porchDeckH + 2.66, porchZ + 0.06);
    porchRoof.rotation.x = 0.22;
    porchRoof.castShadow = true;
    houseGroup.add(porchRoof);

    // Rain gutters along porch eave, main roof eaves, and vertical corner downspouts
    const porchGutterGeo = new THREE.BoxGeometry(porchW + 0.54, 0.09, 0.11);
    const mainGutterGeo = new THREE.BoxGeometry(mainW + 0.88, 0.1, 0.11);
    const downspoutGeo = new THREE.CylinderGeometry(0.042, 0.042, bodyH, 6);
    this._disposables.push(porchGutterGeo, mainGutterGeo, downspoutGeo);

    const porchGutter = new THREE.Mesh(porchGutterGeo, this.sharedMaterials.gutter);
    porchGutter.position.set(mainCenterX, porchDeckH + 2.4, porchZ + porchD * 0.5 + 0.3);
    houseGroup.add(porchGutter);

    if (hasDormer || roofStyle === 'hip') {
      const frontGutter = new THREE.Mesh(mainGutterGeo, this.sharedMaterials.gutter);
      frontGutter.position.set(mainCenterX, bodyH - 0.04, mainD * 0.5 + 0.44);
      const backGutter = new THREE.Mesh(mainGutterGeo, this.sharedMaterials.gutter);
      backGutter.position.set(mainCenterX, bodyH - 0.04, -mainD * 0.5 - 0.44);
      houseGroup.add(frontGutter, backGutter);
    }
    const ds = new THREE.Mesh(downspoutGeo, this.sharedMaterials.gutter);
    ds.position.set(mainCenterX - mainW * 0.5 - 0.04, bodyH * 0.5, mainD * 0.5 + 0.04);
    houseGroup.add(ds);

    // Warm porch lantern
    const lanternGeo = new THREE.BoxGeometry(0.16, 0.24, 0.14);
    this._disposables.push(lanternGeo);
    const lantern = new THREE.Mesh(lanternGeo, this.sharedMaterials.porchGlow);
    lantern.position.set(mainCenterX + 0.95, 2.25, mainD * 0.5 + 0.08);
    houseGroup.add(lantern);

    // Front Door with upper glass window & brass door handle
    if (!enterable) {
      const doorFrameGeo = new THREE.BoxGeometry(1.24, 2.25, 0.12);
      const doorPanelGeo = new THREE.BoxGeometry(1.02, 2.1, 0.14);
      const doorGlassGeo = new THREE.BoxGeometry(0.56, 0.48, 0.16);
      const handleGeo = new THREE.BoxGeometry(0.05, 0.14, 0.07);
      this._disposables.push(doorFrameGeo, doorPanelGeo, doorGlassGeo, handleGeo);

      const frame = new THREE.Mesh(doorFrameGeo, this.sharedMaterials.trim);
      frame.position.set(mainCenterX, porchDeckH + 1.12, mainD * 0.5 + 0.02);
      const door = new THREE.Mesh(doorPanelGeo, doorMat);
      door.position.set(mainCenterX, porchDeckH + 1.05, mainD * 0.5 + 0.04);
      const dGlass = new THREE.Mesh(doorGlassGeo, this.sharedMaterials.glass);
      dGlass.position.set(mainCenterX, porchDeckH + 1.56, mainD * 0.5 + 0.05);
      const handle = new THREE.Mesh(handleGeo, this.sharedMaterials.brass);
      handle.position.set(mainCenterX + 0.36, porchDeckH + 0.98, mainD * 0.5 + 0.11);
      houseGroup.add(frame, door, dGlass, handle);
    }

    // 4. Multi-pane Framed Windows with Shutters, Sills & Mullions
    this._addHouseWindows(houseGroup, mainCenterX, mainW, mainD, stories, floorH, shutterMat, garageSide);

    // 5. Attached Garage + Gable Roof + Sectional Door with Top Lites & Trim Frame
    const garH = 3.15;
    const garBodyGeo = new THREE.BoxGeometry(garageW, garH, garageD);
    const garRoofGeo = this._createGableRoofGeometry(garageW + 0.5, 1.55, garageD + 0.5);
    const garFrameGeo = new THREE.BoxGeometry(garageW * 0.82, 2.45, 0.1);
    const garDoorGeo = new THREE.BoxGeometry(garageW * 0.78, 2.35, 0.12);
    const garLiteGeo = new THREE.BoxGeometry(0.68, 0.34, 0.14);
    this._disposables.push(garBodyGeo, garRoofGeo, garFrameGeo, garDoorGeo, garLiteGeo);

    const garMesh = new THREE.Mesh(garBodyGeo, sidingMat);
    garMesh.position.set(garageX, garH * 0.5, garageZ);
    garMesh.castShadow = true;
    garMesh.receiveShadow = true;
    houseGroup.add(garMesh);

    const garRoof = new THREE.Mesh(garRoofGeo, roofMat);
    garRoof.position.set(garageX, garH - 0.02, garageZ);
    garRoof.castShadow = true;
    houseGroup.add(garRoof);

    const garFrame = new THREE.Mesh(garFrameGeo, this.sharedMaterials.trim);
    garFrame.position.set(garageX, 1.22, garageZ + garageD * 0.5 + 0.01);
    const garDoor = new THREE.Mesh(garDoorGeo, this.sharedMaterials.garageDoor);
    garDoor.position.set(garageX, 1.18, garageZ + garageD * 0.5 + 0.03);
    houseGroup.add(garFrame, garDoor);

    for (const lx of [-1.25, -0.42, 0.42, 1.25]) {
      const lite = new THREE.Mesh(garLiteGeo, this.sharedMaterials.glass);
      lite.position.set(garageX + lx, 2.04, garageZ + garageD * 0.5 + 0.04);
      houseGroup.add(lite);
    }

    this._addRotatedCollider(x, baseY, z, rotY, garageX, 0, garageZ, garageW, garH + 1.0, garageD, {
      tag: 'building',
      steppable: false
    });

    if (enterable) {
      this.scene.add(houseGroup);
      this.collisionSystem.addOcclusionMesh(houseGroup);
    } else {
      // Wrap non-enterable detached houses in a 2-level THREE.LOD for distant efficiency
      const lod = new THREE.LOD();
      lod.position.set(x, baseY, z);
      houseGroup.position.set(0, 0, 0);
      lod.addLevel(houseGroup, 0);

      const proxyGroup = new THREE.Group();
      proxyGroup.rotation.y = rotY;
      const pBodyGeo = new THREE.BoxGeometry(mainW, bodyH, mainD);
      const pRoofGeo =
        roofStyle === 'hip'
          ? new THREE.ConeGeometry(Math.max(mainW, mainD) * 0.78, roofH, 4)
          : this._createGableRoofGeometry(mainW + 0.85, roofH, mainD + 0.85, hasDormer);
      const pGarGeo = new THREE.BoxGeometry(garageW, garH, garageD);
      const pGarRoofGeo = this._createGableRoofGeometry(garageW + 0.5, 1.55, garageD + 0.5);
      this._disposables.push(pBodyGeo, pRoofGeo, pGarGeo, pGarRoofGeo);

      const pBody = new THREE.Mesh(pBodyGeo, sidingMat);
      pBody.position.set(mainCenterX, bodyH * 0.5, 0);
      pBody.castShadow = true;
      const pRoof = new THREE.Mesh(pRoofGeo, roofMat);
      if (roofStyle === 'hip') {
        pRoof.rotation.y = Math.PI / 4;
        pRoof.position.set(mainCenterX, bodyH + roofH * 0.5 - 0.05, 0);
        pRoof.scale.set(mainW / Math.max(mainW, mainD), 1, mainD / Math.max(mainW, mainD));
      } else {
        pRoof.position.set(mainCenterX, bodyH - 0.02, 0);
      }
      pRoof.castShadow = true;
      const pGar = new THREE.Mesh(pGarGeo, sidingMat);
      pGar.position.set(garageX, garH * 0.5, garageZ);
      const pGarRoof = new THREE.Mesh(pGarRoofGeo, roofMat);
      pGarRoof.position.set(garageX, garH - 0.02, garageZ);

      proxyGroup.add(pBody, pRoof, pGar, pGarRoof);
      lod.addLevel(proxyGroup, 56);
      this.scene.add(lod);
      this.lods.push(lod);
      this.collisionSystem.addOcclusionMesh(lod);
    }

    // Register minimap house footprint in world coordinates
    const isEW = facing === 'east' || facing === 'west';
    const totalW = mainW + garageW;
    const minLocalX = Math.min(mainCenterX - mainW * 0.5, garageX - garageW * 0.5);
    const maxLocalX = Math.max(mainCenterX + mainW * 0.5, garageX + garageW * 0.5);
    const localCenter = new THREE.Vector3((minLocalX + maxLocalX) * 0.5, 0, 0).applyAxisAngle(
      new THREE.Vector3(0, 1, 0),
      rotY
    );
    this.collisionSystem.addMinimapRect(
      x + localCenter.x,
      z + localCenter.z,
      isEW ? mainD : totalW,
      isEW ? totalW : mainD,
      'building'
    );

    // Return world-space anchor of garage front & porch front for driveways/bins/flowerbeds
    const garFrontWorld = new THREE.Vector3(garageX, 0, garageZ + garageD * 0.5)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY)
      .add(new THREE.Vector3(x, 0, z));
    const porchFrontWorld = new THREE.Vector3(mainCenterX, 0, mainD * 0.5 + porchD)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY)
      .add(new THREE.Vector3(x, 0, z));

    return { houseGroup, garFrontWorld, porchFrontWorld, garageW };
  }

  _addHouseWindows(group, cx, w, d, stories, floorH, shutterMat, garageSide = 'right') {
    const frameGeo = new THREE.BoxGeometry(1.18, 1.38, 0.1);
    const paneGeo = new THREE.BoxGeometry(0.96, 1.16, 0.12);
    const sillGeo = new THREE.BoxGeometry(1.28, 0.09, 0.18);
    const mullionHGeo = new THREE.BoxGeometry(0.98, 0.04, 0.13);
    const mullionVGeo = new THREE.BoxGeometry(0.04, 1.18, 0.13);
    const shutterGeo = new THREE.BoxGeometry(0.32, 1.34, 0.08);
    this._disposables.push(frameGeo, paneGeo, sillGeo, mullionHGeo, mullionVGeo, shutterGeo);

    const placeWindow = (wx, wy, wz, rotY = 0, withShutters = true) => {
      const wg = new THREE.Group();
      wg.position.set(wx, wy, wz);
      wg.rotation.y = rotY;
      const sill = new THREE.Mesh(sillGeo, this.sharedMaterials.trim);
      sill.position.y = -0.71;
      wg.add(
        new THREE.Mesh(frameGeo, this.sharedMaterials.trim),
        new THREE.Mesh(paneGeo, this.sharedMaterials.glass),
        new THREE.Mesh(mullionHGeo, this.sharedMaterials.trim),
        new THREE.Mesh(mullionVGeo, this.sharedMaterials.trim),
        sill
      );
      if (withShutters) {
        const sL = new THREE.Mesh(shutterGeo, shutterMat);
        sL.position.x = -0.78;
        const sR = new THREE.Mesh(shutterGeo, shutterMat);
        sR.position.x = 0.78;
        wg.add(sL, sR);
      }
      group.add(wg);
    };

    // Ground floor front side windows
    placeWindow(cx - w * 0.3, 1.75, d * 0.5 + 0.02, 0, true);
    placeWindow(cx + w * 0.3, 1.75, d * 0.5 + 0.02, 0, true);

    // Side windows on the non-garage gable wall
    const sideX = garageSide === 'right' ? cx - w * 0.5 - 0.02 : cx + w * 0.5 + 0.02;
    const sideRot = garageSide === 'right' ? -Math.PI / 2 : Math.PI / 2;
    placeWindow(sideX, 1.75, -d * 0.15, sideRot, false);
    placeWindow(sideX, 1.75, d * 0.2, sideRot, false);

    // Back windows
    placeWindow(cx - w * 0.25, 1.75, -d * 0.5 - 0.02, Math.PI, false);
    placeWindow(cx + w * 0.25, 1.75, -d * 0.5 - 0.02, Math.PI, false);

    // Second floor windows
    if (stories === 2) {
      const y2 = floorH + 1.55;
      placeWindow(cx - w * 0.3, y2, d * 0.5 + 0.02, 0, true);
      placeWindow(cx, y2, d * 0.5 + 0.02, 0, false);
      placeWindow(cx + w * 0.3, y2, d * 0.5 + 0.02, 0, true);
      placeWindow(sideX, y2, 0, sideRot, false);
      placeWindow(cx - w * 0.25, y2, -d * 0.5 - 0.02, Math.PI, false);
      placeWindow(cx + w * 0.25, y2, -d * 0.5 - 0.02, Math.PI, false);
    }
  }

  _buildEnterableGroundShell(
    group,
    cx,
    cz,
    w,
    d,
    floorH,
    totalH,
    sidingMat,
    doorMat,
    addressLabel,
    wx,
    wz,
    baseY,
    rotY
  ) {
    const wallT = 0.38;
    const doorW = 1.85;
    const doorH = 2.35;

    const interiorWallMat = new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.8 });
    const hardwoodMat = new THREE.MeshStandardMaterial({ color: 0x8d5b36, roughness: 0.6 });
    const rugMat = new THREE.MeshStandardMaterial({ color: 0x3b5978, roughness: 0.9 });
    const sofaMat = new THREE.MeshStandardMaterial({ color: 0x526173, roughness: 0.78 });
    this._disposables.push(interiorWallMat, hardwoodMat, rugMat, sofaMat);

    // Hardwood floor
    const floorGeo = new THREE.BoxGeometry(w - 0.2, 0.24, d - 0.2);
    this._disposables.push(floorGeo);
    const floor = new THREE.Mesh(floorGeo, hardwoodMat);
    floor.position.set(cx, 0.12, cz);
    floor.receiveShadow = true;
    group.add(floor);

    this._addRotatedCollider(wx, baseY, wz, rotY, cx, 0, cz, w, 0.24, d, {
      tag: 'interior-floor',
      steppable: true
    });

    // Ceiling / upper floor deck
    const ceilGeo = new THREE.BoxGeometry(w, 0.25, d);
    this._disposables.push(ceilGeo);
    const ceil = new THREE.Mesh(ceilGeo, interiorWallMat);
    ceil.position.set(cx, floorH, cz);
    ceil.receiveShadow = true;
    group.add(ceil);

    // 4 walls with front doorway gap
    const addWall = (lx, ly, lz, lw, lh, ld) => {
      const g = new THREE.BoxGeometry(lw, lh, ld);
      this._disposables.push(g);
      const m = new THREE.Mesh(g, [sidingMat, sidingMat, sidingMat, sidingMat, interiorWallMat, interiorWallMat]);
      m.position.set(lx, ly, lz);
      m.castShadow = true;
      m.receiveShadow = true;
      group.add(m);
      this._addRotatedCollider(wx, baseY, wz, rotY, lx, ly - lh * 0.5, lz, lw, lh, ld, {
        tag: 'building-wall',
        steppable: false
      });
    };

    // Back, Left, Right walls
    addWall(cx, floorH * 0.5, -d * 0.5 + wallT * 0.5, w, floorH, wallT);
    addWall(cx - w * 0.5 + wallT * 0.5, floorH * 0.5, 0, wallT, floorH, d);
    addWall(cx + w * 0.5 - wallT * 0.5, floorH * 0.5, 0, wallT, floorH, d);

    // Front wall split around doorway
    const segW = (w - doorW) * 0.5;
    addWall(cx - w * 0.5 + segW * 0.5, floorH * 0.5, d * 0.5 - wallT * 0.5, segW, floorH, wallT);
    addWall(cx + w * 0.5 - segW * 0.5, floorH * 0.5, d * 0.5 - wallT * 0.5, segW, floorH, wallT);
    addWall(cx, doorH + (floorH - doorH) * 0.5, d * 0.5 - wallT * 0.5, doorW, floorH - doorH, wallT);

    // Open interior door swung inward
    const openDoorGeo = new THREE.BoxGeometry(0.08, doorH - 0.1, 1.0);
    this._disposables.push(openDoorGeo);
    const openDoor = new THREE.Mesh(openDoorGeo, doorMat);
    openDoor.position.set(cx - doorW * 0.45, doorH * 0.5, d * 0.5 - 0.65);
    group.add(openDoor);

    // Second storey block above ceiling if 2-storey
    if (totalH > floorH + 0.5) {
      const upperH = totalH - floorH;
      const upperGeo = new THREE.BoxGeometry(w, upperH, d);
      this._disposables.push(upperGeo);
      const upper = new THREE.Mesh(upperGeo, sidingMat);
      upper.position.set(cx, floorH + upperH * 0.5, 0);
      upper.castShadow = true;
      upper.receiveShadow = true;
      group.add(upper);
      this._addRotatedCollider(wx, baseY, wz, rotY, cx, floorH, 0, w, upperH + 1.5, d, {
        tag: 'building',
        steppable: false
      });
    }

    // Living room furnishings: rug, sofa, coffee table, kitchen counter
    const rugGeo = new THREE.BoxGeometry(3.6, 0.02, 2.4);
    const sofaGeo = new THREE.BoxGeometry(2.4, 0.78, 0.92);
    const tableGeo = new THREE.BoxGeometry(1.3, 0.44, 0.72);
    const counterGeo = new THREE.BoxGeometry(3.2, 0.95, 0.9);
    const lampGeo = new THREE.BoxGeometry(1.4, 0.06, 1.4);
    this._disposables.push(rugGeo, sofaGeo, tableGeo, counterGeo, lampGeo);

    const rug = new THREE.Mesh(rugGeo, rugMat);
    rug.position.set(cx + 0.6, 0.25, 0.4);
    const sofa = new THREE.Mesh(sofaGeo, sofaMat);
    sofa.position.set(cx + 2.0, 0.62, -0.8);
    sofa.castShadow = true;
    const table = new THREE.Mesh(tableGeo, hardwoodMat);
    table.position.set(cx + 0.6, 0.46, 0.4);
    const counter = new THREE.Mesh(counterGeo, this.sharedMaterials.trim);
    counter.position.set(cx - 1.5, 0.72, -d * 0.3);
    counter.castShadow = true;
    const ceilLight = new THREE.Mesh(lampGeo, this.sharedMaterials.porchGlow);
    ceilLight.position.set(cx, floorH - 0.16, 0);
    group.add(rug, sofa, table, counter, ceilLight);

    // Furniture colliders & kitchen refreshment interactable
    this._addRotatedCollider(wx, baseY, wz, rotY, cx - 1.5, 0.24, -d * 0.3, 3.2, 0.95, 0.9, { steppable: false });

    const interactWorld = new THREE.Vector3(cx - 1.5, 1.0, -d * 0.3 + 1.0)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY)
      .add(new THREE.Vector3(wx, baseY, wz));

    this.collisionSystem.registerInteractable({
      position: interactWorld,
      prompt: `Refresh at Kitchen (${addressLabel})`,
      onInteract: (player) => {
        player.health = player.maxHealth;
        player.stamina = player.maxStamina;
        return `${addressLabel}: Grabbed a cold drink & snack! Health & Stamina 100%.`;
      }
    });

    // Zone detection inside house
    const minWorld = new THREE.Vector3(cx - w * 0.46, 0, -d * 0.46)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY)
      .add(new THREE.Vector3(wx, baseY, wz));
    const maxWorld = new THREE.Vector3(cx + w * 0.46, floorH, d * 0.46)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY)
      .add(new THREE.Vector3(wx, baseY, wz));
    this.collisionSystem.addZone(
      Math.min(minWorld.x, maxWorld.x),
      baseY - 0.1,
      Math.min(minWorld.z, maxWorld.z),
      Math.max(minWorld.x, maxWorld.x),
      baseY + floorH,
      Math.max(minWorld.z, maxWorld.z),
      `INSIDE · ${addressLabel}`
    );
  }

  _addRotatedCollider(wx, baseY, wz, rotY, lx, ly, lz, lw, lh, ld, meta) {
    const p1 = new THREE.Vector3(lx - lw * 0.5, ly, lz - ld * 0.5)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY)
      .add(new THREE.Vector3(wx, baseY, wz));
    const p2 = new THREE.Vector3(lx + lw * 0.5, ly + lh, lz + ld * 0.5)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY)
      .add(new THREE.Vector3(wx, baseY, wz));

    this.collisionSystem.addBoxCollider(
      Math.min(p1.x, p2.x),
      Math.min(p1.y, p2.y),
      Math.min(p1.z, p2.z),
      Math.max(p1.x, p2.x),
      Math.max(p1.y, p2.y),
      Math.max(p1.z, p2.z),
      meta
    );
  }

  setLodLevel(lodLevel) {
    const dist = lodLevel === 'low' ? 32 : lodLevel === 'medium' ? 56 : 95;
    for (let i = 0; i < this.lods.length; i++) {
      const lod = this.lods[i];
      if (lod.levels.length > 1) {
        lod.levels[1].distance = dist;
      }
    }
  }

  dispose() {
    for (const item of this._disposables) {
      item?.dispose?.();
    }
    this._disposables.length = 0;
    this._textureCache.clear();
  }
}
