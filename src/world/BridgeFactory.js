import * as THREE from 'three';

/**
 * Generates the N-S Oakwood Harbor river/channel (x = 73..119, z = -165..+165)
 * with sloped sandy riverbanks and the arched Oakwood Harbor Bridge connecting
 * Maple Ave East (x = 64..73) to Town Grand Ave (x = 119..128).
 */
export class BridgeFactory {
  constructor(scene, collisionSystem) {
    this.scene = scene;
    this.collisionSystem = collisionSystem;
    this._disposables = [];
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this._waterTex = null;
    this._rippleTex = null;
    this._rippleMat = null;
    this._rippleMesh = null;
    this._materials = this._createMaterials();
  }

  _createMaterials() {
    // 1. Sparkling river water texture
    const waterCanvas = document.createElement('canvas');
    waterCanvas.width = 512;
    waterCanvas.height = 512;
    const wctx = waterCanvas.getContext('2d');
    const grad = wctx.createLinearGradient(0, 0, 512, 0);
    grad.addColorStop(0, '#1f7a8c');
    grad.addColorStop(0.5, '#19647e');
    grad.addColorStop(1, '#1f7a8c');
    wctx.fillStyle = grad;
    wctx.fillRect(0, 0, 512, 512);

    let seed = 9182;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    for (let i = 0; i < 420; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      const w = 10 + rand() * 34;
      const h = 3 + rand() * 8;
      wctx.fillStyle = rand() > 0.45 ? 'rgba(125, 211, 252, 0.20)' : 'rgba(12, 74, 110, 0.24)';
      wctx.beginPath();
      wctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
      wctx.fill();
    }

    const waterTex = new THREE.CanvasTexture(waterCanvas);
    waterTex.wrapS = THREE.RepeatWrapping;
    waterTex.wrapT = THREE.RepeatWrapping;
    waterTex.repeat.set(4, 24);
    waterTex.colorSpace = THREE.SRGBColorSpace;
    this._waterTex = waterTex;

    // 2. Subtle animated specular ripple overlay texture
    const rippleCanvas = document.createElement('canvas');
    rippleCanvas.width = 256;
    rippleCanvas.height = 256;
    const rctx = rippleCanvas.getContext('2d');
    rctx.clearRect(0, 0, 256, 256);
    for (let i = 0; i < 220; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const len = 8 + rand() * 26;
      rctx.strokeStyle = rand() > 0.3 ? 'rgba(224, 242, 254, 0.36)' : 'rgba(186, 230, 253, 0.22)';
      rctx.lineWidth = 1.4;
      rctx.beginPath();
      rctx.moveTo(x, y);
      rctx.quadraticCurveTo(x + len * 0.5, y + (rand() - 0.5) * 6, x + len, y);
      rctx.stroke();
    }
    const rippleTex = new THREE.CanvasTexture(rippleCanvas);
    rippleTex.wrapS = THREE.RepeatWrapping;
    rippleTex.wrapT = THREE.RepeatWrapping;
    rippleTex.repeat.set(5, 28);
    rippleTex.colorSpace = THREE.SRGBColorSpace;
    this._rippleTex = rippleTex;

    // 3. Sandy riverbank texture
    const sandCanvas = document.createElement('canvas');
    sandCanvas.width = 256;
    sandCanvas.height = 256;
    const sctx = sandCanvas.getContext('2d');
    sctx.fillStyle = '#c8b48a';
    sctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 6500; i++) {
      const v = 165 + Math.floor(rand() * 50);
      sctx.fillStyle = `rgb(${v}, ${Math.floor(v * 0.9)}, ${Math.floor(v * 0.68)})`;
      sctx.fillRect(rand() * 256, rand() * 256, 2, 2);
    }
    const sandTex = new THREE.CanvasTexture(sandCanvas);
    sandTex.wrapS = THREE.RepeatWrapping;
    sandTex.wrapT = THREE.RepeatWrapping;
    sandTex.repeat.set(2, 28);
    sandTex.colorSpace = THREE.SRGBColorSpace;

    // 4. Bridge deck asphalt texture
    const deckCanvas = document.createElement('canvas');
    deckCanvas.width = 256;
    deckCanvas.height = 256;
    const dctx = deckCanvas.getContext('2d');
    dctx.fillStyle = '#585c62';
    dctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 5500; i++) {
      const v = 74 + Math.floor(rand() * 34);
      dctx.fillStyle = `rgb(${v}, ${v + 1}, ${v + 3})`;
      dctx.fillRect(rand() * 256, rand() * 256, 2, 2);
    }
    const deckTex = new THREE.CanvasTexture(deckCanvas);
    deckTex.wrapS = THREE.RepeatWrapping;
    deckTex.wrapT = THREE.RepeatWrapping;
    deckTex.repeat.set(12, 2);
    deckTex.colorSpace = THREE.SRGBColorSpace;

    const mats = {
      water: new THREE.MeshStandardMaterial({
        map: waterTex,
        color: 0x38bdf8,
        roughness: 0.14,
        metalness: 0.32,
        transparent: true,
        opacity: 0.88
      }),
      ripple: new THREE.MeshStandardMaterial({
        map: rippleTex,
        color: 0xe0f2fe,
        roughness: 0.1,
        metalness: 0.15,
        transparent: true,
        opacity: 0.34,
        depthWrite: false
      }),
      riverbed: new THREE.MeshStandardMaterial({
        color: 0x3d4d4b,
        roughness: 0.95
      }),
      sandBank: new THREE.MeshStandardMaterial({
        map: sandTex,
        roughness: 0.92
      }),
      concrete: new THREE.MeshStandardMaterial({
        color: 0xbec2bc,
        roughness: 0.84
      }),
      curb: new THREE.MeshStandardMaterial({
        color: 0xa4a8a2,
        roughness: 0.86
      }),
      deckAsphalt: new THREE.MeshStandardMaterial({
        map: deckTex,
        roughness: 0.88,
        metalness: 0.04
      }),
      steelArch: new THREE.MeshStandardMaterial({
        color: 0x2b4560,
        roughness: 0.38,
        metalness: 0.72
      }),
      steelCable: new THREE.MeshStandardMaterial({
        color: 0xd1d5db,
        roughness: 0.32,
        metalness: 0.8
      }),
      guardrail: new THREE.MeshStandardMaterial({
        color: 0x64748b,
        roughness: 0.42,
        metalness: 0.68
      }),
      yellowLine: new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        roughness: 0.65
      }),
      whiteLine: new THREE.MeshStandardMaterial({
        color: 0xf1f5f9,
        roughness: 0.65
      }),
      lampGlow: new THREE.MeshStandardMaterial({
        color: 0xfff8e1,
        emissive: 0xfde68a,
        emissiveIntensity: 0.9,
        roughness: 0.2
      }),
      rock: new THREE.MeshStandardMaterial({
        color: 0x78716c,
        roughness: 0.9
      })
    };

    this._rippleMat = mats.ripple;
    this._disposables.push(waterTex, rippleTex, sandTex, deckTex, ...Object.values(mats));
    return mats;
  }

  /**
   * Smooth C1-continuous arch profile across x = 64..128.
   * Starts & ends flush at y = 0.02 (Maple Ave & Town Grand Ave), peaking at y = 1.57 at x = 96.
   */
  getBridgeDeckY(x) {
    const t = THREE.MathUtils.clamp((x - 64) / 64, 0, 1);
    const s = Math.sin(Math.PI * t);
    return 0.02 + 1.55 * s * s;
  }

  buildRiverAndBridge() {
    this._buildRiverChannel();
    this._buildOakwoodHarborBridge();
  }

  _buildRiverChannel() {
    // 1. Riverbed floor (x = 70..122, z = -165..+165)
    const bedGeo = new THREE.PlaneGeometry(52, 334);
    this._disposables.push(bedGeo);
    const bed = new THREE.Mesh(bedGeo, this._materials.riverbed);
    bed.rotation.x = -Math.PI / 2;
    bed.position.set(96, -1.65, 0);
    bed.receiveShadow = true;
    this.group.add(bed);

    // 2. Water surface plane at y = -0.35 (x = 73..119, z = -165..+165)
    const waterGeo = new THREE.PlaneGeometry(46, 330, 8, 24);
    this._disposables.push(waterGeo);
    const water = new THREE.Mesh(waterGeo, this._materials.water);
    water.rotation.x = -Math.PI / 2;
    water.position.set(96, -0.35, 0);
    water.receiveShadow = true;
    this.group.add(water);

    // Secondary animated ripple sheen just above water
    const rippleGeo = new THREE.PlaneGeometry(45.5, 330);
    this._disposables.push(rippleGeo);
    const ripple = new THREE.Mesh(rippleGeo, this._materials.ripple);
    ripple.rotation.x = -Math.PI / 2;
    ripple.position.set(96, -0.335, 0);
    this._rippleMesh = ripple;
    this.group.add(ripple);

    // 3. Sloped sandy riverbanks along west edge (x = 68..75) and east edge (x = 117..124)
    this._buildSlopedBank(68, 75, 0.14, -0.68);
    this._buildSlopedBank(124, 117, 0.14, -0.68);

    // Decorative shoreline boulders along banks (clear of bridge z = -7..+7)
    const rockGeo = new THREE.DodecahedronGeometry(0.55, 0);
    this._disposables.push(rockGeo);
    for (let z = -152; z <= 152; z += 18) {
      if (Math.abs(z) < 10) continue;
      for (const [rx, sc] of [
        [72.2 + ((Math.abs(z) * 7) % 10) * 0.12, 0.8 + ((Math.abs(z) * 3) % 5) * 0.14],
        [119.6 - ((Math.abs(z) * 5) % 10) * 0.12, 0.85 + ((Math.abs(z) * 4) % 5) * 0.14]
      ]) {
        const rock = new THREE.Mesh(rockGeo, this._materials.rock);
        rock.position.set(rx, -0.15, z);
        rock.scale.set(sc * 1.2, sc * 0.65, sc);
        rock.rotation.y = z * 0.37;
        rock.castShadow = true;
        rock.receiveShadow = true;
        this.group.add(rock);
      }
    }

    // 4. Swimmable Harbor Channel Water Zone + Steppable Riverbanks & Riverbed
    this.collisionSystem.addWaterZone?.({
      minX: 73,
      maxX: 119,
      minZ: -165,
      maxZ: 165,
      waterY: -0.35,
      bedY: -1.65,
      name: 'OAKWOOD HARBOR CHANNEL'
    });

    // Steppable sandy bank shoulders & sloped entry into riverbed (N & S of bridge, plus under-bridge river floor)
    this.collisionSystem.addBoxCollider(68, -0.4, -165, 73.2, 0.12, -6.5, {
      tag: 'riverbank',
      steppable: true
    });
    this.collisionSystem.addBoxCollider(68, -0.4, 6.5, 73.2, 0.12, 165, {
      tag: 'riverbank',
      steppable: true
    });
    this.collisionSystem.addBoxCollider(118.8, -0.4, -165, 124, 0.12, -6.5, {
      tag: 'riverbank',
      steppable: true
    });
    this.collisionSystem.addBoxCollider(118.8, -0.4, 6.5, 124, 0.12, 165, {
      tag: 'riverbank',
      steppable: true
    });

    // Smooth stepped underwater bank transitions (y: -0.25 -> -0.75 -> -1.25 -> -1.65)
    const bankSteps = [
      [73.2, 74.2, -0.25],
      [74.2, 75.4, -0.75],
      [75.4, 76.8, -1.25],
      [117.8, 118.8, -0.25],
      [116.6, 117.8, -0.75],
      [115.2, 116.6, -1.25]
    ];
    for (const [bx0, bx1, by] of bankSteps) {
      this.collisionSystem.addBoxCollider(bx0, -2.2, -165, bx1, by, 165, {
        tag: 'riverbank',
        steppable: true
      });
    }

    // Main navigable riverbed floor
    this.collisionSystem.addBoxCollider(76.8, -2.3, -165, 115.2, -1.65, 165, {
      tag: 'riverbed',
      steppable: true
    });

    // District zones & minimap footprint for river channel
    this.collisionSystem.addMinimapRect(96, 0, 46, 330, 'water');
    this.collisionSystem.addZone(73, -2, -165, 119, 10, -6.5, 'OAKWOOD HARBOR CHANNEL');
    this.collisionSystem.addZone(73, -2, 6.5, 119, 10, 165, 'OAKWOOD HARBOR CHANNEL');
  }

  _buildSlopedBank(topX, bottomX, topY, bottomY) {
    const zMin = -165;
    const zMax = 165;
    const minX = Math.min(topX, bottomX);
    const maxX = Math.max(topX, bottomX);
    const yLeft = topX < bottomX ? topY : bottomY;
    const yRight = topX < bottomX ? bottomY : topY;

    const positions = new Float32Array([
      minX, yLeft, zMin,
      maxX, yRight, zMin,
      maxX, yRight, zMax,

      minX, yLeft, zMin,
      maxX, yRight, zMax,
      minX, yLeft, zMax
    ]);
    const uvs = new Float32Array([
      0, 0, 1, 0, 1, 1,
      0, 0, 1, 1, 0, 1
    ]);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.computeVertexNormals();
    this._disposables.push(geo);

    const mesh = new THREE.Mesh(geo, this._materials.sandBank);
    mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  _buildOakwoodHarborBridge() {
    const xStart = 64;
    const xEnd = 128;
    const segCount = 32; // 2.0m per segment for silky-smooth arch drivability & walking
    const segLen = (xEnd - xStart) / segCount;

    // 1. Concrete abutments & underwater river piers
    const abutmentGeo = new THREE.BoxGeometry(3.6, 2.2, 13.6);
    this._disposables.push(abutmentGeo);
    for (const ax of [73.2, 118.8]) {
      const ab = new THREE.Mesh(abutmentGeo, this._materials.concrete);
      ab.position.set(ax, -0.55, 0);
      ab.castShadow = true;
      ab.receiveShadow = true;
      this.group.add(ab);
    }

    const pierGeo = new THREE.BoxGeometry(1.5, 3.2, 12.6);
    this._disposables.push(pierGeo);
    for (const px of [82, 96, 110]) {
      const topY = this.getBridgeDeckY(px) - 0.35;
      const pier = new THREE.Mesh(pierGeo, this._materials.concrete);
      pier.position.set(px, topY - 1.6, 0);
      pier.castShadow = true;
      pier.receiveShadow = true;
      this.group.add(pier);
    }

    // 2. Smooth arched deck, curbs, raised sidewalks, road markings & colliders
    const deckThickness = 0.55;
    const swWidth = 1.45;
    const curbW = 0.24;
    const postGeo = new THREE.BoxGeometry(0.12, 1.05, 0.12);
    const railGeo = new THREE.BoxGeometry(segLen + 0.06, 0.08, 0.08);
    this._disposables.push(postGeo, railGeo);

    for (let i = 0; i < segCount; i++) {
      const x0 = xStart + i * segLen;
      const x1 = x0 + segLen;
      const midX = (x0 + x1) * 0.5;

      const y0 = this.getBridgeDeckY(x0);
      const y1 = this.getBridgeDeckY(x1);
      const midY = (y0 + y1) * 0.5;
      const slopeAngle = Math.atan2(y1 - y0, segLen);
      const chordLen = Math.hypot(segLen, y1 - y0) + 0.04;

      const segGroup = new THREE.Group();
      segGroup.position.set(midX, midY, 0);
      segGroup.rotation.z = slopeAngle;

      // Structural concrete girder under deck
      const girderGeo = new THREE.BoxGeometry(chordLen, deckThickness, 12.6);
      // Roadway asphalt surface (z = -4.5..+4.5)
      const roadGeo = new THREE.BoxGeometry(chordLen, 0.05, 9.0);
      // Concrete curbs
      const curbGeo = new THREE.BoxGeometry(chordLen, 0.18, curbW);
      // Pedestrian sidewalks (z = +-5.35)
      const swGeo = new THREE.BoxGeometry(chordLen, 0.17, swWidth);
      this._disposables.push(girderGeo, roadGeo, curbGeo, swGeo);

      const girder = new THREE.Mesh(girderGeo, this._materials.concrete);
      girder.position.y = -deckThickness * 0.5;
      girder.castShadow = true;
      girder.receiveShadow = true;

      const road = new THREE.Mesh(roadGeo, this._materials.deckAsphalt);
      road.position.y = 0.015;
      road.receiveShadow = true;
      segGroup.add(girder, road);

      for (const sz of [-1, 1]) {
        const curb = new THREE.Mesh(curbGeo, this._materials.curb);
        curb.position.set(0, 0.09, sz * 4.58);
        curb.receiveShadow = true;

        const sw = new THREE.Mesh(swGeo, this._materials.concrete);
        sw.position.set(0, 0.085, sz * 5.4);
        sw.receiveShadow = true;

        // Guardrail posts & horizontal safety bars at z = +-6.16
        const post = new THREE.Mesh(postGeo, this._materials.guardrail);
        post.position.set(0, 0.68, sz * 6.16);
        post.castShadow = true;

        const topRail = new THREE.Mesh(railGeo, this._materials.guardrail);
        topRail.position.set(0, 1.15, sz * 6.16);
        const midRail = new THREE.Mesh(railGeo, this._materials.guardrail);
        midRail.position.set(0, 0.72, sz * 6.16);

        // White lane edge line
        const edgeLineGeo = new THREE.PlaneGeometry(chordLen, 0.14);
        this._disposables.push(edgeLineGeo);
        const edgeLine = new THREE.Mesh(edgeLineGeo, this._materials.whiteLine);
        edgeLine.rotation.x = -Math.PI / 2;
        edgeLine.position.set(0, 0.044, sz * 4.1);

        segGroup.add(curb, sw, post, topRail, midRail, edgeLine);
      }

      // Dashed yellow double center stripe
      if (i % 2 === 0) {
        const centerGeo = new THREE.PlaneGeometry(chordLen * 0.72, 0.12);
        this._disposables.push(centerGeo);
        for (const cz of [-0.12, 0.12]) {
          const line = new THREE.Mesh(centerGeo, this._materials.yellowLine);
          line.rotation.x = -Math.PI / 2;
          line.position.set(0, 0.044, cz);
          segGroup.add(line);
        }
      }

      this.group.add(segGroup);

      const deckMinY = midX >= 74 && midX <= 118 ? midY - 0.55 : -0.5;
      // Drivable roadway deck collider (tag: 'sidewalk' lets resolveVehicle treat it as smooth ground!)
      this.collisionSystem.addBoxCollider(x0, deckMinY, -4.5, x1, midY, 4.5, {
        tag: 'sidewalk',
        steppable: true
      });
      // Steppable pedestrian sidewalks on both sides
      this.collisionSystem.addBoxCollider(x0, deckMinY, -6.1, x1, midY + 0.16, -4.5, {
        tag: 'sidewalk',
        steppable: true
      });
      this.collisionSystem.addBoxCollider(x0, deckMinY, 4.5, x1, midY + 0.16, 6.1, {
        tag: 'sidewalk',
        steppable: true
      });
      // Solid bridge guardrails along z = +-6.2
      this.collisionSystem.addBoxCollider(x0, midY, -6.45, x1, midY + 1.35, -5.95, {
        tag: 'guardrail',
        steppable: false
      });
      this.collisionSystem.addBoxCollider(x0, midY, 5.95, x1, midY + 1.35, 6.45, {
        tag: 'guardrail',
        steppable: false
      });
    }

    // 3. Twin Steel Arch Trusses & Vertical Suspension Cables (main river span x = 73..119)
    this._buildSteelArches();

    // 4. Bridge Streetlights
    this._buildBridgeStreetlights();

    // 5. Bridge Zone & Minimap Footprints
    this.collisionSystem.addZone(64, -1.0, -6.5, 128, 14.0, 6.5, 'OAKWOOD HARBOR BRIDGE');
    this.collisionSystem.addMinimapRect(96, 0, 64, 12.4, 'bridge');
  }

  _buildSteelArches() {
    const archStart = 73;
    const archEnd = 119;
    const archLen = archEnd - archStart;
    const archPeak = 9.2;
    const segs = 22;

    const archHeightAt = (x) => {
      const t = (x - archStart) / archLen;
      return this.getBridgeDeckY(x) + 0.35 + archPeak * Math.sin(Math.PI * t);
    };

    const cableRadius = 0.045;
    for (const sz of [-6.05, 6.05]) {
      for (let i = 0; i < segs; i++) {
        const x0 = archStart + (i / segs) * archLen;
        const x1 = archStart + ((i + 1) / segs) * archLen;
        const y0 = archHeightAt(x0);
        const y1 = archHeightAt(x1);
        const len = Math.hypot(x1 - x0, y1 - y0);

        const ribGeo = new THREE.BoxGeometry(len + 0.1, 0.52, 0.42);
        this._disposables.push(ribGeo);
        const rib = new THREE.Mesh(ribGeo, this._materials.steelArch);
        rib.position.set((x0 + x1) * 0.5, (y0 + y1) * 0.5, sz);
        rib.rotation.z = Math.atan2(y1 - y0, x1 - x0);
        rib.castShadow = true;
        this.group.add(rib);
      }

      // Vertical suspender cables from arch down to deck
      for (let cx = archStart + 3.5; cx <= archEnd - 3.5; cx += 4.2) {
        const topY = archHeightAt(cx);
        const botY = this.getBridgeDeckY(cx);
        const cableH = topY - botY;
        if (cableH < 0.6) continue;
        const cabGeo = new THREE.CylinderGeometry(cableRadius, cableRadius, cableH, 6);
        this._disposables.push(cabGeo);
        const cab = new THREE.Mesh(cabGeo, this._materials.steelCable);
        cab.position.set(cx, botY + cableH * 0.5, sz);
        cab.castShadow = true;
        this.group.add(cab);
      }
    }

    // Overhead lateral cross-beams tying the two arches together (well above vehicle clearance y > 5.4m)
    const braceGeo = new THREE.BoxGeometry(0.38, 0.34, 12.3);
    this._disposables.push(braceGeo);
    for (const bx of [84, 90, 96, 102, 108]) {
      const by = archHeightAt(bx);
      const brace = new THREE.Mesh(braceGeo, this._materials.steelArch);
      brace.position.set(bx, by, 0);
      brace.castShadow = true;
      this.group.add(brace);
    }
  }

  _buildBridgeStreetlights() {
    const poleGeo = new THREE.CylinderGeometry(0.06, 0.085, 4.4, 8);
    const armGeo = new THREE.BoxGeometry(0.08, 0.08, 1.15);
    const headGeo = new THREE.CylinderGeometry(0.18, 0.14, 0.24, 8);
    this._disposables.push(poleGeo, armGeo, headGeo);

    for (const lx of [70, 83, 96, 109, 122]) {
      const deckY = this.getBridgeDeckY(lx) + 0.16;
      for (const sz of [-1, 1]) {
        const lamp = new THREE.Group();
        lamp.position.set(lx, deckY, sz * 5.95);

        const pole = new THREE.Mesh(poleGeo, this._materials.guardrail);
        pole.position.y = 2.2;
        pole.castShadow = true;

        const arm = new THREE.Mesh(armGeo, this._materials.guardrail);
        arm.position.set(0, 4.36, -sz * 0.5);

        const head = new THREE.Mesh(headGeo, this._materials.lampGlow);
        head.position.set(0, 4.24, -sz * 0.98);

        lamp.add(pole, arm, head);
        this.group.add(lamp);
      }
    }
  }

  update(elapsedSec) {
    if (this._waterTex) {
      this._waterTex.offset.y = -(elapsedSec * 0.045) % 1;
      this._waterTex.offset.x = Math.sin(elapsedSec * 0.35) * 0.015;
    }
    if (this._rippleTex) {
      this._rippleTex.offset.y = -(elapsedSec * 0.075) % 1;
      this._rippleTex.offset.x = Math.cos(elapsedSec * 0.5) * 0.025;
    }
    if (this._rippleMat) {
      this._rippleMat.opacity = 0.28 + Math.sin(elapsedSec * 1.4) * 0.07;
    }
  }

  dispose() {
    for (const item of this._disposables) {
      item?.dispose?.();
    }
    this._disposables.length = 0;
  }
}
