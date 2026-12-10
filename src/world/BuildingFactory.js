import * as THREE from 'three';

/**
 * Generates varied detached suburban family houses (1-storey, 1.5-storey & 2-storey)
 * with pitched gable/hipped shingle roofs, chimneys, framed windows with shutters,
 * stepped front porches with columns, attached garages, walk-in multi-floor interiors,
 * steppable staircases, and interactive hinged doors.
 */
export class BuildingFactory {
  constructor(scene, collisionSystem) {
    this.scene = scene;
    this.collisionSystem = collisionSystem;
    this._disposables = [];
    this._textureCache = new Map();
    this.lods = [];
    this.doors = [];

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
      doorGlass: new THREE.MeshStandardMaterial({
        color: 0x93c5fd,
        roughness: 0.1,
        metalness: 0.25,
        transparent: true,
        opacity: 0.5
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
      }),
      interiorWall: new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.8 }),
      interiorCeilDouble: new THREE.MeshStandardMaterial({
        color: 0xf4efe6,
        roughness: 0.82,
        side: THREE.DoubleSide
      }),
      hardwood: new THREE.MeshStandardMaterial({ color: 0x8d5b36, roughness: 0.6 }),
      woodDark: new THREE.MeshStandardMaterial({ color: 0x5c3c24, roughness: 0.68 }),
      rug: new THREE.MeshStandardMaterial({ color: 0x3b5978, roughness: 0.9 }),
      rugWarm: new THREE.MeshStandardMaterial({ color: 0x7c3e35, roughness: 0.9 }),
      sofa: new THREE.MeshStandardMaterial({ color: 0x526173, roughness: 0.78 }),
      bedding: new THREE.MeshStandardMaterial({ color: 0xe8e4dc, roughness: 0.82 }),
      blanket: new THREE.MeshStandardMaterial({ color: 0x2f4f6f, roughness: 0.85 }),
      railDark: new THREE.MeshStandardMaterial({ color: 0x262d38, roughness: 0.5, metalness: 0.45 }),
      marketTile: new THREE.MeshStandardMaterial({ color: 0xdcd7cb, roughness: 0.72 }),
      marketShelf: new THREE.MeshStandardMaterial({ color: 0x6b4c35, roughness: 0.75 }),
      marketCooler: new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.35, metalness: 0.3 }),
      marketAccent: new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.62 }),
      produceRed: new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.65 }),
      produceGold: new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.65 }),
      produceBlue: new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.65 })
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

  _makeWallMaterials(exteriorMat, interiorFaceIdx) {
    const mats = [exteriorMat, exteriorMat, exteriorMat, exteriorMat, exteriorMat, exteriorMat];
    if (interiorFaceIdx >= 0 && interiorFaceIdx < 6) {
      mats[interiorFaceIdx] = this.sharedMaterials.interiorWall;
    }
    return mats;
  }

  _syncDoorCollider(doorObj) {
    const c = doorObj.collider;
    if (!c) return;
    if (doorObj.isOpen) {
      c.minX = 1e6;
      c.maxX = -1e6;
      c.minY = -999;
      c.maxY = -998;
      c.minZ = 1e6;
      c.maxZ = -1e6;
    } else {
      const b = doorObj.closedBounds;
      c.minX = b.minX;
      c.maxX = b.maxX;
      c.minY = b.minY;
      c.maxY = b.maxY;
      c.minZ = b.minZ;
      c.maxZ = b.maxZ;
    }
  }

  /**
   * Builds a hinged interactive door (single leaf for houses, double leaf for Market)
   * starting CLOSED with a blocking doorway collider and priority-1 E interactable.
   */
  _createInteractiveDoor({
    group,
    cx,
    cz,
    floorTopY,
    wallT,
    doorW,
    doorH,
    doorMat,
    isDouble = false,
    wx,
    baseY,
    wz,
    rotY,
    label
  }) {
    const jambT = 0.06;
    const clearW = doorW - jambT * 2;
    const clearH = doorH - floorTopY - 0.04;

    // Trim doorway frame (left, right jambs + top header trim)
    const jambGeo = new THREE.BoxGeometry(jambT, doorH - floorTopY, wallT + 0.04);
    const headerTrimGeo = new THREE.BoxGeometry(doorW + 0.06, 0.08, wallT + 0.05);
    this._disposables.push(jambGeo, headerTrimGeo);

    const jambL = new THREE.Mesh(jambGeo, this.sharedMaterials.trim);
    jambL.position.set(cx - doorW * 0.5 + jambT * 0.5, floorTopY + (doorH - floorTopY) * 0.5, cz);
    const jambR = new THREE.Mesh(jambGeo, this.sharedMaterials.trim);
    jambR.position.set(cx + doorW * 0.5 - jambT * 0.5, floorTopY + (doorH - floorTopY) * 0.5, cz);
    const headerTrim = new THREE.Mesh(headerTrimGeo, this.sharedMaterials.trim);
    headerTrim.position.set(cx, doorH - 0.02, cz);
    group.add(jambL, jambR, headerTrim);

    const openAngle = (95 * Math.PI) / 180;
    const leftPivot = new THREE.Group();
    leftPivot.position.set(cx - clearW * 0.5, floorTopY, cz);
    group.add(leftPivot);

    let rightPivot = null;

    if (isDouble) {
      const leafW = clearW * 0.5 - 0.015;
      const frameStileGeo = new THREE.BoxGeometry(0.08, clearH, 0.07);
      const frameRailGeo = new THREE.BoxGeometry(leafW, 0.14, 0.07);
      const paneGeo = new THREE.BoxGeometry(leafW - 0.14, clearH - 0.34, 0.03);
      const handleGeo = new THREE.BoxGeometry(0.04, 0.24, 0.14);
      this._disposables.push(frameStileGeo, frameRailGeo, paneGeo, handleGeo);

      const buildLeaf = (pivot, dir) => {
        const stileOuter = new THREE.Mesh(frameStileGeo, doorMat);
        stileOuter.position.set(dir * 0.04, clearH * 0.5, 0);
        const stileInner = new THREE.Mesh(frameStileGeo, doorMat);
        stileInner.position.set(dir * (leafW - 0.04), clearH * 0.5, 0);
        const topRail = new THREE.Mesh(frameRailGeo, doorMat);
        topRail.position.set(dir * (leafW * 0.5), clearH - 0.07, 0);
        const botRail = new THREE.Mesh(frameRailGeo, doorMat);
        botRail.position.set(dir * (leafW * 0.5), 0.1, 0);
        const pane = new THREE.Mesh(paneGeo, this.sharedMaterials.doorGlass);
        pane.position.set(dir * (leafW * 0.5), clearH * 0.5 + 0.02, 0);
        const handle = new THREE.Mesh(handleGeo, this.sharedMaterials.brass);
        handle.position.set(dir * (leafW - 0.12), 1.0, 0);
        pivot.add(stileOuter, stileInner, topRail, botRail, pane, handle);
      };

      buildLeaf(leftPivot, 1);
      rightPivot = new THREE.Group();
      rightPivot.position.set(cx + clearW * 0.5, floorTopY, cz);
      group.add(rightPivot);
      buildLeaf(rightPivot, -1);
    } else {
      const leafW = clearW;
      const panelGeo = new THREE.BoxGeometry(leafW, clearH, 0.07);
      const glassGeo = new THREE.BoxGeometry(leafW * 0.52, 0.5, 0.09);
      const handleGeo = new THREE.BoxGeometry(0.045, 0.14, 0.15);
      this._disposables.push(panelGeo, glassGeo, handleGeo);

      const panel = new THREE.Mesh(panelGeo, doorMat);
      panel.position.set(leafW * 0.5, clearH * 0.5, 0);
      panel.castShadow = true;
      const dGlass = new THREE.Mesh(glassGeo, this.sharedMaterials.doorGlass);
      dGlass.position.set(leafW * 0.5, clearH * 0.72, 0);
      const handle = new THREE.Mesh(handleGeo, this.sharedMaterials.brass);
      handle.position.set(leafW - 0.14, 0.96, 0);
      leftPivot.add(panel, dGlass, handle);
    }

    // Doorway blocker collider active while door is closed
    const collider = this._addRotatedCollider(wx, baseY, wz, rotY, cx, 0, cz, doorW, doorH, wallT, {
      tag: 'door-blocker',
      steppable: false
    });
    const closedBounds = {
      minX: collider.minX,
      maxX: collider.maxX,
      minY: collider.minY,
      maxY: collider.maxY,
      minZ: collider.minZ,
      maxZ: collider.maxZ
    };

    const doorObj = {
      pivot: leftPivot,
      rightPivot,
      isOpen: false,
      closedAngle: 0,
      openAngle,
      currentAngle: 0,
      collider,
      closedBounds,
      label
    };

    const doorWorldPos = new THREE.Vector3(cx, 1.15, cz)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY)
      .add(new THREE.Vector3(wx, baseY, wz));

    const interactable = {
      position: doorWorldPos,
      priority: 1,
      get prompt() {
        return doorObj.isOpen ? 'Close Door' : 'Open Door';
      },
      onInteract: () => {
        doorObj.isOpen = !doorObj.isOpen;
        this._syncDoorCollider(doorObj);
        return null;
      }
    };
    doorObj.interactable = interactable;
    this.collisionSystem.registerInteractable(interactable);
    this.doors.push(doorObj);
    return doorObj;
  }

  /**
   * Builds a detached suburban house centered at (x, z) facing `facing` ('south'|'north'|'east'|'west').
   * Every house is walk-in enterable (with multi-floor stairs on 1.5 & 2-storey homes) and
   * features a closed interactive front door, while keeping distant rendering fast via LOD.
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
    const doorW = 1.62;

    // 1. Hollow walk-in house shell (1-storey, 1.5-storey loft, or full 2-storey with stairs)
    this._buildEnterableHouseShell(
      houseGroup,
      mainCenterX,
      0,
      mainW,
      mainD,
      floorH,
      bodyH,
      stories,
      doorW,
      sidingMat,
      doorMat,
      addressLabel,
      x,
      z,
      baseY,
      rotY
    );

    // Optional exterior brick wainscoting on lower facade (split around front doorway so entrance stays clear)
    if (hasBrickBase) {
      const segW = (mainW - doorW) * 0.5;
      const backWainGeo = new THREE.BoxGeometry(mainW + 0.08, 1.15, 0.08);
      const sideWainGeo = new THREE.BoxGeometry(0.08, 1.15, mainD + 0.08);
      const frontWainGeo = new THREE.BoxGeometry(segW + 0.04, 1.15, 0.08);
      this._disposables.push(backWainGeo, sideWainGeo, frontWainGeo);

      const wainBack = new THREE.Mesh(backWainGeo, this.sharedMaterials.brick);
      wainBack.position.set(mainCenterX, 0.58, -mainD * 0.5 - 0.01);
      const wainL = new THREE.Mesh(sideWainGeo, this.sharedMaterials.brick);
      wainL.position.set(mainCenterX - mainW * 0.5 - 0.01, 0.58, 0);
      const wainR = new THREE.Mesh(sideWainGeo, this.sharedMaterials.brick);
      wainR.position.set(mainCenterX + mainW * 0.5 + 0.01, 0.58, 0);
      const wainFL = new THREE.Mesh(frontWainGeo, this.sharedMaterials.brick);
      wainFL.position.set(mainCenterX - mainW * 0.5 + segW * 0.5 - 0.01, 0.58, mainD * 0.5 + 0.01);
      const wainFR = new THREE.Mesh(frontWainGeo, this.sharedMaterials.brick);
      wainFR.position.set(mainCenterX + mainW * 0.5 - segW * 0.5 + 0.01, 0.58, mainD * 0.5 + 0.01);
      houseGroup.add(wainBack, wainL, wainR, wainFL, wainFR);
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
    this._disposables.push(deckGeo, stepGeo, pierGeo, colGeo, porchRoofGeo);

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

    // Corner trim boards & concrete foundation plinth (0.22m tall so floor top 0.24m never Z-fights)
    const cornerGeo = new THREE.BoxGeometry(0.16, bodyH, 0.16);
    const foundGeo = new THREE.BoxGeometry(mainW + 0.1, 0.22, mainD + 0.1);
    this._disposables.push(cornerGeo, foundGeo);
    const found = new THREE.Mesh(foundGeo, this.sharedMaterials.porchConcrete);
    found.position.set(mainCenterX, 0.11, 0);
    houseGroup.add(found);
    for (const cx of [-mainW * 0.5 + 0.04, mainW * 0.5 - 0.04]) {
      for (const cz of [-mainD * 0.5 + 0.04, mainD * 0.5 - 0.04]) {
        const trimBoard = new THREE.Mesh(cornerGeo, this.sharedMaterials.trim);
        trimBoard.position.set(mainCenterX + cx, bodyH * 0.5, cz);
        houseGroup.add(trimBoard);
      }
    }

    // Porch railings on left and right wings (leaving center stair opening clear)
    const wingW = porchW * 0.29;
    const railGeo = new THREE.BoxGeometry(wingW, 0.06, 0.08);
    const balusterGeo = new THREE.BoxGeometry(0.035, 0.62, 0.035);
    this._disposables.push(railGeo, balusterGeo);
    for (const sideSign of [-1, 1]) {
      const wingCX = mainCenterX + sideSign * porchW * 0.305;
      const railZ = porchZ + porchD * 0.4;
      const topRail = new THREE.Mesh(railGeo, this.sharedMaterials.railDark);
      topRail.position.set(wingCX, porchDeckH + 0.72, railZ);
      const botRail = new THREE.Mesh(railGeo, this.sharedMaterials.railDark);
      botRail.position.set(wingCX, porchDeckH + 0.12, railZ);
      houseGroup.add(topRail, botRail);
      for (let b = -2; b <= 2; b++) {
        const bal = new THREE.Mesh(balusterGeo, this.sharedMaterials.railDark);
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
    lantern.position.set(mainCenterX + 1.05, 2.25, mainD * 0.5 + 0.08);
    houseGroup.add(lantern);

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

    // 6. Wrap house in a 2-level THREE.LOD so distant view renders a 4-mesh proxy while
    // nearby houses display the full walk-in interior, stairs, furniture, and swinging door.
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

  _buildEnterableHouseShell(
    group,
    cx,
    cz,
    w,
    d,
    floorH,
    bodyH,
    stories,
    doorW,
    sidingMat,
    doorMat,
    addressLabel,
    wx,
    wz,
    baseY,
    rotY
  ) {
    const wallT = 0.38;
    const doorH = 2.42;
    const hasFloor2 = stories >= 1.5;

    const interiorProps = new THREE.Group();
    group.add(interiorProps);

    // Floor 1 hardwood floor
    const floorGeo = new THREE.BoxGeometry(w - 0.2, 0.24, d - 0.2);
    this._disposables.push(floorGeo);
    const floor = new THREE.Mesh(floorGeo, this.sharedMaterials.hardwood);
    floor.position.set(cx, 0.12, cz);
    floor.receiveShadow = true;
    group.add(floor);

    this._addRotatedCollider(wx, baseY, wz, rotY, cx, 0, cz, w, 0.24, d, {
      tag: 'interior-floor',
      steppable: true
    });

    const addWall = (lx, ly, lz, lw, lh, ld, interiorFaceIdx, targetGroup = group) => {
      const g = new THREE.BoxGeometry(lw, lh, ld);
      this._disposables.push(g);
      const m = new THREE.Mesh(g, this._makeWallMaterials(sidingMat, interiorFaceIdx));
      m.position.set(lx, ly, lz);
      m.castShadow = true;
      m.receiveShadow = true;
      targetGroup.add(m);
      this._addRotatedCollider(wx, baseY, wz, rotY, lx, ly - lh * 0.5, lz, lw, lh, ld, {
        tag: 'building-wall',
        steppable: false
      });
    };

    // Floor 1 exterior walls (+X=0, -X=1, +Y=2, -Y=3, +Z=4, -Z=5)
    addWall(cx, floorH * 0.5, -d * 0.5 + wallT * 0.5, w, floorH, wallT, 4);
    addWall(cx - w * 0.5 + wallT * 0.5, floorH * 0.5, 0, wallT, floorH, d, 0);
    addWall(cx + w * 0.5 - wallT * 0.5, floorH * 0.5, 0, wallT, floorH, d, 1);

    const segW = (w - doorW) * 0.5;
    addWall(cx - w * 0.5 + segW * 0.5, floorH * 0.5, d * 0.5 - wallT * 0.5, segW, floorH, wallT, 5);
    addWall(cx + w * 0.5 - segW * 0.5, floorH * 0.5, d * 0.5 - wallT * 0.5, segW, floorH, wallT, 5);
    addWall(cx, doorH + (floorH - doorH) * 0.5, d * 0.5 - wallT * 0.5, doorW, floorH - doorH, wallT, 5);

    // Real hinged interactive front door (starts CLOSED)
    this._createInteractiveDoor({
      group,
      cx,
      cz: d * 0.5 - wallT * 0.5,
      floorTopY: 0.24,
      wallT,
      doorW,
      doorH,
      doorMat,
      isDouble: false,
      wx,
      baseY,
      wz,
      rotY,
      label: addressLabel
    });

    if (!hasFloor2) {
      // Single-storey flat ceiling slab
      const ceilGeo = new THREE.BoxGeometry(w, 0.24, d);
      this._disposables.push(ceilGeo);
      const ceil = new THREE.Mesh(ceilGeo, this.sharedMaterials.interiorWall);
      ceil.position.set(cx, floorH - 0.12, cz);
      ceil.receiveShadow = true;
      group.add(ceil);
    } else {
      // Multi-floor house: Floor 2 slab with open stairwell cutout + walkable staircase + Floor 2 room
      const slabT = 0.24;
      const slabMinY = floorH - slabT;
      const stairW = 1.24;
      const treadD = 0.34;
      const numSteps = 13;
      const stairStartY = 0.24;
      const stairEndY = floorH;
      const stepRise = (stairEndY - stairStartY) / numSteps; // ~0.224m <= 0.24m
      const stairRun = numSteps * treadD; // 4.42m
      const stairZ = -1.15;
      const xStart = cx - 1.85;
      const xTop = xStart + stairRun;

      const holeMinX = xStart - 0.25;
      const holeMaxX = xTop;
      const holeMinZ = stairZ - stairW * 0.5 - 0.08;
      const holeMaxZ = stairZ + stairW * 0.5 + 0.08;

      const addSlabRect = (minX, maxX, minZ, maxZ) => {
        const sw = maxX - minX;
        const sd = maxZ - minZ;
        if (sw <= 0.05 || sd <= 0.05) return;
        const scx = (minX + maxX) * 0.5;
        const scz = (minZ + maxZ) * 0.5;
        const sGeo = new THREE.BoxGeometry(sw, slabT, sd);
        this._disposables.push(sGeo);
        const sMesh = new THREE.Mesh(sGeo, [
          this.sharedMaterials.interiorWall,
          this.sharedMaterials.interiorWall,
          this.sharedMaterials.hardwood,
          this.sharedMaterials.interiorWall,
          this.sharedMaterials.interiorWall,
          this.sharedMaterials.interiorWall
        ]);
        sMesh.position.set(scx, slabMinY + slabT * 0.5, scz);
        sMesh.receiveShadow = true;
        group.add(sMesh);
        this._addRotatedCollider(wx, baseY, wz, rotY, scx, slabMinY, scz, sw, slabT, sd, {
          tag: 'floor2-slab',
          steppable: true
        });
      };

      const minHouseX = cx - w * 0.5;
      const maxHouseX = cx + w * 0.5;
      const minHouseZ = -d * 0.5;
      const maxHouseZ = d * 0.5;

      // 4 slabs surrounding the open stairwell hole [holeMinX..holeMaxX] x [holeMinZ..holeMaxZ]
      addSlabRect(minHouseX, holeMinX, minHouseZ, maxHouseZ);
      addSlabRect(holeMaxX, maxHouseX, minHouseZ, maxHouseZ);
      addSlabRect(holeMinX, holeMaxX, holeMaxZ, maxHouseZ);
      addSlabRect(holeMinX, holeMaxX, minHouseZ, holeMinZ);

      // Steppable staircase treads (stepRise ~0.224m, treadD = 0.34m, width = 1.24m)
      // plus light-toned step nosings so descending Floor 2 -> Floor 1 is clearly legible
      const nosingGeo = new THREE.BoxGeometry(0.055, 0.014, stairW - 0.04);
      const landingTrimGeo = new THREE.BoxGeometry(0.08, 0.014, holeMaxZ - holeMinZ);
      this._disposables.push(nosingGeo, landingTrimGeo);
      const landingTrim = new THREE.Mesh(landingTrimGeo, this.sharedMaterials.hardwood);
      landingTrim.position.set(xTop + 0.04, floorH + 0.002, stairZ);
      interiorProps.add(landingTrim);

      for (let i = 0; i < numSteps; i++) {
        const stepTop = stairStartY + (i + 1) * stepRise;
        const stepThick = Math.min(0.28, stepTop - stairStartY);
        const stepMinY = stepTop - stepThick;
        const sx = xStart + (i + 0.5) * treadD;

        const treadGeo = new THREE.BoxGeometry(treadD + 0.02, stepThick, stairW);
        this._disposables.push(treadGeo);
        const tread = new THREE.Mesh(treadGeo, this.sharedMaterials.woodDark);
        tread.position.set(sx, stepMinY + stepThick * 0.5, stairZ);
        tread.castShadow = true;
        tread.receiveShadow = true;
        const nosing = new THREE.Mesh(nosingGeo, this.sharedMaterials.hardwood);
        nosing.position.set(sx - treadD * 0.5 + 0.03, stepTop - 0.005, stairZ);
        interiorProps.add(tread, nosing);

        this._addRotatedCollider(wx, baseY, wz, rotY, sx, stepMinY, stairZ, treadD + 0.02, stepThick, stairW, {
          tag: 'stair-tread',
          steppable: true
        });
      }

      // Staircase side handrails & newel posts (placed cleanly outside the 1.24m clear tread path)
      const slopeLen = Math.hypot(stairRun, stairEndY - stairStartY);
      const slopeAngle = Math.atan2(stairEndY - stairStartY, stairRun);
      const handrailBarGeo = new THREE.BoxGeometry(slopeLen + 0.06, 0.055, 0.055);
      const postGeo = new THREE.BoxGeometry(0.065, 0.92, 0.065);
      this._disposables.push(handrailBarGeo, postGeo);

      for (const sideSign of [-1, 1]) {
        const rz = stairZ + sideSign * (stairW * 0.5 + 0.045);
        const railBar = new THREE.Mesh(handrailBarGeo, this.sharedMaterials.woodDark);
        railBar.position.set((xStart + xTop) * 0.5, (stairStartY + stairEndY) * 0.5 + 0.86, rz);
        railBar.rotation.z = slopeAngle;
        const botPost = new THREE.Mesh(postGeo, this.sharedMaterials.woodDark);
        botPost.position.set(xStart + 0.06, stairStartY + 0.46, rz);
        const topPost = new THREE.Mesh(postGeo, this.sharedMaterials.woodDark);
        topPost.position.set(xTop - 0.06, stairEndY + 0.46, rz);
        interiorProps.add(railBar, botPost, topPost);
      }

      // Floor 2 stairwell safety banisters around the 3 non-landing sides (stopping short of xTop for unobstructed turn)
      const railH = 0.9;
      const addBalustrade = (bx, bz, bw, bd) => {
        const rGeo = new THREE.BoxGeometry(bw, 0.06, bd);
        const pGeo = new THREE.BoxGeometry(0.06, railH, 0.06);
        this._disposables.push(rGeo, pGeo);
        const topRail = new THREE.Mesh(rGeo, this.sharedMaterials.woodDark);
        topRail.position.set(bx, floorH + railH, bz);
        interiorProps.add(topRail);

        const steps = Math.max(2, Math.round(Math.max(bw, bd) / 0.65));
        for (let k = 0; k <= steps; k++) {
          const t = k / steps - 0.5;
          const post = new THREE.Mesh(pGeo, this.sharedMaterials.woodDark);
          post.position.set(
            bx + (bw > bd ? t * (bw - 0.08) : 0),
            floorH + railH * 0.5,
            bz + (bd >= bw ? t * (bd - 0.08) : 0)
          );
          interiorProps.add(post);
        }

        this._addRotatedCollider(wx, baseY, wz, rotY, bx, floorH, bz, bw + 0.03, railH + 0.1, bd + 0.03, {
          tag: 'stair-rail',
          steppable: false
        });
      };

      const railEndX = holeMaxX - 0.08;
      const holeLen = railEndX - holeMinX;
      addBalustrade((holeMinX + railEndX) * 0.5, holeMaxZ + 0.04, holeLen, 0.07);
      addBalustrade((holeMinX + railEndX) * 0.5, holeMinZ - 0.04, holeLen, 0.07);
      addBalustrade(holeMinX - 0.04, stairZ, 0.07, holeMaxZ - holeMinZ + 0.12);

      // Warm stairwell ceiling lamp so descending steps are bright and easy to read from Floor 2
      const stairLampGeo = new THREE.BoxGeometry(0.95, 0.05, 0.65);
      this._disposables.push(stairLampGeo);
      const stairLamp = new THREE.Mesh(stairLampGeo, this.sharedMaterials.porchGlow);
      stairLamp.position.set((xStart + xTop) * 0.5, stories === 2 ? bodyH - 0.23 : floorH + 2.38, stairZ);
      interiorProps.add(stairLamp);

      // Upper floor exterior walls + ceiling
      if (stories === 2) {
        const upperH = bodyH - floorH;
        addWall(cx, floorH + upperH * 0.5, -d * 0.5 + wallT * 0.5, w, upperH, wallT, 4);
        addWall(cx, floorH + upperH * 0.5, d * 0.5 - wallT * 0.5, w, upperH, wallT, 5);
        addWall(cx - w * 0.5 + wallT * 0.5, floorH + upperH * 0.5, 0, wallT, upperH, d, 0);
        addWall(cx + w * 0.5 - wallT * 0.5, floorH + upperH * 0.5, 0, wallT, upperH, d, 1);

        const ceil2Geo = new THREE.BoxGeometry(w - 0.2, 0.2, d - 0.2);
        this._disposables.push(ceil2Geo);
        const ceil2 = new THREE.Mesh(ceil2Geo, this.sharedMaterials.interiorWall);
        ceil2.position.set(cx, bodyH - 0.1, cz);
        group.add(ceil2);
      } else {
        // 1.5-storey Cape Cod loft: interior gable walls + vaulted attic ceiling + eave knee-wall colliders
        const loftColH = 2.45;
        const eaveDepth = Math.max(0.5, d * 0.5 - 2.05);
        this._addRotatedCollider(wx, baseY, wz, rotY, cx, floorH, -d * 0.5 + eaveDepth * 0.5, w, loftColH, eaveDepth, {
          tag: 'building-wall',
          steppable: false
        });
        this._addRotatedCollider(wx, baseY, wz, rotY, cx, floorH, d * 0.5 - eaveDepth * 0.5, w, loftColH, eaveDepth, {
          tag: 'building-wall',
          steppable: false
        });
        this._addRotatedCollider(wx, baseY, wz, rotY, cx - w * 0.5 + wallT * 0.5, floorH, 0, wallT, loftColH, d, {
          tag: 'building-wall',
          steppable: false
        });
        this._addRotatedCollider(wx, baseY, wz, rotY, cx + w * 0.5 - wallT * 0.5, floorH, 0, wallT, loftColH, d, {
          tag: 'building-wall',
          steppable: false
        });

        // Finished interior loft ceiling & end walls under roof
        const loftCeilGeo = new THREE.BoxGeometry(w - 0.4, 0.14, 4.3);
        const loftGableGeo = new THREE.BoxGeometry(0.16, 2.5, 4.4);
        this._disposables.push(loftCeilGeo, loftGableGeo);
        const loftCeil = new THREE.Mesh(loftCeilGeo, this.sharedMaterials.interiorCeilDouble);
        loftCeil.position.set(cx, floorH + 2.48, 0);
        const loftWallL = new THREE.Mesh(loftGableGeo, this.sharedMaterials.interiorWall);
        loftWallL.position.set(cx - w * 0.5 + wallT, floorH + 1.25, 0);
        const loftWallR = new THREE.Mesh(loftGableGeo, this.sharedMaterials.interiorWall);
        loftWallR.position.set(cx + w * 0.5 - wallT, floorH + 1.25, 0);
        interiorProps.add(loftCeil, loftWallL, loftWallR);
      }

      // Floor 2 Furnishings: area rug, bed, desk & chair, partial hallway divider, warm ceiling lamp
      const rug2Geo = new THREE.BoxGeometry(2.6, 0.008, 1.8);
      const bedFrameGeo = new THREE.BoxGeometry(1.45, 0.28, 2.0);
      const mattressGeo = new THREE.BoxGeometry(1.36, 0.22, 1.9);
      const pillowGeo = new THREE.BoxGeometry(0.88, 0.12, 0.36);
      const blanketGeo = new THREE.BoxGeometry(1.38, 0.08, 1.28);
      const deskGeo = new THREE.BoxGeometry(1.4, 0.76, 0.72);
      const chairGeo = new THREE.BoxGeometry(0.48, 0.46, 0.48);
      const partGeo = new THREE.BoxGeometry(0.18, 2.4, 1.8);
      const lamp2Geo = new THREE.BoxGeometry(1.2, 0.06, 1.2);
      this._disposables.push(
        rug2Geo,
        bedFrameGeo,
        mattressGeo,
        pillowGeo,
        blanketGeo,
        deskGeo,
        chairGeo,
        partGeo,
        lamp2Geo
      );

      const bedZ = stories === 2 ? 1.75 : 0.95;
      const bedX = cx - w * 0.5 + 1.35;

      const rug2 = new THREE.Mesh(rug2Geo, this.sharedMaterials.rugWarm);
      rug2.position.set(cx - 0.5, floorH + 0.004, bedZ - 0.2);

      const bedFrame = new THREE.Mesh(bedFrameGeo, this.sharedMaterials.woodDark);
      bedFrame.position.set(bedX, floorH + 0.14, bedZ);
      const mattress = new THREE.Mesh(mattressGeo, this.sharedMaterials.bedding);
      mattress.position.set(bedX, floorH + 0.36, bedZ);
      const pillow = new THREE.Mesh(pillowGeo, this.sharedMaterials.trim);
      pillow.position.set(bedX, floorH + 0.51, bedZ + 0.68);
      const blanket = new THREE.Mesh(blanketGeo, this.sharedMaterials.blanket);
      blanket.position.set(bedX, floorH + 0.46, bedZ - 0.26);
      this._addRotatedCollider(wx, baseY, wz, rotY, bedX, floorH, bedZ, 1.48, 0.7, 2.02, {
        tag: 'furniture',
        steppable: false
      });

      const deskX = cx + 1.1;
      const deskZ = stories === 2 ? 2.1 : 1.35;
      const desk = new THREE.Mesh(deskGeo, this.sharedMaterials.woodDark);
      desk.position.set(deskX, floorH + 0.38, deskZ);
      const chair = new THREE.Mesh(chairGeo, this.sharedMaterials.sofa);
      chair.position.set(deskX, floorH + 0.23, deskZ - 0.62);
      this._addRotatedCollider(wx, baseY, wz, rotY, deskX, floorH, deskZ, 1.42, 0.8, 0.74, {
        tag: 'furniture',
        steppable: false
      });

      const lamp2 = new THREE.Mesh(lamp2Geo, this.sharedMaterials.porchGlow);
      lamp2.position.set(cx, stories === 2 ? bodyH - 0.23 : floorH + 2.38, 0.55);

      if (stories === 2) {
        const partWall = new THREE.Mesh(partGeo, this.sharedMaterials.interiorWall);
        partWall.position.set(cx + 0.05, floorH + 1.2, 2.6);
        interiorProps.add(partWall);
        this._addRotatedCollider(wx, baseY, wz, rotY, cx + 0.05, floorH, 2.6, 0.2, 2.4, 1.8, {
          tag: 'interior-wall',
          steppable: false
        });
      }

      interiorProps.add(rug2, bedFrame, mattress, pillow, blanket, desk, chair, lamp2);
    }

    // Floor 1 Furnishings (kept clear of front door swing & staircase entry)
    const rugGeo = new THREE.BoxGeometry(3.0, 0.02, 2.1);
    const sofaGeo = new THREE.BoxGeometry(0.9, 0.78, 2.2);
    const tableGeo = new THREE.BoxGeometry(0.7, 0.44, 1.25);
    const counterGeo = new THREE.BoxGeometry(2.8, 0.94, 0.84);
    const lampGeo = new THREE.BoxGeometry(1.4, 0.06, 1.4);
    this._disposables.push(rugGeo, sofaGeo, tableGeo, counterGeo, lampGeo);

    const sofaX = cx + w * 0.5 - wallT - 0.52;
    const livingZ = 1.45;
    const rug = new THREE.Mesh(rugGeo, this.sharedMaterials.rug);
    rug.position.set(cx + 2.0, 0.25, livingZ);
    const sofa = new THREE.Mesh(sofaGeo, this.sharedMaterials.sofa);
    sofa.position.set(sofaX, 0.24 + 0.39, livingZ);
    sofa.castShadow = true;
    const table = new THREE.Mesh(tableGeo, this.sharedMaterials.hardwood);
    table.position.set(cx + 1.85, 0.24 + 0.22, livingZ);
    this._addRotatedCollider(wx, baseY, wz, rotY, sofaX, 0.24, livingZ, 0.92, 0.8, 2.22, {
      tag: 'furniture',
      steppable: false
    });

    const counterZ = -d * 0.5 + wallT + 0.45;
    const counterX = cx - 1.5;
    const counter = new THREE.Mesh(counterGeo, this.sharedMaterials.trim);
    counter.position.set(counterX, 0.24 + 0.47, counterZ);
    counter.castShadow = true;
    const ceilLight = new THREE.Mesh(lampGeo, this.sharedMaterials.porchGlow);
    ceilLight.position.set(cx, floorH - 0.27, 1.35);
    interiorProps.add(rug, sofa, table, counter, ceilLight);

    // Kitchen counter collider & refreshment interactable
    this._addRotatedCollider(wx, baseY, wz, rotY, counterX, 0.24, counterZ, 2.8, 0.94, 0.84, {
      tag: 'furniture',
      steppable: false
    });

    const interactWorld = new THREE.Vector3(counterX, 1.0, counterZ + 0.95)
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

    // Zone detection inside house (covers both Floor 1 & Floor 2)
    const minWorld = new THREE.Vector3(cx - w * 0.46, 0, -d * 0.46)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY)
      .add(new THREE.Vector3(wx, baseY, wz));
    const zoneTop = hasFloor2 ? Math.max(bodyH, floorH + 2.6) : floorH;
    const maxWorld = new THREE.Vector3(cx + w * 0.46, zoneTop, d * 0.46)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY)
      .add(new THREE.Vector3(wx, baseY, wz));
    this.collisionSystem.addZone(
      Math.min(minWorld.x, maxWorld.x),
      baseY - 0.1,
      Math.min(minWorld.z, maxWorld.z),
      Math.max(minWorld.x, maxWorld.x),
      baseY + zoneTop + 0.4,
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
    return this.collisionSystem.colliders[this.collisionSystem.colliders.length - 1];
  }

  /**
   * Builds the neighborhood Oakwood Corner Market & Cafe as a walk-in interior
   * with closed interactive double storefront doors, grocery aisles, checkout counter,
   * and `'INSIDE · OAKWOOD MARKET'` zone detection.
   */
  createCornerMarket(x = 0, z = -66.5) {
    const baseY = 0.12;
    const w = 11.0;
    const d = 7.2;
    const h = 4.1;
    const wallT = 0.36;
    const doorW = 2.1;
    const doorH = 2.55;
    const group = new THREE.Group();
    group.position.set(x, baseY, z);

    const creamMat = new THREE.MeshStandardMaterial({ color: 0xebe3d2, roughness: 0.78 });
    const awningMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.65 });
    const roofTex = this._getShingleTexture('#3d424b');
    const roofMat = new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.88 });
    const doorFrameMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.45, metalness: 0.35 });
    this._disposables.push(creamMat, awningMat, roofMat, doorFrameMat);

    // Concrete plaza apron connecting storefront to Cedar St North sidewalk (-59.1)
    const patioGeo = new THREE.BoxGeometry(w + 2.6, 0.04, 4.6);
    this._disposables.push(patioGeo);
    const patio = new THREE.Mesh(patioGeo, this.sharedMaterials.porchConcrete);
    patio.position.set(0, 0.02, d * 0.5 + 1.9);
    patio.receiveShadow = true;
    group.add(patio);

    // Walkable interior tiled floor
    const floorGeo = new THREE.BoxGeometry(w - 0.2, 0.16, d - 0.2);
    this._disposables.push(floorGeo);
    const floor = new THREE.Mesh(floorGeo, this.sharedMaterials.marketTile);
    floor.position.set(0, 0.08, 0);
    floor.receiveShadow = true;
    group.add(floor);
    this.collisionSystem.addBoxCollider(x - w * 0.5, baseY, z - d * 0.5, x + w * 0.5, baseY + 0.16, z + d * 0.5, {
      tag: 'interior-floor',
      steppable: true
    });

    // Hollow Market walls (exterior cream, interior plaster)
    const addMarketWall = (lx, ly, lz, lw, lh, ld, interiorFaceIdx) => {
      const wg = new THREE.BoxGeometry(lw, lh, ld);
      this._disposables.push(wg);
      const wm = new THREE.Mesh(wg, this._makeWallMaterials(creamMat, interiorFaceIdx));
      wm.position.set(lx, ly, lz);
      wm.castShadow = true;
      wm.receiveShadow = true;
      group.add(wm);
      this.collisionSystem.addBoxCollider(
        x + lx - lw * 0.5,
        baseY + ly - lh * 0.5,
        z + lz - ld * 0.5,
        x + lx + lw * 0.5,
        baseY + ly + lh * 0.5,
        z + lz + ld * 0.5,
        { tag: 'building-wall', steppable: false }
      );
    };

    addMarketWall(0, h * 0.5, -d * 0.5 + wallT * 0.5, w, h, wallT, 4);
    addMarketWall(-w * 0.5 + wallT * 0.5, h * 0.5, 0, wallT, h, d, 0);
    addMarketWall(w * 0.5 - wallT * 0.5, h * 0.5, 0, wallT, h, d, 1);

    const segW = (w - doorW) * 0.5;
    addMarketWall(-w * 0.5 + segW * 0.5, h * 0.5, d * 0.5 - wallT * 0.5, segW, h, wallT, 5);
    addMarketWall(w * 0.5 - segW * 0.5, h * 0.5, d * 0.5 - wallT * 0.5, segW, h, wallT, 5);
    addMarketWall(0, doorH + (h - doorH) * 0.5, d * 0.5 - wallT * 0.5, doorW, h - doorH, wallT, 5);

    // Exterior lower brick skirt (split around doorway)
    const backBrickGeo = new THREE.BoxGeometry(w + 0.08, 1.15, 0.08);
    const sideBrickGeo = new THREE.BoxGeometry(0.08, 1.15, d + 0.08);
    const frontBrickGeo = new THREE.BoxGeometry(segW + 0.04, 1.15, 0.08);
    this._disposables.push(backBrickGeo, sideBrickGeo, frontBrickGeo);

    const brBack = new THREE.Mesh(backBrickGeo, this.sharedMaterials.brick);
    brBack.position.set(0, 0.58, -d * 0.5 - 0.01);
    const brL = new THREE.Mesh(sideBrickGeo, this.sharedMaterials.brick);
    brL.position.set(-w * 0.5 - 0.01, 0.58, 0);
    const brR = new THREE.Mesh(sideBrickGeo, this.sharedMaterials.brick);
    brR.position.set(w * 0.5 + 0.01, 0.58, 0);
    const brFL = new THREE.Mesh(frontBrickGeo, this.sharedMaterials.brick);
    brFL.position.set(-w * 0.5 + segW * 0.5 - 0.01, 0.58, d * 0.5 + 0.01);
    const brFR = new THREE.Mesh(frontBrickGeo, this.sharedMaterials.brick);
    brFR.position.set(w * 0.5 - segW * 0.5 + 0.01, 0.58, d * 0.5 + 0.01);
    group.add(brBack, brL, brR, brFL, brFR);

    // Interior ceiling + parapet roof
    const ceilGeo = new THREE.BoxGeometry(w - 0.1, 0.18, d - 0.1);
    const parapetGeo = new THREE.BoxGeometry(w + 0.35, 0.45, d + 0.35);
    this._disposables.push(ceilGeo, parapetGeo);
    const ceil = new THREE.Mesh(ceilGeo, this.sharedMaterials.interiorWall);
    ceil.position.y = h - 0.09;
    const roof = new THREE.Mesh(parapetGeo, roofMat);
    roof.position.y = h + 0.22;
    roof.castShadow = true;
    group.add(ceil, roof);

    // Closed interactive double storefront door
    this._createInteractiveDoor({
      group,
      cx: 0,
      cz: d * 0.5 - wallT * 0.5,
      floorTopY: 0.16,
      wallT,
      doorW,
      doorH,
      doorMat: doorFrameMat,
      isDouble: true,
      wx: x,
      baseY,
      wz: z,
      rotY: 0,
      label: 'OAKWOOD MARKET'
    });

    // Angled shopfront awning (+Z facing Cedar St)
    const awningGeo = new THREE.BoxGeometry(w - 0.8, 0.14, 1.85);
    this._disposables.push(awningGeo);
    const awning = new THREE.Mesh(awningGeo, awningMat);
    awning.position.set(0, 2.75, d * 0.5 + 0.82);
    awning.rotation.x = 0.22;
    awning.castShadow = true;
    group.add(awning);

    // Storefront glass windows flanking entrance
    const winGeo = new THREE.BoxGeometry(2.7, 1.85, 0.08);
    this._disposables.push(winGeo);
    for (const wxPos of [-3.3, 3.3]) {
      const win = new THREE.Mesh(winGeo, this.sharedMaterials.glass);
      win.position.set(wxPos, 1.55, d * 0.5 + 0.02);
      group.add(win);
    }

    // Market Interior Furnishings: beverage cooler, checkout counter, grocery aisles, ceiling lights
    const coolerGeo = new THREE.BoxGeometry(4.8, 2.1, 0.72);
    const counterGeo = new THREE.BoxGeometry(2.8, 0.98, 0.82);
    const regGeo = new THREE.BoxGeometry(0.42, 0.32, 0.36);
    const shelfGeo = new THREE.BoxGeometry(0.72, 1.44, 2.4);
    const itemGeo = new THREE.BoxGeometry(0.28, 0.22, 0.28);
    const lightGeo = new THREE.BoxGeometry(2.4, 0.06, 0.55);
    this._disposables.push(coolerGeo, counterGeo, regGeo, shelfGeo, itemGeo, lightGeo);

    const cooler = new THREE.Mesh(coolerGeo, this.sharedMaterials.marketCooler);
    cooler.position.set(-2.0, 0.16 + 1.05, -d * 0.5 + wallT + 0.38);
    this.collisionSystem.addBoxCollider(
      x - 4.4,
      baseY + 0.16,
      z - d * 0.5 + wallT,
      x + 0.4,
      baseY + 2.26,
      z - d * 0.5 + wallT + 0.74,
      { tag: 'furniture', steppable: false }
    );

    const counter = new THREE.Mesh(counterGeo, this.sharedMaterials.marketAccent);
    counter.position.set(3.2, 0.16 + 0.49, -0.8);
    const register = new THREE.Mesh(regGeo, doorFrameMat);
    register.position.set(3.2, 0.16 + 0.98 + 0.16, -0.8);
    this.collisionSystem.addBoxCollider(
      x + 1.8,
      baseY + 0.16,
      z - 1.22,
      x + 4.6,
      baseY + 1.2,
      z - 0.38,
      { tag: 'furniture', steppable: false }
    );

    const itemMats = [
      this.sharedMaterials.produceRed,
      this.sharedMaterials.produceGold,
      this.sharedMaterials.produceBlue
    ];
    for (const sx of [-3.2, -1.1]) {
      const shelf = new THREE.Mesh(shelfGeo, this.sharedMaterials.marketShelf);
      shelf.position.set(sx, 0.16 + 0.72, -0.3);
      group.add(shelf);
      this.collisionSystem.addBoxCollider(
        x + sx - 0.36,
        baseY + 0.16,
        z - 1.5,
        x + sx + 0.36,
        baseY + 1.6,
        z + 0.9,
        { tag: 'furniture', steppable: false }
      );
      for (let k = 0; k < 3; k++) {
        const box = new THREE.Mesh(itemGeo, itemMats[(k + (sx < -2 ? 0 : 1)) % itemMats.length]);
        box.position.set(sx, 0.16 + 1.55, -1.0 + k * 0.7);
        group.add(box);
      }
    }

    for (const lx of [-2.4, 2.4]) {
      const cLight = new THREE.Mesh(lightGeo, this.sharedMaterials.porchGlow);
      cLight.position.set(lx, h - 0.22, 0);
      group.add(cLight);
    }
    group.add(cooler, counter, register);

    // Storefront Canvas Signboard
    const signCanvas = document.createElement('canvas');
    signCanvas.width = 512;
    signCanvas.height = 96;
    const sctx = signCanvas.getContext('2d');
    sctx.fillStyle = '#14532d';
    sctx.fillRect(0, 0, 512, 96);
    sctx.strokeStyle = '#fde68a';
    sctx.lineWidth = 4;
    sctx.strokeRect(5, 5, 502, 86);
    sctx.fillStyle = '#ffffff';
    sctx.font = 'bold 34px Segoe UI, sans-serif';
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';
    sctx.fillText('OAKWOOD MARKET & CAFE', 256, 48);
    const signTex = new THREE.CanvasTexture(signCanvas);
    signTex.colorSpace = THREE.SRGBColorSpace;
    const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45 });
    const signGeo = new THREE.BoxGeometry(6.8, 0.95, 0.12);
    this._disposables.push(signTex, signMat, signGeo);
    const sign = new THREE.Mesh(signGeo, signMat);
    sign.position.set(0, 3.55, d * 0.5 + 0.1);
    group.add(sign);

    this.scene.add(group);
    this.collisionSystem.addOcclusionMesh(group);
    this.collisionSystem.addMinimapRect(x, z, w, d, 'building');

    // Interior zone registered first so inside reads 'INSIDE · OAKWOOD MARKET', outside apron reads 'OAKWOOD MARKET'
    this.collisionSystem.addZone(
      x - w * 0.46,
      baseY - 0.1,
      z - d * 0.46,
      x + w * 0.46,
      baseY + h + 0.4,
      z + d * 0.46,
      'INSIDE · OAKWOOD MARKET'
    );
    this.collisionSystem.addZone(
      x - w * 0.65,
      0,
      z + d * 0.5,
      x + w * 0.65,
      4.5,
      z + d * 0.5 + 5.0,
      'OAKWOOD MARKET'
    );

    return {
      frontPos: new THREE.Vector3(x, baseY + 0.04, z + d * 0.5 + 2.3),
      keeperPos: new THREE.Vector3(x + 1.6, baseY + 0.04, z + d * 0.5 + 1.7)
    };
  }

  /**
   * Builds Oakwood Community Park & Gathering Gazebo on Willow Ln South block.
   */
  createCommunityPark(x = 0, z = 66.2) {
    const baseY = 0.12;
    const plazaW = 12.0;
    const plazaD = 8.4;
    const group = new THREE.Group();
    group.position.set(x, baseY, z);

    const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c5436, roughness: 0.82 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xc2bcb0, roughness: 0.86 });
    const roofTex = this._getShingleTexture('#5c4638');
    const roofMat = new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.88 });
    this._disposables.push(woodMat, stoneMat, roofMat);

    // Paved gathering plaza
    const plazaGeo = new THREE.BoxGeometry(plazaW, 0.04, plazaD);
    const walkwayGeo = new THREE.BoxGeometry(3.2, 0.03, 3.6);
    this._disposables.push(plazaGeo, walkwayGeo);
    const plaza = new THREE.Mesh(plazaGeo, stoneMat);
    plaza.position.y = 0.02;
    plaza.receiveShadow = true;
    const walkway = new THREE.Mesh(walkwayGeo, this.sharedMaterials.porchConcrete);
    walkway.position.set(0, 0.015, -plazaD * 0.5 - 1.5);
    walkway.receiveShadow = true;
    group.add(plaza, walkway);

    // Timber gathering gazebo pavilion
    const postGeo = new THREE.BoxGeometry(0.2, 2.8, 0.2);
    const gazeboRoofGeo = new THREE.ConeGeometry(3.6, 1.55, 4);
    const lanternGeo = new THREE.SphereGeometry(0.18, 8, 8);
    this._disposables.push(postGeo, gazeboRoofGeo, lanternGeo);

    for (const px of [-1.9, 1.9]) {
      for (const pz of [-1.9, 1.9]) {
        const post = new THREE.Mesh(postGeo, woodMat);
        post.position.set(px, 1.4, pz);
        post.castShadow = true;
        group.add(post);
        this.collisionSystem.addBoxCollider(
          x + px - 0.15,
          baseY,
          z + pz - 0.15,
          x + px + 0.15,
          baseY + 2.8,
          z + pz + 0.15,
          { tag: 'park-post', steppable: false }
        );
      }
    }

    const gRoof = new THREE.Mesh(gazeboRoofGeo, roofMat);
    gRoof.position.y = 3.5;
    gRoof.rotation.y = Math.PI / 4;
    gRoof.castShadow = true;
    const lantern = new THREE.Mesh(lanternGeo, this.sharedMaterials.porchGlow);
    lantern.position.y = 2.65;
    group.add(gRoof, lantern);

    // Picnic gathering tables flanking gazebo
    const tableTopGeo = new THREE.BoxGeometry(2.0, 0.08, 1.1);
    const tableLegGeo = new THREE.BoxGeometry(1.7, 0.68, 0.75);
    this._disposables.push(tableTopGeo, tableLegGeo);
    for (const tx of [-4.2, 4.2]) {
      const tTop = new THREE.Mesh(tableTopGeo, woodMat);
      tTop.position.set(tx, 0.74, 0.2);
      tTop.castShadow = true;
      const tBase = new THREE.Mesh(tableLegGeo, this.sharedMaterials.trim);
      tBase.position.set(tx, 0.36, 0.2);
      group.add(tTop, tBase);
      this.collisionSystem.addBoxCollider(
        x + tx - 1.05,
        baseY,
        z + 0.2 - 0.6,
        x + tx + 1.05,
        baseY + 0.85,
        z + 0.2 + 0.6,
        { tag: 'picnic-table', steppable: false }
      );
    }

    this.scene.add(group);
    this.collisionSystem.addZone(
      x - plazaW * 0.55,
      0,
      z - plazaD * 0.75,
      x + plazaW * 0.55,
      4.5,
      z + plazaD * 0.55,
      'OAKWOOD COMMUNITY PARK'
    );

    return {
      centerPos: new THREE.Vector3(x, baseY + 0.04, z),
      entrancePos: new THREE.Vector3(x, baseY + 0.04, z - plazaD * 0.5 - 1.0)
    };
  }

  update(dt = 0.016) {
    const step = 1 - Math.exp(-10 * Math.min(0.1, dt));
    for (let i = 0; i < this.doors.length; i++) {
      const d = this.doors[i];
      const target = d.isOpen ? d.openAngle : d.closedAngle;
      if (Math.abs(d.currentAngle - target) > 0.001) {
        d.currentAngle += (target - d.currentAngle) * step;
        if (Math.abs(d.currentAngle - target) <= 0.002) {
          d.currentAngle = target;
        }
        d.pivot.rotation.y = d.currentAngle;
        if (d.rightPivot) {
          d.rightPivot.rotation.y = -d.currentAngle;
        }
      }
    }
  }

  setLodLevel(lodLevel) {
    const dist = lodLevel === 'low' ? 24 : lodLevel === 'medium' ? 40 : 62;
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
    this.doors.length = 0;
  }
}
