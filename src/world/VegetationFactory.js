import * as THREE from 'three';

/**
 * Generates realistic suburban vegetation using InstancedMesh:
 * tall multi-branch mature trees with alpha-tested leafy spray clusters (casting
 * dappled leaf shadows), leafy bushes, manicured hedges, garden flowers, and grass tufts.
 */
export class VegetationFactory {
  constructor(scene, collisionSystem, isMobile = false) {
    this.scene = scene;
    this.collisionSystem = collisionSystem;
    this.isMobile = isMobile;

    this._foliageMatrices = [];
    this._foliageColors = [];
    this._bushMatrices = [];
    this._bushColors = [];
    this._grassMatrices = [];
    this._grassColors = [];
    this._flowerMatrices = [];
    this._flowerColors = [];

    this._foliageMesh = null;
    this._bushMesh = null;
    this._grassMesh = null;
    this._flowerMesh = null;
    this._maxGrassCount = 0;
    this._maxFlowerCount = 0;

    this._disposables = [];
    this._dummy = new THREE.Object3D();
    this._color = new THREE.Color();

    this._materials = this._createMaterials();
    this._trunkGroup = new THREE.Group();
    this.scene.add(this._trunkGroup);
  }

  _createMaterials() {
    // Organic bark texture
    const barkCanvas = document.createElement('canvas');
    barkCanvas.width = 128;
    barkCanvas.height = 256;
    const bctx = barkCanvas.getContext('2d');
    bctx.fillStyle = '#534133';
    bctx.fillRect(0, 0, 128, 256);
    for (let i = 0; i < 700; i++) {
      const x = Math.random() * 128;
      const y = Math.random() * 256;
      const w = 1 + Math.random() * 3;
      const h = 10 + Math.random() * 28;
      const shade = 48 + Math.floor(Math.random() * 44);
      bctx.fillStyle = `rgb(${shade + 12}, ${shade}, ${shade - 9})`;
      bctx.fillRect(x, y, w, h);
    }
    const barkTex = new THREE.CanvasTexture(barkCanvas);
    barkTex.wrapS = THREE.RepeatWrapping;
    barkTex.wrapT = THREE.RepeatWrapping;
    barkTex.colorSpace = THREE.SRGBColorSpace;

    // Alpha-tested leafy spray texture (natural oak/maple leaves with sky gaps for dappled shadows)
    const leafCanvas = document.createElement('canvas');
    leafCanvas.width = 256;
    leafCanvas.height = 256;
    const lctx = leafCanvas.getContext('2d');
    lctx.clearRect(0, 0, 256, 256);

    // Subtle inner twigs
    lctx.strokeStyle = '#3f3428';
    lctx.lineWidth = 3;
    for (let t = 0; t < 7; t++) {
      const ang = (t / 7) * Math.PI * 2 + 0.3;
      lctx.beginPath();
      lctx.moveTo(128, 128);
      lctx.lineTo(128 + Math.cos(ang) * 78, 128 + Math.sin(ang) * 78);
      lctx.stroke();
    }

    // Crisp cluster of individual leaves concentrated toward center, airy edges
    let seed = 4242;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    for (let i = 0; i < 240; i++) {
      const ang = rand() * Math.PI * 2;
      const dist = Math.pow(rand(), 0.68) * 102;
      const lx = 128 + Math.cos(ang) * dist;
      const ly = 128 + Math.sin(ang) * dist;
      const rx = 10 + rand() * 11;
      const ry = 6 + rand() * 7;
      const rot = rand() * Math.PI;
      const g = 128 + Math.floor(rand() * 72);
      const r = Math.floor(g * (0.58 + rand() * 0.16));
      const b = Math.floor(g * (0.34 + rand() * 0.12));

      lctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
      lctx.beginPath();
      lctx.ellipse(lx, ly, rx, ry, rot, 0, Math.PI * 2);
      lctx.fill();
    }

    const leafSprayTex = new THREE.CanvasTexture(leafCanvas);
    leafSprayTex.colorSpace = THREE.SRGBColorSpace;
    leafSprayTex.anisotropy = 4;

    // Solid dense leaf surface for trimmed hedges
    const hedgeCanvas = document.createElement('canvas');
    hedgeCanvas.width = 128;
    hedgeCanvas.height = 128;
    const hctx = hedgeCanvas.getContext('2d');
    hctx.fillStyle = '#3c632d';
    hctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 380; i++) {
      const g = 88 + Math.floor(Math.random() * 58);
      hctx.fillStyle = `rgb(${Math.floor(g * 0.62)}, ${g}, ${Math.floor(g * 0.4)})`;
      hctx.beginPath();
      hctx.ellipse(
        Math.random() * 128,
        Math.random() * 128,
        5 + Math.random() * 6,
        3 + Math.random() * 4,
        Math.random() * Math.PI,
        0,
        Math.PI * 2
      );
      hctx.fill();
    }
    const hedgeTex = new THREE.CanvasTexture(hedgeCanvas);
    hedgeTex.wrapS = THREE.RepeatWrapping;
    hedgeTex.wrapT = THREE.RepeatWrapping;
    hedgeTex.colorSpace = THREE.SRGBColorSpace;

    const barkMat = new THREE.MeshStandardMaterial({
      map: barkTex,
      roughness: 0.92,
      metalness: 0.02
    });
    const birchBarkMat = new THREE.MeshStandardMaterial({
      color: 0xd6d3cd,
      roughness: 0.88
    });
    const foliageMat = new THREE.MeshStandardMaterial({
      map: leafSprayTex,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.84,
      metalness: 0.0
    });
    const foliageDepthMat = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: leafSprayTex,
      alphaTest: 0.42
    });
    const hedgeMat = new THREE.MeshStandardMaterial({
      map: hedgeTex,
      roughness: 0.88
    });
    const grassMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.88,
      side: THREE.DoubleSide
    });
    const flowerMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.68
    });
    const mulchMat = new THREE.MeshStandardMaterial({
      color: 0x3f2d21,
      roughness: 0.95
    });
    const stoneBorderMat = new THREE.MeshStandardMaterial({
      color: 0xa69f93,
      roughness: 0.85
    });

    this._disposables.push(
      barkTex,
      leafSprayTex,
      hedgeTex,
      barkMat,
      birchBarkMat,
      foliageMat,
      foliageDepthMat,
      hedgeMat,
      grassMat,
      flowerMat,
      mulchMat,
      stoneBorderMat
    );
    return {
      barkMat,
      birchBarkMat,
      foliageMat,
      foliageDepthMat,
      hedgeMat,
      grassMat,
      flowerMat,
      mulchMat,
      stoneBorderMat
    };
  }

  _createLeafSprayClusterGeometry() {
    // 4 intersecting angled leaf planes in 1 compact geometry (8 triangles total) for airy 3D volume
    const positions = [];
    const normals = [];
    const uvs = [];
    const indices = [];

    const cards = [
      { rotY: 0, rotX: 0.12, s: 1.0 },
      { rotY: Math.PI / 3, rotX: -0.15, s: 0.96 },
      { rotY: (2 * Math.PI) / 3, rotX: 0.14, s: 0.96 },
      { rotY: 0.4, rotX: Math.PI / 2 - 0.18, s: 0.92 }
    ];

    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const n = new THREE.Vector3();

    cards.forEach((card, idx) => {
      e.set(card.rotX, card.rotY, 0);
      q.setFromEuler(e);

      const hs = card.s;
      const quadVerts = [
        [-hs, -hs, 0],
        [hs, -hs, 0],
        [hs, hs, 0],
        [-hs, hs, 0]
      ];
      const quadUV = [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1]
      ];
      n.set(0, 0.35, 1).normalize().applyQuaternion(q);

      const base = idx * 4;
      for (let i = 0; i < 4; i++) {
        v.set(quadVerts[i][0], quadVerts[i][1], quadVerts[i][2]).applyQuaternion(q);
        positions.push(v.x, v.y, v.z);
        normals.push(n.x, n.y, n.z);
        uvs.push(quadUV[i][0], quadUV[i][1]);
      }
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    });

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    this._disposables.push(geo);
    return geo;
  }

  _createGrassBladeGeometry() {
    const positions = [];
    const normals = [];
    const blades = 3;
    for (let b = 0; b < blades; b++) {
      const ang = (b / blades) * Math.PI;
      const w = 0.06;
      const h = 0.24 + b * 0.04;
      const tilt = 0.07;
      const cx = Math.cos(ang) * w;
      const cz = Math.sin(ang) * w;
      const tx = Math.sin(ang) * tilt;
      const tz = -Math.cos(ang) * tilt;

      positions.push(-cx, 0, -cz, cx, 0, cz, tx, h, tz);
      normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    this._disposables.push(geo);
    return geo;
  }

  /**
   * Places a tall, realistic suburban tree with branched limbs and airy leaf-spray clusters.
   */
  addMatureTree(x, z, scale = 1.0, species = 'oak', baseY = 0.12) {
    const treeGroup = new THREE.Group();
    treeGroup.position.set(x, baseY, z);
    treeGroup.rotation.y = ((Math.abs(x * 13 + z * 7) % 100) / 100) * Math.PI * 2;

    const trunkH = (species === 'birch' ? 5.2 : 4.8) * scale;
    const trunkRBot = (species === 'birch' ? 0.19 : 0.34) * scale;
    const trunkRTop = trunkRBot * 0.52;
    const barkMat = species === 'birch' ? this._materials.birchBarkMat : this._materials.barkMat;

    const trunkGeo = new THREE.CylinderGeometry(trunkRTop, trunkRBot, trunkH, 8);
    this._disposables.push(trunkGeo);
    const trunk = new THREE.Mesh(trunkGeo, barkMat);
    trunk.position.y = trunkH * 0.5;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    treeGroup.add(trunk);

    const branchCount = species === 'birch' ? 5 : 6;
    const tipPositions = [];

    for (let i = 0; i < branchCount; i++) {
      const ang = (i / branchCount) * Math.PI * 2 + (i % 2) * 0.35;
      const tilt = 0.44 + (i % 3) * 0.14;
      const limbLen = (2.8 + (i % 2) * 0.65) * scale;

      const limbGeo = new THREE.CylinderGeometry(trunkRTop * 0.34, trunkRTop * 0.72, limbLen, 6);
      this._disposables.push(limbGeo);
      const limb = new THREE.Mesh(limbGeo, barkMat);

      const startY = trunkH * (0.64 + (i % 2) * 0.16);
      const dirX = Math.cos(ang) * Math.sin(tilt);
      const dirY = Math.cos(tilt);
      const dirZ = Math.sin(ang) * Math.sin(tilt);

      limb.position.set(dirX * limbLen * 0.48, startY + dirY * limbLen * 0.48, dirZ * limbLen * 0.48);
      limb.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(dirX, dirY, dirZ).normalize()
      );
      limb.castShadow = true;
      treeGroup.add(limb);

      const localTip = new THREE.Vector3(
        dirX * limbLen * 0.94,
        startY + dirY * limbLen * 0.94,
        dirZ * limbLen * 0.94
      );
      localTip.applyAxisAngle(new THREE.Vector3(0, 1, 0), treeGroup.rotation.y);
      tipPositions.push({ x: x + localTip.x, y: baseY + localTip.y, z: z + localTip.z });
    }

    tipPositions.push({ x, y: baseY + trunkH + 2.1 * scale, z });
    tipPositions.push({ x: x + 0.5 * scale, y: baseY + trunkH + 1.2 * scale, z: z - 0.5 * scale });
    this._trunkGroup.add(treeGroup);

    const palette =
      species === 'maple'
        ? [0x90b468, 0xa2c478, 0xb2ce82, 0x82a65c]
        : species === 'birch'
          ? [0xa4c678, 0xb6d486, 0xc0dc90, 0x8fb268]
          : [0x84aa60, 0x96bc6e, 0xa8ca7c, 0x769a54];

    let seed = Math.abs(Math.round(x * 37 + z * 53)) + 5;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    for (let t = 0; t < tipPositions.length; t++) {
      const tip = tipPositions[t];
      const clustersPerTip = t >= tipPositions.length - 2 ? 3 : 2;
      for (let c = 0; c < clustersPerTip; c++) {
        const ox = (nextRand() - 0.5) * 1.9 * scale;
        const oy = (nextRand() - 0.35) * 1.15 * scale;
        const oz = (nextRand() - 0.5) * 1.9 * scale;
        const s = (1.85 + nextRand() * 0.95) * scale;

        this._dummy.position.set(tip.x + ox, tip.y + oy, tip.z + oz);
        this._dummy.rotation.set((nextRand() - 0.5) * 0.35, nextRand() * Math.PI * 2, (nextRand() - 0.5) * 0.35);
        this._dummy.scale.set(s * 1.1, s * 0.88, s * 1.1);
        this._dummy.updateMatrix();
        this._foliageMatrices.push(this._dummy.matrix.clone());

        const hex = palette[Math.floor(nextRand() * palette.length)];
        this._color.setHex(hex);
        this._foliageColors.push(this._color.clone());
      }
    }

    this.collisionSystem.addBoxCollider(
      x - trunkRBot * 1.15,
      baseY,
      z - trunkRBot * 1.15,
      x + trunkRBot * 1.15,
      baseY + 3.4,
      z + trunkRBot * 1.15,
      { tag: 'tree', steppable: false }
    );
  }

  addBush(x, z, scale = 1.0, baseY = 0.12) {
    const palette = [0x769a54, 0x86aa62, 0x6a8d4a];
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2;
      const dist = 0.24 * scale;
      this._dummy.position.set(
        x + Math.cos(ang) * dist,
        baseY + (0.42 + i * 0.05) * scale,
        z + Math.sin(ang) * dist
      );
      this._dummy.rotation.set(0.1 * i, ang, 0);
      this._dummy.scale.set(0.68 * scale, 0.54 * scale, 0.68 * scale);
      this._dummy.updateMatrix();
      this._bushMatrices.push(this._dummy.matrix.clone());

      this._color.setHex(palette[(Math.abs(Math.round(x + z)) + i) % palette.length]);
      this._bushColors.push(this._color.clone());
    }

    this.collisionSystem.addBoxCollider(
      x - 0.55 * scale,
      baseY,
      z - 0.55 * scale,
      x + 0.55 * scale,
      baseY + 0.85 * scale,
      z + 0.55 * scale,
      { tag: 'bush', steppable: false }
    );
  }

  addHedgeRow(x1, z1, x2, z2, height = 0.98, thickness = 0.78) {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.4) return;

    const cx = (x1 + x2) * 0.5;
    const cz = (z1 + z2) * 0.5;
    const yaw = Math.atan2(dx, dz);

    const geo = new THREE.BoxGeometry(thickness, height, len);
    this._disposables.push(geo);

    const mesh = new THREE.Mesh(geo, this._materials.hedgeMat);
    mesh.position.set(cx, 0.12 + height / 2, cz);
    mesh.rotation.y = yaw;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this._trunkGroup.add(mesh);

    const isAlongX = Math.abs(dx) > Math.abs(dz);
    const hx = isAlongX ? len / 2 : thickness / 2;
    const hz = isAlongX ? thickness / 2 : len / 2;
    this.collisionSystem.addBoxCollider(cx - hx, 0.12, cz - hz, cx + hx, 0.12 + height, cz + hz, {
      tag: 'hedge',
      steppable: false
    });
  }

  addFlowerBed(cx, cz, width, depth, baseY = 0.12) {
    // Stone garden border framing the mulch bed
    const borderGeo = new THREE.BoxGeometry(width + 0.2, 0.08, depth + 0.2);
    const bedGeo = new THREE.BoxGeometry(width, 0.095, depth);
    this._disposables.push(borderGeo, bedGeo);

    const border = new THREE.Mesh(borderGeo, this._materials.stoneBorderMat);
    border.position.set(cx, baseY + 0.04, cz);
    border.receiveShadow = true;
    border.castShadow = true;

    const bed = new THREE.Mesh(bedGeo, this._materials.mulchMat);
    bed.position.set(cx, baseY + 0.048, cz);
    bed.receiveShadow = true;
    this._trunkGroup.add(border, bed);

    const flowerPalette = [0xe11d48, 0xfacc15, 0xc084fc, 0xfb923c, 0xf8fafc];
    const leafPalette = [0x6f944e, 0x7fa45c, 0x5c8240];
    const count = Math.max(9, Math.round(width * depth * 6));
    for (let i = 0; i < count; i++) {
      const fx = cx + (((i * 73) % 100) / 100 - 0.5) * (width - 0.28);
      const fz = cz + (((i * 41) % 100) / 100 - 0.5) * (depth - 0.25);

      this._dummy.position.set(fx, baseY + 0.14, fz);
      this._dummy.rotation.set(0, i * 0.7, 0);
      this._dummy.scale.set(0.24, 0.18 + (i % 2) * 0.05, 0.24);
      this._dummy.updateMatrix();
      this._bushMatrices.push(this._dummy.matrix.clone());
      this._color.setHex(leafPalette[i % leafPalette.length]);
      this._bushColors.push(this._color.clone());

      const s = 0.07 + (i % 3) * 0.022;
      this._dummy.position.set(fx, baseY + 0.22 + (i % 2) * 0.04, fz);
      this._dummy.rotation.set(0, i * 0.9, 0);
      this._dummy.scale.set(s, s * 0.9, s);
      this._dummy.updateMatrix();
      this._flowerMatrices.push(this._dummy.matrix.clone());

      this._color.setHex(flowerPalette[i % flowerPalette.length]);
      this._flowerColors.push(this._color.clone());
    }
  }

  scatterGrassPatch(cx, cz, radius, count, baseY = 0.12) {
    const grassPalette = [0x4c7c34, 0x5c8e3d, 0x679843, 0x3f6b2b, 0x72a148];
    let seed = Math.abs(Math.round(cx * 97 + cz * 31)) + 17;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    for (let i = 0; i < count; i++) {
      const ang = rand() * Math.PI * 2;
      const dist = Math.sqrt(rand()) * radius;
      const gx = cx + Math.cos(ang) * dist;
      const gz = cz + Math.sin(ang) * dist;
      const sW = 0.7 + rand() * 0.6;
      const sH = 0.55 + rand() * 0.95;

      this._dummy.position.set(gx, baseY + 0.005, gz);
      this._dummy.rotation.set(0, rand() * Math.PI, 0);
      this._dummy.scale.set(sW, sH, sW);
      this._dummy.updateMatrix();
      this._grassMatrices.push(this._dummy.matrix.clone());

      this._color.setHex(grassPalette[Math.floor(rand() * grassPalette.length)]);
      this._grassColors.push(this._color.clone());
    }
  }

  _shufflePairs(matrices, colors) {
    let seed = 1337;
    for (let i = matrices.length - 1; i > 0; i--) {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      const j = seed % (i + 1);
      [matrices[i], matrices[j]] = [matrices[j], matrices[i]];
      [colors[i], colors[j]] = [colors[j], colors[i]];
    }
  }

  setGraphicsQuality({ foliageDensity = 1.0, shadowQuality = 'high' }) {
    const density = THREE.MathUtils.clamp(foliageDensity, 0.15, 1.0);
    if (this._grassMesh) {
      this._grassMesh.count = Math.max(1, Math.round(this._maxGrassCount * density));
    }
    if (this._flowerMesh) {
      this._flowerMesh.count = Math.max(1, Math.round(this._maxFlowerCount * Math.max(0.35, density)));
    }
    if (this._bushMesh) {
      this._bushMesh.castShadow = shadowQuality === 'medium' || shadowQuality === 'high';
    }
    if (this._foliageMesh) {
      this._foliageMesh.castShadow = shadowQuality !== 'off';
    }
  }

  finalizeInstancedMeshes() {
    if (this._foliageMatrices.length > 0) {
      const geo = this._createLeafSprayClusterGeometry();
      const mesh = new THREE.InstancedMesh(geo, this._materials.foliageMat, this._foliageMatrices.length);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.customDepthMaterial = this._materials.foliageDepthMat;
      for (let i = 0; i < this._foliageMatrices.length; i++) {
        mesh.setMatrixAt(i, this._foliageMatrices[i]);
        mesh.setColorAt(i, this._foliageColors[i]);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      this.scene.add(mesh);
      this._foliageMesh = mesh;
      this._disposables.push(mesh);
    }

    if (this._bushMatrices.length > 0) {
      const geo = this._createLeafSprayClusterGeometry();
      const mesh = new THREE.InstancedMesh(geo, this._materials.foliageMat, this._bushMatrices.length);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.customDepthMaterial = this._materials.foliageDepthMat;
      for (let i = 0; i < this._bushMatrices.length; i++) {
        mesh.setMatrixAt(i, this._bushMatrices[i]);
        mesh.setColorAt(i, this._bushColors[i]);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      this.scene.add(mesh);
      this._bushMesh = mesh;
      this._disposables.push(mesh);
    }

    if (this._grassMatrices.length > 0) {
      this._shufflePairs(this._grassMatrices, this._grassColors);
      const grassGeo = this._createGrassBladeGeometry();
      const grassMesh = new THREE.InstancedMesh(
        grassGeo,
        this._materials.grassMat,
        this._grassMatrices.length
      );
      grassMesh.receiveShadow = true;
      for (let i = 0; i < this._grassMatrices.length; i++) {
        grassMesh.setMatrixAt(i, this._grassMatrices[i]);
        grassMesh.setColorAt(i, this._grassColors[i]);
      }
      grassMesh.instanceMatrix.needsUpdate = true;
      if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
      this._maxGrassCount = this._grassMatrices.length;
      this._grassMesh = grassMesh;
      this.scene.add(grassMesh);
      this._disposables.push(grassMesh);
    }

    if (this._flowerMatrices.length > 0) {
      this._shufflePairs(this._flowerMatrices, this._flowerColors);
      const flowerGeo = new THREE.DodecahedronGeometry(0.8, 0);
      const flowerMesh = new THREE.InstancedMesh(
        flowerGeo,
        this._materials.flowerMat,
        this._flowerMatrices.length
      );
      for (let i = 0; i < this._flowerMatrices.length; i++) {
        flowerMesh.setMatrixAt(i, this._flowerMatrices[i]);
        flowerMesh.setColorAt(i, this._flowerColors[i]);
      }
      flowerMesh.instanceMatrix.needsUpdate = true;
      if (flowerMesh.instanceColor) flowerMesh.instanceColor.needsUpdate = true;
      this._maxFlowerCount = this._flowerMatrices.length;
      this._flowerMesh = flowerMesh;
      this.scene.add(flowerMesh);
      this._disposables.push(flowerGeo, flowerMesh);
    }
  }

  dispose() {
    for (const item of this._disposables) {
      if (item && typeof item.dispose === 'function') {
        item.dispose();
      }
    }
    this._disposables.length = 0;
  }
}
