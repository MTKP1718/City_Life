import * as THREE from 'three';
import { VegetationFactory } from './VegetationFactory.js';
import { PropFactory } from './PropFactory.js';
import { Vehicle } from '../entities/Vehicle.js';

/**
 * Builds the eastern urban & coastal expansion east of Oakwood Harbor Bridge:
 * - Connected city road grid (Grand Ave, Civic Blvd, Harbor Blvd, Market St, Oceanfront Pkwy)
 * - 12 walk-in multi-floor city buildings with closed interactive doors, interior stairs & furnishings
 * - 2+ tall skyline towers & Sunset Bay Resort with continuous stairs to 2-spot Rooftop Helipads
 * - Walk-in 2-floor Oakwood Bay City Public Library with closed front doors & reading mezzanine
 * - Oakwood Bay Central Park (~46m x 42m lawn, paths, animated fountain, pergolas, gardens)
 * - Walk-in Sunset Bay Grand Coastal Resort (lobby, suites, pool courtyard, cabanas, rooftop helipad)
 * - Swimmable Ocean water zone, gently sloped seabed/beach, boardwalk & pier, umbrellas, volleyball
 * - Parked drivable vehicles + getAnimalZones() + getHelipadAnchors()
 */
export class TownCoastBuilder {
  constructor(scene, collisionSystem, isMobile = false) {
    this.scene = scene;
    this.collisionSystem = collisionSystem;
    this.isMobile = isMobile;

    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.vegetationFactory = new VegetationFactory(scene, collisionSystem, isMobile);
    this.propFactory = new PropFactory(scene, collisionSystem);
    this.vehicles = [];
    this.doors = [];
    this.helipads = [];
    this.airportStaff = [];
    this._disposables = [];
    this._textureCache = new Map();

    // Animated water & fountain references
    this._oceanMesh = null;
    this._oceanBaseZ = null;
    this._oceanBaseX = null;
    this._oceanTex = null;
    this._surfMesh = null;
    this._surfMat = null;
    this._fountainWater = null;
    this._fountainJets = [];
    this._poolWater = null;
    this._waveAccum = 0;
    this._cullableDetails = [];
    this._detailCullAccum = 0.3;

    this._materials = this._createSharedMaterials();
  }

  _createSharedMaterials() {
    let seed = 31415;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    // Urban asphalt texture
    const asphaltCanvas = document.createElement('canvas');
    asphaltCanvas.width = 512;
    asphaltCanvas.height = 512;
    const actx = asphaltCanvas.getContext('2d');
    actx.fillStyle = '#4e5259';
    actx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 16000; i++) {
      const v = 64 + Math.floor(rand() * 34);
      actx.fillStyle = `rgb(${v}, ${v + 1}, ${v + 4})`;
      actx.fillRect(rand() * 512, rand() * 512, 2, 2);
    }
    const asphaltTex = new THREE.CanvasTexture(asphaltCanvas);
    asphaltTex.wrapS = THREE.RepeatWrapping;
    asphaltTex.wrapT = THREE.RepeatWrapping;
    asphaltTex.repeat.set(16, 36);
    asphaltTex.colorSpace = THREE.SRGBColorSpace;

    // Brushed urban sidewalk concrete texture
    const concCanvas = document.createElement('canvas');
    concCanvas.width = 256;
    concCanvas.height = 256;
    const cctx = concCanvas.getContext('2d');
    cctx.fillStyle = '#c2c4be';
    cctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 3200; i++) {
      const v = 176 + Math.floor(rand() * 28);
      cctx.fillStyle = `rgb(${v}, ${v}, ${v - 2})`;
      cctx.fillRect(rand() * 256, rand() * 256, 2, 2);
    }
    cctx.strokeStyle = 'rgba(85, 88, 84, 0.30)';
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
    const concTex = new THREE.CanvasTexture(concCanvas);
    concTex.wrapS = THREE.RepeatWrapping;
    concTex.wrapT = THREE.RepeatWrapping;
    concTex.repeat.set(6, 6);
    concTex.colorSpace = THREE.SRGBColorSpace;

    // Park lawn texture
    const lawnCanvas = document.createElement('canvas');
    lawnCanvas.width = 256;
    lawnCanvas.height = 256;
    const lctx = lawnCanvas.getContext('2d');
    lctx.fillStyle = '#4e8336';
    lctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 7000; i++) {
      const g = 92 + Math.floor(rand() * 58);
      lctx.fillStyle = `rgb(${Math.floor(g * 0.58)}, ${g}, ${Math.floor(g * 0.38)})`;
      lctx.fillRect(rand() * 256, rand() * 256, 2, 2);
    }
    const lawnTex = new THREE.CanvasTexture(lawnCanvas);
    lawnTex.wrapS = THREE.RepeatWrapping;
    lawnTex.wrapT = THREE.RepeatWrapping;
    lawnTex.repeat.set(10, 10);
    lawnTex.colorSpace = THREE.SRGBColorSpace;

    // Golden beach sand texture
    const sandCanvas = document.createElement('canvas');
    sandCanvas.width = 256;
    sandCanvas.height = 256;
    const sctx = sandCanvas.getContext('2d');
    sctx.fillStyle = '#ead29c';
    sctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 8000; i++) {
      const v = 205 + Math.floor(rand() * 40);
      sctx.fillStyle = `rgb(${v}, ${Math.floor(v * 0.89)}, ${Math.floor(v * 0.62)})`;
      sctx.fillRect(rand() * 256, rand() * 256, 2, 2);
    }
    const sandTex = new THREE.CanvasTexture(sandCanvas);
    sandTex.wrapS = THREE.RepeatWrapping;
    sandTex.wrapT = THREE.RepeatWrapping;
    sandTex.repeat.set(6, 26);
    sandTex.colorSpace = THREE.SRGBColorSpace;

    // Boardwalk wood plank texture
    const woodCanvas = document.createElement('canvas');
    woodCanvas.width = 256;
    woodCanvas.height = 256;
    const wctx = woodCanvas.getContext('2d');
    wctx.fillStyle = '#9c734b';
    wctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 16) {
      const delta = Math.floor((rand() - 0.5) * 20);
      wctx.fillStyle = `rgb(${156 + delta}, ${114 + delta}, ${74 + delta})`;
      wctx.fillRect(0, y, 256, 14);
      wctx.fillStyle = 'rgba(48, 30, 16, 0.35)';
      wctx.fillRect(0, y + 14, 256, 2);
    }
    const woodTex = new THREE.CanvasTexture(woodCanvas);
    woodTex.wrapS = THREE.RepeatWrapping;
    woodTex.wrapT = THREE.RepeatWrapping;
    woodTex.repeat.set(2, 16);
    woodTex.colorSpace = THREE.SRGBColorSpace;

    // Turquoise ocean texture
    const oceanCanvas = document.createElement('canvas');
    oceanCanvas.width = 512;
    oceanCanvas.height = 512;
    const octx = oceanCanvas.getContext('2d');
    const ograd = octx.createLinearGradient(0, 0, 512, 0);
    ograd.addColorStop(0, '#38d3c9');
    ograd.addColorStop(0.28, '#14b8a6');
    ograd.addColorStop(0.68, '#0284c7');
    ograd.addColorStop(1, '#0369a1');
    octx.fillStyle = ograd;
    octx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 450; i++) {
      octx.fillStyle = rand() > 0.45 ? 'rgba(204, 251, 241, 0.16)' : 'rgba(7, 89, 133, 0.18)';
      octx.beginPath();
      octx.ellipse(rand() * 512, rand() * 512, 8 + rand() * 24, 14 + rand() * 34, 0, 0, Math.PI * 2);
      octx.fill();
    }
    const oceanTex = new THREE.CanvasTexture(oceanCanvas);
    oceanTex.wrapS = THREE.ClampToEdgeWrapping;
    oceanTex.wrapT = THREE.RepeatWrapping;
    oceanTex.repeat.set(1, 8);
    oceanTex.colorSpace = THREE.SRGBColorSpace;
    this._oceanTex = oceanTex;

    const mats = {
      asphalt: new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.88, metalness: 0.04 }),
      sidewalk: new THREE.MeshStandardMaterial({ map: concTex, roughness: 0.84 }),
      curb: new THREE.MeshStandardMaterial({ color: 0xa6a8a2, roughness: 0.85 }),
      lawn: new THREE.MeshStandardMaterial({ map: lawnTex, roughness: 0.93 }),
      sand: new THREE.MeshStandardMaterial({ map: sandTex, roughness: 0.95 }),
      boardwalk: new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.84 }),
      pilingWood: new THREE.MeshStandardMaterial({ color: 0x5c432c, roughness: 0.9 }),
      yellowLine: new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.65 }),
      whiteLine: new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.68 }),
      limestone: new THREE.MeshStandardMaterial({ color: 0xe7e1d3, roughness: 0.72 }),
      marble: new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.55 }),
      glass: new THREE.MeshStandardMaterial({
        color: 0x244966,
        roughness: 0.08,
        metalness: 0.88,
        envMapIntensity: 1.5
      }),
      atriumGlow: new THREE.MeshStandardMaterial({
        color: 0xbfe6ff,
        emissive: 0x7dd3fc,
        emissiveIntensity: 0.35,
        roughness: 0.12,
        metalness: 0.7,
        transparent: true,
        opacity: 0.55
      }),
      darkMetal: new THREE.MeshStandardMaterial({ color: 0x262f3d, roughness: 0.45, metalness: 0.7 }),
      hvacMetal: new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.5, metalness: 0.55 }),
      ocean: new THREE.MeshStandardMaterial({
        map: oceanTex,
        color: 0x5eead4,
        roughness: 0.16,
        metalness: 0.25,
        transparent: true,
        opacity: 0.84
      }),
      surf: new THREE.MeshStandardMaterial({
        color: 0xf0fdfa,
        emissive: 0xccfbf1,
        emissiveIntensity: 0.25,
        transparent: true,
        opacity: 0.68,
        roughness: 0.35,
        depthWrite: false
      }),
      poolWater: new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x06b6d4,
        emissiveIntensity: 0.52,
        roughness: 0.1,
        metalness: 0.2,
        transparent: true,
        opacity: 0.85
      }),
      fountainJet: new THREE.MeshStandardMaterial({
        color: 0xe0f2fe,
        emissive: 0x7dd3fc,
        emissiveIntensity: 0.65,
        transparent: true,
        opacity: 0.78,
        roughness: 0.15
      }),
      resortWall: new THREE.MeshStandardMaterial({ color: 0xf8f5ee, roughness: 0.68 }),
      resortTeal: new THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.5 }),
      resortCoral: new THREE.MeshStandardMaterial({ color: 0xf97362, roughness: 0.55 }),
      palmTrunk: new THREE.MeshStandardMaterial({ color: 0x7a5c43, roughness: 0.9 }),
      palmFrond: new THREE.MeshStandardMaterial({ color: 0x3f8f46, roughness: 0.75, side: THREE.DoubleSide }),
      interiorFloor: new THREE.MeshStandardMaterial({ color: 0xd8cdb8, roughness: 0.8 }),
      interiorWall: new THREE.MeshStandardMaterial({ color: 0xede9e0, roughness: 0.82 }),
      stairWood: new THREE.MeshStandardMaterial({ color: 0x7a5438, roughness: 0.78 }),
      doorFrame: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.55 }),
      doorLeaf: new THREE.MeshStandardMaterial({ color: 0x3b281c, roughness: 0.6 }),
      doorGlass: new THREE.MeshStandardMaterial({
        color: 0x93c5fd,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.18,
        roughness: 0.1,
        metalness: 0.4,
        transparent: true,
        opacity: 0.62
      }),
      ceilingGlow: new THREE.MeshStandardMaterial({
        color: 0xfff8e1,
        emissive: 0xfde68a,
        emissiveIntensity: 0.95,
        roughness: 0.25
      }),
      bookshelf: new THREE.MeshStandardMaterial({ color: 0x5b3b24, roughness: 0.82 }),
      furnitureFabric: new THREE.MeshStandardMaterial({ color: 0x1e40af, roughness: 0.82 }),
      helipadSurface: new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 }),
      helipadBeacon: new THREE.MeshStandardMaterial({
        color: 0xf97316,
        emissive: 0xf97316,
        emissiveIntensity: 1.4,
        roughness: 0.2
      })
    };

    this._surfMat = mats.surf;
    this._disposables.push(
      asphaltTex,
      concTex,
      lawnTex,
      sandTex,
      woodTex,
      oceanTex,
      ...Object.values(mats)
    );
    return mats;
  }

  _getFacadeTexture(baseHex, windowTint = '#1e3a52', cols = 6, rows = 8) {
    const key = `${baseHex}-${windowTint}-${cols}-${rows}`;
    if (this._textureCache.has(key)) return this._textureCache.get(key);

    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 512);

    for (let y = 0; y < 512; y += 32) {
      ctx.fillStyle = y % 64 === 0 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.03)';
      ctx.fillRect(0, y, 256, 30);
    }

    const padX = 256 / cols;
    const padY = 512 / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const wx = c * padX + padX * 0.22;
        const wy = r * padY + padY * 0.22;
        const ww = padX * 0.56;
        const wh = padY * 0.54;

        ctx.fillStyle = 'rgba(240, 240, 236, 0.7)';
        ctx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);
        const isWarm = (r * 7 + c * 11) % 5 === 0;
        ctx.fillStyle = isWarm ? '#6b8ba4' : windowTint;
        ctx.fillRect(wx, wy, ww, wh);
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.fillRect(wx + 2, wy + 2, ww * 0.38, wh * 0.65);
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    this._textureCache.set(key, tex);
    this._disposables.push(tex);
    return tex;
  }

  _makeSignMesh(text, bgHex, borderHex, textHex, width, height, depth = 0.14) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 112;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 512, 112);
    ctx.strokeStyle = borderHex;
    ctx.lineWidth = 6;
    ctx.strokeRect(5, 5, 502, 102);
    ctx.fillStyle = textHex;
    ctx.font = 'bold 34px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 56);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.4,
      emissive: new THREE.Color(bgHex),
      emissiveIntensity: 0.18
    });
    const geo = new THREE.BoxGeometry(width, height, depth);
    this._disposables.push(tex, mat, geo);
    return new THREE.Mesh(geo, mat);
  }

  /**
   * Registers an axis-aligned world box collider from local-space coordinates
   * transformed around (wx, baseY, wz) rotated by rotY.
   */
  _addLocalCollider(wx, baseY, wz, rotY, lx, ly, lz, lw, lh, ld, meta) {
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
   * Builds a closed interactive hinged door in local space that blocks entry
   * until opened via [E], swinging smoothly inward.
   * `groupRotY` is the parent group's world Y rotation; `doorRotY` is the door's
   * rotation within that parent group.
   */
  _registerInteractiveDoor({
    group,
    wx,
    baseY,
    wz,
    groupRotY,
    doorRotY = 0,
    rotY = 0,
    lx,
    ly,
    lz,
    width = 1.85,
    height = 2.45,
    label = 'Front Door',
    isDoubleGlass = false
  }) {
    const parentRotY = groupRotY !== undefined ? groupRotY : rotY;
    const totalRotY = parentRotY + doorRotY;
    const frameThick = 0.12;
    const jambGeo = new THREE.BoxGeometry(frameThick, height + 0.1, 0.38);
    const headerGeo = new THREE.BoxGeometry(width + frameThick * 2, frameThick, 0.38);
    const leafGeo = new THREE.BoxGeometry(width - 0.08, height - 0.06, 0.10);
    const handleGeo = new THREE.BoxGeometry(0.06, 0.24, 0.18);
    this._disposables.push(jambGeo, headerGeo, leafGeo, handleGeo);

    const doorFrame = new THREE.Group();
    doorFrame.position.set(lx, ly, lz);
    doorFrame.rotation.y = doorRotY;

    const leftJamb = new THREE.Mesh(jambGeo, this._materials.doorFrame);
    leftJamb.position.set(-width * 0.5 - frameThick * 0.5, height * 0.5, 0);
    const rightJamb = new THREE.Mesh(jambGeo, this._materials.doorFrame);
    rightJamb.position.set(width * 0.5 + frameThick * 0.5, height * 0.5, 0);
    const topBar = new THREE.Mesh(headerGeo, this._materials.doorFrame);
    topBar.position.set(0, height + frameThick * 0.5, 0);
    doorFrame.add(leftJamb, rightJamb, topBar);

    const pivot = new THREE.Group();
    pivot.position.set(-width * 0.5 + 0.02, 0, 0);
    const leafMat = isDoubleGlass ? this._materials.doorGlass : this._materials.doorLeaf;
    const leaf = new THREE.Mesh(leafGeo, leafMat);
    leaf.position.set((width - 0.08) * 0.5, (height - 0.06) * 0.5, 0);
    leaf.castShadow = true;

    const handle = new THREE.Mesh(handleGeo, this._materials.yellowLine);
    handle.position.set(width - 0.22, 1.05, 0);
    pivot.add(leaf, handle);

    // Glass inset panel on standard wooden/office doors
    if (!isDoubleGlass) {
      const insetGeo = new THREE.BoxGeometry(width * 0.55, height * 0.42, 0.12);
      this._disposables.push(insetGeo);
      const inset = new THREE.Mesh(insetGeo, this._materials.doorGlass);
      inset.position.set((width - 0.08) * 0.5, height * 0.62, 0);
      pivot.add(inset);
    }

    doorFrame.add(pivot);
    group.add(doorFrame);

    // Solid doorway blocker collider (thickness >= 0.60m, exact world-space doorway box)
    const worldCenter = new THREE.Vector3(lx, ly, lz)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), parentRotY)
      .add(new THREE.Vector3(wx, baseY, wz));
    const blockerHalf = new THREE.Vector3(width * 0.5, 0, 0.31).applyAxisAngle(new THREE.Vector3(0, 1, 0), totalRotY);
    const hx = Math.abs(blockerHalf.x);
    const hz = Math.abs(blockerHalf.z);
    this.collisionSystem.addBoxCollider(
      worldCenter.x - hx,
      worldCenter.y,
      worldCenter.z - hz,
      worldCenter.x + hx,
      worldCenter.y + height,
      worldCenter.z + hz,
      { tag: 'door', steppable: false }
    );
    const blocker = this.collisionSystem.colliders[this.collisionSystem.colliders.length - 1];
    const origMinY = blocker.minY;
    const origMaxY = blocker.maxY;

    const interactPos = new THREE.Vector3(worldCenter.x, worldCenter.y + 1.1, worldCenter.z);

    const doorEntry = {
      label,
      pivot,
      isOpen: false,
      currentAngle: 0,
      targetAngle: 0,
      openAngle: Math.PI * 0.52,
      blocker
    };
    this.doors.push(doorEntry);

    this.collisionSystem.registerInteractable({
      position: interactPos,
      prompt: () => (doorEntry.isOpen ? `Close ${label}` : `Open ${label}`),
      priority: 2,
      onInteract: () => {
        doorEntry.isOpen = !doorEntry.isOpen;
        doorEntry.targetAngle = doorEntry.isOpen ? doorEntry.openAngle : 0;
        if (doorEntry.isOpen) {
          blocker.minY = 9999;
          blocker.maxY = 9999;
          return `${label} opened.`;
        }
        blocker.minY = origMinY;
        blocker.maxY = origMaxY;
        return `${label} closed.`;
      }
    });

    return doorEntry;
  }

  /**
   * Builds a walkable steppable interior staircase from y0 to y0 + riseH along Z.
   * dirZ = -1 climbs toward -Z; dirZ = +1 climbs toward +Z.
   */
  _buildStaircase({
    group,
    wx,
    baseY,
    wz,
    rotY,
    centerX,
    zStart,
    zEnd,
    y0,
    riseH,
    stairWidth = 1.5,
    steps = 16
  }) {
    const dirZ = zEnd < zStart ? -1 : 1;
    const totalRun = Math.abs(zEnd - zStart);
    const stepRise = riseH / steps;
    const treadDepth = totalRun / steps;

    const treadGeo = new THREE.BoxGeometry(stairWidth, stepRise, treadDepth + 0.04);
    const nosingGeo = new THREE.BoxGeometry(stairWidth - 0.06, 0.025, 0.07);
    this._disposables.push(treadGeo, nosingGeo);

    const stairGroup = new THREE.Group();
    group.add(stairGroup);
    this._cullableDetails.push({ obj: stairGroup, x: wx, z: wz });

    for (let i = 0; i < steps; i++) {
      const topY = y0 + (i + 1) * stepRise;
      const cz = zStart + dirZ * (i + 0.5) * treadDepth;

      const tread = new THREE.Mesh(treadGeo, this._materials.stairWood);
      tread.position.set(centerX, topY - stepRise * 0.5, cz);
      tread.receiveShadow = true;

      // High-contrast light nosing strip on step edge so downward stairs are clearly visible from above
      const nosing = new THREE.Mesh(nosingGeo, this._materials.limestone);
      nosing.position.set(centerX, topY - 0.01, cz + dirZ * (treadDepth * 0.42));
      stairGroup.add(tread, nosing);

      this._addLocalCollider(
        wx,
        baseY,
        wz,
        rotY,
        centerX,
        topY - Math.max(0.22, stepRise),
        cz,
        stairWidth,
        Math.max(0.22, stepRise),
        treadDepth + 0.04,
        { tag: 'sidewalk', steppable: true }
      );
    }

    // Sloped side handrail along the interior edge of the flight
    const railLen = Math.hypot(totalRun, riseH);
    const railGeo = new THREE.BoxGeometry(0.08, 0.08, railLen);
    this._disposables.push(railGeo);
    const rail = new THREE.Mesh(railGeo, this._materials.darkMetal);
    rail.position.set(centerX + stairWidth * 0.46, y0 + riseH * 0.5 + 0.85, (zStart + zEnd) * 0.5);
    rail.rotation.x = dirZ < 0 ? Math.atan2(riseH, totalRun) : -Math.atan2(riseH, totalRun);
    stairGroup.add(rail);
  }

  /**
   * Builds a solid floor slab partitioned cleanly around an open stairwell cutout
   * `[cutMinX..cutMaxX] x [cutMinZ..cutMaxZ]` so stairs never hit overhead ceiling colliders.
   */
  _buildFloorSlabWithCutout({
    group,
    wx,
    baseY,
    wz,
    rotY,
    slabY,
    slabThick = 0.24,
    minX,
    maxX,
    minZ,
    maxZ,
    cutout,
    material
  }) {
    const rects = [];
    if (!cutout) {
      rects.push([minX, maxX, minZ, maxZ]);
    } else {
      if (cutout.minX > minX + 0.1) rects.push([minX, cutout.minX, minZ, maxZ]);
      if (cutout.maxX < maxX - 0.1) rects.push([cutout.maxX, maxX, minZ, maxZ]);
      const mx0 = Math.max(minX, cutout.minX);
      const mx1 = Math.min(maxX, cutout.maxX);
      if (cutout.minZ > minZ + 0.1) rects.push([mx0, mx1, minZ, cutout.minZ]);
      if (cutout.maxZ < maxZ - 0.1) rects.push([mx0, mx1, cutout.maxZ, maxZ]);
    }

    for (const [x0, x1, z0, z1] of rects) {
      const rw = x1 - x0;
      const rd = z1 - z0;
      if (rw <= 0.08 || rd <= 0.08) continue;
      const rcx = (x0 + x1) * 0.5;
      const rcz = (z0 + z1) * 0.5;
      const geo = new THREE.BoxGeometry(rw, slabThick, rd);
      this._disposables.push(geo);
      const mesh = new THREE.Mesh(geo, material);
      mesh.position.set(rcx, slabY - slabThick * 0.5, rcz);
      mesh.receiveShadow = true;
      mesh.castShadow = true;
      group.add(mesh);

      this._addLocalCollider(wx, baseY, wz, rotY, rcx, slabY - slabThick, rcz, rw, slabThick, rd, {
        tag: 'sidewalk',
        steppable: true
      });
    }
  }

  /**
   * Paints a crisp Rooftop Helipad Deck with 2 Helicopter Parking Spaces (H1 & H2),
   * safety perimeter curbs, and warning beacons, kept clear of the stairwell hatch.
   */
  _buildRooftopHelipad({
    group,
    wx,
    baseY,
    wz,
    rotY,
    roofY,
    deckCenterX = 0,
    deckCenterZ = 0,
    padW,
    padD,
    padId,
    buildingName,
    spotOffsets
  }) {
    const deckGeo = new THREE.BoxGeometry(padW, 0.06, padD);
    this._disposables.push(deckGeo);
    const deck = new THREE.Mesh(deckGeo, this._materials.helipadSurface);
    deck.position.set(deckCenterX, roofY + 0.03, deckCenterZ);
    deck.receiveShadow = true;
    group.add(deck);

    const worldRoofY = baseY + roofY + 0.06;
    this._addLocalCollider(wx, baseY, wz, rotY, deckCenterX, roofY, deckCenterZ, padW, 0.06, padD, {
      tag: 'sidewalk',
      steppable: true
    });

    const ringGeo = new THREE.RingGeometry(2.7, 3.05, 24);
    const barVGeo = new THREE.PlaneGeometry(0.45, 2.8);
    const barHGeo = new THREE.PlaneGeometry(1.75, 0.45);
    const beaconGeo = new THREE.SphereGeometry(0.16, 8, 8);
    this._disposables.push(ringGeo, barVGeo, barHGeo, beaconGeo);

    const spots = [];
    for (const off of spotOffsets) {
      const ring = new THREE.Mesh(ringGeo, this._materials.yellowLine);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(off.lx, roofY + 0.068, off.lz);
      group.add(ring);

      for (const hx of [-0.72, 0.72]) {
        const vb = new THREE.Mesh(barVGeo, this._materials.whiteLine);
        vb.rotation.x = -Math.PI / 2;
        vb.position.set(off.lx + hx, roofY + 0.072, off.lz);
        group.add(vb);
      }
      const hb = new THREE.Mesh(barHGeo, this._materials.whiteLine);
      hb.rotation.x = -Math.PI / 2;
      hb.position.set(off.lx, roofY + 0.072, off.lz);
      group.add(hb);

      for (const [bx, bz] of [
        [-3.2, -3.2],
        [3.2, -3.2],
        [-3.2, 3.2],
        [3.2, 3.2]
      ]) {
        const b = new THREE.Mesh(beaconGeo, this._materials.helipadBeacon);
        b.position.set(off.lx + bx, roofY + 0.14, off.lz + bz);
        group.add(b);
      }

      const worldSpot = new THREE.Vector3(off.lx, 0, off.lz)
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY)
        .add(new THREE.Vector3(wx, 0, wz));
      spots.push({
        id: off.id,
        x: Number(worldSpot.x.toFixed(2)),
        y: Number(worldRoofY.toFixed(2)),
        z: Number(worldSpot.z.toFixed(2)),
        yaw: rotY
      });
    }

    const curbGeo = new THREE.BoxGeometry(0.24, 0.28, padD * 0.85);
    this._disposables.push(curbGeo);
    const curb = new THREE.Mesh(curbGeo, this._materials.yellowLine);
    curb.position.set(deckCenterX - padW * 0.5 + 0.14, roofY + 0.16, deckCenterZ);
    group.add(curb);

    this.helipads.push({
      padId,
      buildingName,
      roofY: Number(worldRoofY.toFixed(2)),
      spots
    });
  }

  build(options = {}) {
    // Register specific landmark, transit & interior zones BEFORE broader district fallbacks
    this._buildRoadGrid();
    this._buildCityPublicLibrary();
    this._buildCentralPark();
    this._buildCitySkyline();
    this._buildBusStops();
    this._buildHarborPort();
    this._buildAirportAndRunway();
    this._buildBeachAndResort();
    this._buildStreetFurnitureAndTrees();

    this.vegetationFactory.finalizeInstancedMeshes();
    this._spawnParkedVehicles(options);

    // Broad fallback zone for the town road grid
    this.collisionSystem.addZone(120, -1, -128, 232, 48, 128, 'OAKWOOD BAY · DOWNTOWN');
    return this.vehicles;
  }

  _buildRoadGrid() {
    // 1. Urban asphalt base covering x = 122..232, z = -126..+126 (avoids river channel x = 73..119)
    const roadBaseGeo = new THREE.PlaneGeometry(110, 252);
    this._disposables.push(roadBaseGeo);
    const roadBase = new THREE.Mesh(roadBaseGeo, this._materials.asphalt);
    roadBase.rotation.x = -Math.PI / 2;
    roadBase.position.set(177, 0, 0);
    roadBase.receiveShadow = true;
    this.group.add(roadBase);

    // Bridge-to-Grand-Ave connector apron (x = 120..124, z = -5.5..+5.5)
    const apronGeo = new THREE.PlaneGeometry(5, 11.5);
    this._disposables.push(apronGeo);
    const apron = new THREE.Mesh(apronGeo, this._materials.asphalt);
    apron.rotation.x = -Math.PI / 2;
    apron.position.set(122, 0.004, 0);
    apron.receiveShadow = true;
    this.group.add(apron);

    // 2. Raised urban city blocks between avenues & streets, with recessed asphalt parking bays
    const xBands = [
      { min: 124, max: 143.7, kind: 'urban' },
      { min: 152.3, max: 215.7, kind: 'midtown' },
      { min: 224.3, max: 231.5, kind: 'coastal' }
    ];
    const zBands = [
      { min: -125, max: -62.3 },
      { min: -53.7, max: -4.5 },
      { min: 4.5, max: 53.7 },
      { min: 62.3, max: 125 }
    ];

    const parkingCutouts = [
      { minX: 162.5, maxX: 171.5, minZ: -8.2, maxZ: -4.5, bayX: 167, bayZ: -6.2, bayW: 8.6, bayD: 3.4, openSide: 'south' },
      { minX: 159.5, maxX: 166.5, minZ: 4.5, maxZ: 8.2, bayX: 163, bayZ: 6.2, bayW: 6.6, bayD: 3.4, openSide: 'north' },
      { minX: 183.5, maxX: 192.5, minZ: 62.3, maxZ: 66.0, bayX: 188, bayZ: 64.1, bayW: 8.6, bayD: 3.4, openSide: 'north' },
      { minX: 224.3, maxX: 228.5, minZ: -46.5, maxZ: -37.5, bayX: 226.2, bayZ: -42, bayW: 3.8, bayD: 8.6, openSide: 'west' },
      { minX: 224.3, maxX: 228.5, minZ: 37.5, maxZ: 46.5, bayX: 226.2, bayZ: 42, bayW: 3.8, bayD: 8.6, openSide: 'west' },
      { minX: 224.3, maxX: 228.5, minZ: 72.0, maxZ: 79.0, bayX: 226.2, bayZ: 75.5, bayW: 3.8, bayD: 6.6, openSide: 'west' }
    ];

    for (const xb of xBands) {
      for (const zb of zBands) {
        const isCentralParkBlock = xb.kind === 'midtown' && zb.min === 4.5;
        const isLibraryBlock = xb.kind === 'midtown' && zb.min === -53.7;
        const isResortFront = xb.kind === 'coastal' && zb.min === -53.7;
        const surfaceKind = isCentralParkBlock
          ? 'park'
          : isLibraryBlock
            ? 'plaza'
            : isResortFront
              ? 'coastal'
              : 'urban';

        const cutout = parkingCutouts.find(
          (c) => c.minX >= xb.min - 0.01 && c.maxX <= xb.max + 0.01 && c.minZ >= zb.min - 0.01 && c.maxZ <= zb.max + 0.01
        );

        if (!cutout) {
          this._createCityBlock(xb.min, xb.max, zb.min, zb.max, surfaceKind);
        } else {
          this._createCityBlockWithParkingBay(xb.min, xb.max, zb.min, zb.max, surfaceKind, cutout);
        }
      }
    }

    this._buildUrbanRoadMarkings();
  }

  _createCityBlockWithParkingBay(minX, maxX, minZ, maxZ, surfaceKind, bay) {
    const subRects = [];
    if (bay.minX > minX + 0.2) subRects.push([minX, bay.minX, minZ, maxZ]);
    if (bay.maxX < maxX - 0.2) subRects.push([bay.maxX, maxX, minZ, maxZ]);
    const midMinX = Math.max(minX, bay.minX);
    const midMaxX = Math.min(maxX, bay.maxX);
    if (bay.minZ > minZ + 0.2) subRects.push([midMinX, midMaxX, minZ, bay.minZ]);
    if (bay.maxZ < maxZ - 0.2) subRects.push([midMinX, midMaxX, bay.maxZ, maxZ]);

    for (const [rx0, rx1, rz0, rz1] of subRects) {
      this._createCityBlock(rx0, rx1, rz0, rz1, surfaceKind);
    }

    const padGeo = new THREE.BoxGeometry(bay.bayW, 0.04, bay.bayD);
    this._disposables.push(padGeo);
    const pad = new THREE.Mesh(padGeo, this._materials.asphalt);
    pad.position.set(bay.bayX, 0.02, bay.bayZ);
    pad.receiveShadow = true;
    this.group.add(pad);

    const lineY = 0.045;
    if (bay.openSide !== 'north') {
      this._addStripe(bay.bayX, bay.bayZ - bay.bayD * 0.48, bay.bayW, 0.1, lineY, this._materials.whiteLine);
    }
    if (bay.openSide !== 'south') {
      this._addStripe(bay.bayX, bay.bayZ + bay.bayD * 0.48, bay.bayW, 0.1, lineY, this._materials.whiteLine);
    }
    if (bay.openSide !== 'west') {
      this._addStripe(bay.bayX - bay.bayW * 0.48, bay.bayZ, 0.1, bay.bayD, lineY, this._materials.whiteLine);
    }
    if (bay.openSide !== 'east') {
      this._addStripe(bay.bayX + bay.bayW * 0.48, bay.bayZ, 0.1, bay.bayD, lineY, this._materials.whiteLine);
    }
  }

  _createCityBlock(minX, maxX, minZ, maxZ, surfaceKind = 'urban') {
    const height = 0.12;
    const width = maxX - minX;
    const depth = maxZ - minZ;
    const cx = (minX + maxX) * 0.5;
    const cz = (minZ + maxZ) * 0.5;

    const baseMat = surfaceKind === 'park' ? this._materials.lawn : this._materials.sidewalk;

    const padGeo = new THREE.BoxGeometry(width, height, depth);
    this._disposables.push(padGeo);
    const pad = new THREE.Mesh(padGeo, baseMat);
    pad.position.set(cx, height * 0.5, cz);
    pad.receiveShadow = true;
    this.group.add(pad);

    const curbW = 0.24;
    const addCurb = (x, z, w, d) => {
      const g = new THREE.BoxGeometry(w, height + 0.01, d);
      this._disposables.push(g);
      const m = new THREE.Mesh(g, this._materials.curb);
      m.position.set(x, (height + 0.01) * 0.5, z);
      m.receiveShadow = true;
      this.group.add(m);
    };
    addCurb(cx, minZ + curbW * 0.5, width, curbW);
    addCurb(cx, maxZ - curbW * 0.5, width, curbW);
    addCurb(minX + curbW * 0.5, cz, curbW, depth);
    addCurb(maxX - curbW * 0.5, cz, curbW, depth);

    if (surfaceKind === 'park') {
      const swW = 3.2;
      const addWalk = (x, z, w, d) => {
        const g = new THREE.BoxGeometry(w, 0.02, d);
        this._disposables.push(g);
        const m = new THREE.Mesh(g, this._materials.sidewalk);
        m.position.set(x, height + 0.01, z);
        m.receiveShadow = true;
        this.group.add(m);
      };
      addWalk(cx, minZ + swW * 0.5, width, swW);
      addWalk(cx, maxZ - swW * 0.5, width, swW);
      addWalk(minX + swW * 0.5, cz, swW, depth - swW * 2);
      addWalk(maxX - swW * 0.5, cz, swW, depth - swW * 2);
    }

    this.collisionSystem.addBoxCollider(minX, 0, minZ, maxX, height, maxZ, {
      tag: 'sidewalk',
      steppable: true
    });
    this.collisionSystem.addMinimapRect(cx, cz, width, depth, 'sidewalk');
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

  _addCrosswalk(cx, cz, alongX, width, length, y) {
    const barCount = 5;
    const spacing = length / (barCount + 0.4);
    for (let i = 0; i < barCount; i++) {
      const off = -length * 0.5 + (i + 0.7) * spacing;
      if (alongX) {
        this._addStripe(cx + off, cz, 0.5, width, y, this._materials.whiteLine);
      } else {
        this._addStripe(cx, cz + off, width, 0.5, y, this._materials.whiteLine);
      }
    }
  }

  _buildUrbanRoadMarkings() {
    const y = 0.014;
    const ewSegments = [
      [126, 142.2],
      [153.8, 214.2],
      [225.8, 231.5]
    ];
    for (const rz of [0, -58, 58]) {
      for (const [x0, x1] of ewSegments) {
        const len = x1 - x0;
        const cx = (x0 + x1) * 0.5;
        this._addStripe(cx, rz - 0.14, len, 0.12, y, this._materials.yellowLine);
        this._addStripe(cx, rz + 0.14, len, 0.12, y, this._materials.yellowLine);
      }
    }

    const nsSegments = [
      [-124, -63.8],
      [-52.2, -5.8],
      [5.8, 52.2],
      [63.8, 124]
    ];
    for (const rx of [148, 220]) {
      for (const [z0, z1] of nsSegments) {
        const len = z1 - z0;
        const cz = (z0 + z1) * 0.5;
        this._addStripe(rx - 0.14, cz, 0.12, len, y, this._materials.yellowLine);
        this._addStripe(rx + 0.14, cz, 0.12, len, y, this._materials.yellowLine);
      }
    }

    for (const ix of [148, 220]) {
      for (const iz of [-58, 0, 58]) {
        this._addCrosswalk(ix - 6.2, iz, false, 2.2, 7.6, y + 0.002);
        this._addCrosswalk(ix + 6.2, iz, false, 2.2, 7.6, y + 0.002);
        this._addCrosswalk(ix, iz - 6.2, true, 2.2, 7.6, y + 0.002);
        this._addCrosswalk(ix, iz + 6.2, true, 2.2, 7.6, y + 0.002);
      }
    }

    this._addCrosswalk(178, 0, false, 2.4, 8.2, y + 0.002);
    this._addCrosswalk(220, 24, true, 2.4, 7.8, y + 0.002);
    this._addCrosswalk(220, -42, true, 2.4, 7.8, y + 0.002);
  }

  _buildCitySkyline() {
    const buildings = [
      // West Riverfront Strip (x = 124..143.7)
      {
        x: 133.5, z: -20, w: 14.0, d: 22.0, floors: 4,
        wallHex: '#9f4f3f', trimColor: 0xe7dfd3, glassTint: '#1f3649',
        awningColor: 0x166534, facing: 'east', name: 'HARBOR TOWER',
        hasHelipad: true, padId: 'harbor_tower_pad'
      },
      {
        x: 133.5, z: -42, w: 12.5, d: 14, floors: 3,
        wallHex: '#4f6478', trimColor: 0xd1d5db, glassTint: '#18344a',
        awningColor: 0x1d4ed8, facing: 'east', name: 'RIVERFRONT OFFICES'
      },
      {
        x: 133.5, z: 18, w: 12.5, d: 14, floors: 3,
        wallHex: '#c87d55', trimColor: 0xf4efe6, glassTint: '#243b4a',
        awningColor: 0xb91c1c, facing: 'east', name: 'BAYVIEW LOFTS'
      },
      {
        x: 133.5, z: 39, w: 12.5, d: 13, floors: 2,
        wallHex: '#d4b483', trimColor: 0x334155, glassTint: '#1e3a52',
        awningColor: 0x0f766e, facing: 'east', name: 'MARKET CORNER'
      },
      {
        x: 133.5, z: -84, w: 13, d: 18, floors: 3,
        wallHex: '#b8b2a6', trimColor: 0x374151, glassTint: '#1a364d',
        awningColor: 0x1e3a8a, facing: 'east', name: 'NORTHGATE SUITES'
      },
      {
        x: 133.5, z: 84, w: 13, d: 18, floors: 3,
        wallHex: '#93a89b', trimColor: 0xf1efe9, glassTint: '#1e3a52',
        awningColor: 0x9a3412, facing: 'east', name: 'HARBOR PLAZA'
      },

      // North Midtown Block (x = 152.3..215.7, z = -125..-62.3)
      {
        x: 168, z: -86, w: 22, d: 18, floors: 5,
        wallHex: '#3f5a73', trimColor: 0xe2e8f0, glassTint: '#38bdf8',
        awningColor: 0x0369a1, facing: 'south', name: 'GRAND CIVIC TOWER',
        hasHelipad: true, padId: 'grand_civic_tower_pad'
      },
      {
        x: 198, z: -86, w: 20, d: 18, floors: 3,
        wallHex: '#8f4739', trimColor: 0xe7dfd3, glassTint: '#1d3242',
        awningColor: 0x7c2d12, facing: 'south', name: 'MIDTOWN RESIDENCES'
      },

      // Library Block Flanking Buildings (x = 152.3..215.7, z = -53.7..-4.5)
      {
        x: 158.8, z: -18, w: 9.6, d: 12, floors: 2,
        wallHex: '#d8c7ab', trimColor: 0x3b2f26, glassTint: '#253d4f',
        awningColor: 0x991b1b, facing: 'south', name: 'BOOKSHOP & CAFE'
      },
      {
        x: 206.2, z: -28, w: 11.2, d: 18, floors: 2,
        wallHex: '#cfc8ba', trimColor: 0x475569, glassTint: '#1f3b52',
        awningColor: 0x0f766e, facing: 'west', name: 'CIVIC GALLERY'
      },

      // South Midtown Block (x = 152.3..215.7, z = +62.3..+125)
      {
        x: 168, z: 86, w: 20, d: 18, floors: 3,
        wallHex: '#e3dcd0', trimColor: 0x1e3a5f, glassTint: '#254a66',
        awningColor: 0x1e40af, facing: 'north', name: 'MARINA APARTMENTS'
      },
      {
        x: 198, z: 86, w: 22, d: 18, floors: 2,
        wallHex: '#d48c6a', trimColor: 0xf8fafc, glassTint: '#264359',
        awningColor: 0x0d9488, facing: 'north', name: 'SUNSET BISTRO'
      }
    ];

    for (const spec of buildings) {
      this._createEnterableCityBuilding(spec);
    }
  }

  _createEnterableCityBuilding(spec) {
    const {
      x,
      z,
      w,
      d,
      floors,
      wallHex,
      trimColor,
      glassTint,
      awningColor,
      facing = 'south',
      name = 'TOWN BUILDING',
      hasHelipad = false,
      padId = null
    } = spec;

    const baseY = 0.12;
    const floorH = 3.4;
    const explorableFloors = hasHelipad ? floors : Math.min(floors, 3);
    const totalH = explorableFloors * floorH;
    const rotY =
      facing === 'south'
        ? 0
        : facing === 'north'
          ? Math.PI
          : facing === 'east'
            ? Math.PI / 2
            : -Math.PI / 2;

    const localW = facing === 'east' || facing === 'west' ? d : w;
    const localD = facing === 'east' || facing === 'west' ? w : d;
    const wt = 0.34;
    const inW = localW - wt * 2;
    const inD = localD - wt * 2;

    const group = new THREE.Group();
    group.position.set(x, baseY, z);
    group.rotation.y = rotY;

    const facadeTex = this._getFacadeTexture(wallHex, glassTint, Math.max(4, Math.round(localW / 2.6)), explorableFloors + 1);
    const wallMat = new THREE.MeshStandardMaterial({ map: facadeTex, roughness: 0.78 });
    const trimMat = new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.65 });
    const awningMat = new THREE.MeshStandardMaterial({ color: awningColor, roughness: 0.6 });
    this._disposables.push(wallMat, trimMat, awningMat);

    // 1. Ground Floor Slab (steppable y = 0.12 above sidewalk -> world y = 0.24)
    const groundSlabGeo = new THREE.BoxGeometry(localW, 0.12, localD);
    this._disposables.push(groundSlabGeo);
    const groundSlab = new THREE.Mesh(groundSlabGeo, this._materials.interiorFloor);
    groundSlab.position.y = 0.06;
    groundSlab.receiveShadow = true;
    group.add(groundSlab);
    this._addLocalCollider(x, baseY, z, rotY, 0, 0, 0, localW, 0.12, localD, {
      tag: 'sidewalk',
      steppable: true
    });

    // 2. Hollow Exterior Walls (Back, Left, Right, Front split around closed doorway)
    const backWallGeo = new THREE.BoxGeometry(localW, totalH, wt);
    const sideWallGeo = new THREE.BoxGeometry(wt, totalH, localD);
    this._disposables.push(backWallGeo, sideWallGeo);

    const backWall = new THREE.Mesh(backWallGeo, wallMat);
    backWall.position.set(0, totalH * 0.5, -localD * 0.5 + wt * 0.5);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    const leftWall = new THREE.Mesh(sideWallGeo, wallMat);
    leftWall.position.set(-localW * 0.5 + wt * 0.5, totalH * 0.5, 0);
    leftWall.castShadow = true;
    leftWall.receiveShadow = true;
    const rightWall = new THREE.Mesh(sideWallGeo, wallMat);
    rightWall.position.set(localW * 0.5 - wt * 0.5, totalH * 0.5, 0);
    rightWall.castShadow = true;
    rightWall.receiveShadow = true;
    group.add(backWall, leftWall, rightWall);

    this._addLocalCollider(x, baseY, z, rotY, 0, 0, -localD * 0.5 + wt * 0.5, localW, totalH, wt, {
      tag: 'building',
      steppable: false
    });
    this._addLocalCollider(x, baseY, z, rotY, -localW * 0.5 + wt * 0.5, 0, 0, wt, totalH, localD, {
      tag: 'building',
      steppable: false
    });
    this._addLocalCollider(x, baseY, z, rotY, localW * 0.5 - wt * 0.5, 0, 0, wt, totalH, localD, {
      tag: 'building',
      steppable: false
    });

    // Front wall (+localD * 0.5) split around central doorway (width 2.0m, height 2.65m)
    const doorW = 2.0;
    const doorH = 2.65;
    const sideFrontW = (localW - doorW) * 0.5;
    const frontZ = localD * 0.5 - wt * 0.5;

    const frontSideGeo = new THREE.BoxGeometry(sideFrontW, totalH, wt);
    const frontHeaderGeo = new THREE.BoxGeometry(doorW, totalH - doorH, wt);
    this._disposables.push(frontSideGeo, frontHeaderGeo);

    for (const sx of [-1, 1]) {
      const fx = sx * (doorW * 0.5 + sideFrontW * 0.5);
      const fw = new THREE.Mesh(frontSideGeo, wallMat);
      fw.position.set(fx, totalH * 0.5, frontZ);
      fw.castShadow = true;
      fw.receiveShadow = true;
      group.add(fw);
      this._addLocalCollider(x, baseY, z, rotY, fx, 0, frontZ, sideFrontW, totalH, wt, {
        tag: 'building',
        steppable: false
      });
    }

    const header = new THREE.Mesh(frontHeaderGeo, wallMat);
    header.position.set(0, doorH + (totalH - doorH) * 0.5, frontZ);
    header.castShadow = true;
    group.add(header);
    this._addLocalCollider(x, baseY, z, rotY, 0, doorH, frontZ, doorW, totalH - doorH, wt, {
      tag: 'building',
      steppable: false
    });

    // Storefront awning + glass accents flanking doorway + building nameplate
    const awningGeo = new THREE.BoxGeometry(localW * 0.78, 0.16, 1.45);
    const winGeo = new THREE.BoxGeometry(Math.max(1.2, sideFrontW - 1.1), 1.9, 0.08);
    this._disposables.push(awningGeo, winGeo);

    const awning = new THREE.Mesh(awningGeo, awningMat);
    awning.position.set(0, 2.95, localD * 0.5 + 0.72);
    awning.rotation.x = 0.24;
    awning.castShadow = true;
    group.add(awning);

    for (const sx of [-1, 1]) {
      if (sideFrontW > 1.8) {
        const win = new THREE.Mesh(winGeo, this._materials.atriumGlow);
        win.position.set(sx * (doorW * 0.5 + sideFrontW * 0.5), 1.45, localD * 0.5 + 0.04);
        group.add(win);
      }
    }

    const sign = this._makeSignMesh(name, '#1e293b', '#e2e8f0', '#ffffff', Math.min(5.2, localW * 0.55), 0.72, 0.1);
    sign.position.set(0, 3.45, localD * 0.5 + 0.08);
    group.add(sign);

    // 3. Closed Interactive Front Door
    this._registerInteractiveDoor({
      group,
      wx: x,
      baseY,
      wz: z,
      rotY,
      lx: 0,
      ly: 0.12,
      lz: frontZ,
      width: doorW - 0.1,
      height: doorH - 0.15,
      label: `${name} Door`
    });

    // 4. Switchback Stairwell + Multi-Floor Slabs + Interior Lights & Props
    const stairBoxW = 3.55;
    const stairMinX = -localW * 0.5 + wt;
    const lane1X = stairMinX + 0.85;
    const lane2X = stairMinX + 2.65;
    const zBackLand = -inD * 0.5 + 1.25;
    const zFrontLand = Math.min(inD * 0.5 - 1.4, zBackLand + 5.6);
    const stairCutout = {
      minX: stairMinX,
      maxX: stairMinX + stairBoxW,
      minZ: zBackLand,
      maxZ: zFrontLand
    };

    const lightGeo = new THREE.BoxGeometry(1.6, 0.06, 1.0);
    const deskGeo = new THREE.BoxGeometry(2.2, 0.8, 0.9);
    const sofaGeo = new THREE.BoxGeometry(2.0, 0.74, 0.88);
    this._disposables.push(lightGeo, deskGeo, sofaGeo);

    for (let fl = 0; fl < explorableFloors; fl++) {
      const floorY = 0.12 + fl * floorH;
      const nextY = 0.12 + (fl + 1) * floorH;
      const isGoingNorth = fl % 2 === 0;
      const climbToRoof = fl === explorableFloors - 1 && hasHelipad;

      // Furnish right half of each interior floor cleanly away from stairwell & front doorway
      const furnX = Math.max(1.2, localW * 0.22);
      const ceilLamp = new THREE.Mesh(lightGeo, this._materials.ceilingGlow);
      ceilLamp.position.set(0.6, floorY + floorH - 0.3, 0);
      group.add(ceilLamp);

      const desk = new THREE.Mesh(deskGeo, this._materials.stairWood);
      desk.position.set(furnX, floorY + 0.4, -inD * 0.22);
      desk.castShadow = true;
      const sofa = new THREE.Mesh(sofaGeo, this._materials.furnitureFabric);
      sofa.position.set(furnX, floorY + 0.37, inD * 0.16);
      sofa.castShadow = true;
      group.add(desk, sofa);

      this._addLocalCollider(x, baseY, z, rotY, furnX, floorY, -inD * 0.22, 2.2, 0.8, 0.9, {
        tag: 'furniture',
        steppable: false
      });

      // Build staircase up to next floor (or up to Rooftop Helipad Deck if hasHelipad!)
      if (fl < explorableFloors - 1 || climbToRoof) {
        this._buildStaircase({
          group,
          wx: x,
          baseY,
          wz: z,
          rotY,
          centerX: isGoingNorth ? lane1X : lane2X,
          zStart: isGoingNorth ? zFrontLand : zBackLand,
          zEnd: isGoingNorth ? zBackLand : zFrontLand,
          y0: floorY,
          riseH: floorH,
          stairWidth: 1.45,
          steps: 16
        });

        // Build upper floor slab / roof slab with open stairwell cutout
        const isRoofSlab = fl === explorableFloors - 1;
        this._buildFloorSlabWithCutout({
          group,
          wx: x,
          baseY,
          wz: z,
          rotY,
          slabY: nextY,
          slabThick: 0.24,
          minX: -localW * 0.5,
          maxX: localW * 0.5,
          minZ: -localD * 0.5,
          maxZ: localD * 0.5,
          cutout: stairCutout,
          material: isRoofSlab ? trimMat : this._materials.interiorFloor
        });

        // Interior stairwell safety rail on upper floor
        const railGeo = new THREE.BoxGeometry(0.1, 0.95, zFrontLand - zBackLand);
        this._disposables.push(railGeo);
        const rail = new THREE.Mesh(railGeo, this._materials.darkMetal);
        rail.position.set(stairCutout.maxX + 0.08, nextY + 0.48, (zBackLand + zFrontLand) * 0.5);
        group.add(rail);
      } else {
        // Non-helipad sealed top roof slab + parapet + rooftop AC props
        const roofGeo = new THREE.BoxGeometry(localW + 0.3, 0.3, localD + 0.3);
        const parapetGeo = new THREE.BoxGeometry(localW + 0.4, 0.55, localD + 0.4);
        const acGeo = new THREE.BoxGeometry(1.4, 0.85, 1.2);
        this._disposables.push(roofGeo, parapetGeo, acGeo);

        const roof = new THREE.Mesh(roofGeo, trimMat);
        roof.position.y = totalH + 0.15;
        roof.castShadow = true;
        const parapet = new THREE.Mesh(parapetGeo, trimMat);
        parapet.position.y = totalH + 0.45;
        const ac = new THREE.Mesh(acGeo, this._materials.hvacMetal);
        ac.position.set(localW * 0.2, totalH + 0.75, -localD * 0.2);
        group.add(roof, parapet, ac);
      }
    }

    // 5. Optional Rooftop Helipad Deck (2 side-by-side Helicopter Parking Spaces H1 & H2, clear of stairwell hatch)
    if (hasHelipad) {
      const roofY = 0.12 + totalH;
      const openLeft = stairCutout.maxX + 0.4;
      const openRight = localW * 0.5;
      const padW = openRight - openLeft;
      const deckCenterX = (openLeft + openRight) * 0.5;
      this._buildRooftopHelipad({
        group,
        wx: x,
        baseY,
        wz: z,
        rotY,
        roofY,
        deckCenterX,
        deckCenterZ: 0,
        padW,
        padD: localD,
        padId: padId || `${name.toLowerCase().replace(/\s+/g, '_')}_pad`,
        buildingName: name,
        spotOffsets: [
          { id: 'H1', lx: deckCenterX - 4.3, lz: 0 },
          { id: 'H2', lx: deckCenterX + 4.5, lz: 0 }
        ]
      });
    }

    this.group.add(group);
    this.collisionSystem.addOcclusionMesh(group);
    this.collisionSystem.addMinimapRect(x, z, w, d, 'building');

    // Register interior zone BEFORE broad downtown zone
    this.collisionSystem.addZone(
      x - w * 0.46,
      baseY,
      z - d * 0.46,
      x + w * 0.46,
      baseY + totalH,
      z + d * 0.46,
      `INSIDE · ${name}`
    );
  }

  _buildCityPublicLibrary() {
    // Centered at x = 178, z = -34 facing South toward Grand Ave (z = 0)
    const cx = 178;
    const cz = -34;
    const baseY = 0.12;
    const group = new THREE.Group();
    group.position.set(cx, baseY, cz);

    // 1. Paved Library Reading Plaza
    const plazaGeo = new THREE.BoxGeometry(30, 0.04, 38);
    this._disposables.push(plazaGeo);
    const plaza = new THREE.Mesh(plazaGeo, this._materials.limestone);
    plaza.position.set(0, 0.02, 10.5);
    plaza.receiveShadow = true;
    group.add(plaza);

    // 2. Grand Stepped Entrance (4 wide limestone steps rising from y=0.12 to y=0.72)
    const stepBaseZ = 9.5;
    for (let s = 0; s < 4; s++) {
      const stepW = 16 - s * 0.5;
      const stepD = 4.2 - s * 0.85;
      const stepH = 0.15;
      const sy = (s + 0.5) * stepH;
      const sz = stepBaseZ - s * 0.42;
      const stepGeo = new THREE.BoxGeometry(stepW, stepH, stepD);
      this._disposables.push(stepGeo);
      const step = new THREE.Mesh(stepGeo, this._materials.marble);
      step.position.set(0, sy, sz);
      step.receiveShadow = true;
      step.castShadow = true;
      group.add(step);

      this.collisionSystem.addBoxCollider(
        cx - stepW * 0.5,
        baseY,
        cz + sz - stepD * 0.5,
        cx + stepW * 0.5,
        baseY + (s + 1) * stepH,
        cz + sz + stepD * 0.5,
        { tag: 'sidewalk', steppable: true }
      );
    }

    // 3. Raised Portico Podium (y = 0.72)
    const libW = 22;
    const libD = 14;
    const podiumH = 0.6;
    const podiumGeo = new THREE.BoxGeometry(libW + 2.4, podiumH, libD + 3.2);
    this._disposables.push(podiumGeo);
    const podium = new THREE.Mesh(podiumGeo, this._materials.limestone);
    podium.position.set(0, podiumH * 0.5, 0.6);
    podium.receiveShadow = true;
    podium.castShadow = true;
    group.add(podium);

    this.collisionSystem.addBoxCollider(
      cx - (libW + 2.4) * 0.5,
      baseY,
      cz + 0.6 - (libD + 3.2) * 0.5,
      cx + (libW + 2.4) * 0.5,
      baseY + podiumH,
      cz + 0.6 + (libD + 3.2) * 0.5,
      { tag: 'sidewalk', steppable: true }
    );

    // 4. Hollow 2-Floor Library Hall (Floor 1 at y = podiumH, Floor 2 Reading Mezzanine at y = podiumH + 3.6)
    const hallH = 8.4;
    const mezzY = podiumH + 3.6;
    const wt = 0.4;
    const backGeo = new THREE.BoxGeometry(libW, hallH, wt);
    const sideGeo = new THREE.BoxGeometry(wt, hallH, libD);
    const frontSideGeo = new THREE.BoxGeometry((libW - 2.6) * 0.5, hallH, wt);
    const frontTopGeo = new THREE.BoxGeometry(2.6, hallH - 2.75, wt);
    const entabGeo = new THREE.BoxGeometry(libW + 1.2, 1.35, libD + 3.4);
    this._disposables.push(backGeo, sideGeo, frontSideGeo, frontTopGeo, entabGeo);

    const backWall = new THREE.Mesh(backGeo, this._materials.limestone);
    backWall.position.set(0, podiumH + hallH * 0.5, -libD * 0.5 + wt * 0.5);
    backWall.castShadow = true;
    backWall.receiveShadow = true;

    const leftWall = new THREE.Mesh(sideGeo, this._materials.limestone);
    leftWall.position.set(-libW * 0.5 + wt * 0.5, podiumH + hallH * 0.5, 0);
    leftWall.castShadow = true;

    const rightWall = new THREE.Mesh(sideGeo, this._materials.limestone);
    rightWall.position.set(libW * 0.5 - wt * 0.5, podiumH + hallH * 0.5, 0);
    rightWall.castShadow = true;

    group.add(backWall, leftWall, rightWall);
    this._addLocalCollider(cx, baseY, cz, 0, 0, podiumH, -libD * 0.5 + wt * 0.5, libW, hallH, wt, { tag: 'building', steppable: false });
    this._addLocalCollider(cx, baseY, cz, 0, -libW * 0.5 + wt * 0.5, podiumH, 0, wt, hallH, libD, { tag: 'building', steppable: false });
    this._addLocalCollider(cx, baseY, cz, 0, libW * 0.5 - wt * 0.5, podiumH, 0, wt, hallH, libD, { tag: 'building', steppable: false });

    const frontZ = libD * 0.5 - wt * 0.5;
    for (const sx of [-1, 1]) {
      const fx = sx * (1.3 + (libW - 2.6) * 0.25);
      const fw = new THREE.Mesh(frontSideGeo, this._materials.limestone);
      fw.position.set(fx, podiumH + hallH * 0.5, frontZ);
      fw.castShadow = true;
      group.add(fw);
      this._addLocalCollider(cx, baseY, cz, 0, fx, podiumH, frontZ, (libW - 2.6) * 0.5, hallH, wt, {
        tag: 'building',
        steppable: false
      });

      // Atrium glass facade panes
      const paneGeo = new THREE.BoxGeometry(3.2, hallH - 2.0, 0.14);
      this._disposables.push(paneGeo);
      const pane = new THREE.Mesh(paneGeo, this._materials.atriumGlow);
      pane.position.set(sx * 3.1, podiumH + (hallH - 1.2) * 0.5, libD * 0.5 + 0.04);
      group.add(pane);
    }

    const frontTop = new THREE.Mesh(frontTopGeo, this._materials.atriumGlow);
    frontTop.position.set(0, podiumH + 2.75 + (hallH - 2.75) * 0.5, frontZ);
    const entablature = new THREE.Mesh(entabGeo, this._materials.marble);
    entablature.position.set(0, podiumH + hallH + 0.65, 0.8);
    entablature.castShadow = true;
    group.add(frontTop, entablature);

    this._addLocalCollider(cx, baseY, cz, 0, 0, podiumH + 2.75, frontZ, 2.6, hallH - 2.75, wt, {
      tag: 'building',
      steppable: false
    });

    // Closed Interactive Library Front Door
    this._registerInteractiveDoor({
      group,
      wx: cx,
      baseY,
      wz: cz,
      rotY: 0,
      lx: 0,
      ly: podiumH,
      lz: frontZ,
      width: 2.4,
      height: 2.65,
      label: 'Library Door',
      isDoubleGlass: true
    });

    // Floor 1 Interior: Marble Floor, Circulation Desk, Bookshelves & Warm Lights
    const floor1Geo = new THREE.BoxGeometry(libW - wt * 2, 0.06, libD - wt * 2);
    const circDeskGeo = new THREE.BoxGeometry(4.2, 1.0, 1.2);
    const shelfGeo = new THREE.BoxGeometry(3.6, 2.35, 0.65);
    const tableGeo = new THREE.BoxGeometry(2.6, 0.78, 1.3);
    const ceilGlowGeo = new THREE.BoxGeometry(4.4, 0.08, 2.4);
    this._disposables.push(floor1Geo, circDeskGeo, shelfGeo, tableGeo, ceilGlowGeo);

    const floor1 = new THREE.Mesh(floor1Geo, this._materials.marble);
    floor1.position.y = podiumH + 0.03;
    floor1.receiveShadow = true;
    group.add(floor1);
    this._addLocalCollider(cx, baseY, cz, 0, 0, podiumH, 0, libW - wt * 2, 0.06, libD - wt * 2, {
      tag: 'sidewalk',
      steppable: true
    });

    const circDesk = new THREE.Mesh(circDeskGeo, this._materials.bookshelf);
    circDesk.position.set(3.2, podiumH + 0.5, 2.6);
    circDesk.castShadow = true;
    group.add(circDesk);
    this._addLocalCollider(cx, baseY, cz, 0, 3.2, podiumH, 2.6, 4.2, 1.0, 1.2, { tag: 'desk', steppable: false });

    for (const [bx, bz] of [
      [6.8, -3.5],
      [6.8, -0.5],
      [2.0, -3.8],
      [-2.8, -3.8]
    ]) {
      const shelf = new THREE.Mesh(shelfGeo, this._materials.bookshelf);
      shelf.position.set(bx, podiumH + 1.18, bz);
      shelf.castShadow = true;
      group.add(shelf);
      this._addLocalCollider(cx, baseY, cz, 0, bx, podiumH, bz, 3.6, 2.35, 0.65, { tag: 'bookshelf', steppable: false });
    }

    const ceilGlow = new THREE.Mesh(ceilGlowGeo, this._materials.ceilingGlow);
    ceilGlow.position.set(0, podiumH + hallH - 0.12, 0);
    group.add(ceilGlow);

    // Grand Staircase to Floor 2 Reading Mezzanine (left wing, climbing -Z)
    this._buildStaircase({
      group,
      wx: cx,
      baseY,
      wz: cz,
      rotY: 0,
      centerX: -8.2,
      zStart: 3.2,
      zEnd: -3.2,
      y0: podiumH + 0.06,
      riseH: 3.54,
      stairWidth: 1.8,
      steps: 16
    });

    // Floor 2 Reading Mezzanine (covers back & right side, leaving front atrium & stairwell open)
    this._buildFloorSlabWithCutout({
      group,
      wx: cx,
      baseY,
      wz: cz,
      rotY: 0,
      slabY: mezzY,
      slabThick: 0.24,
      minX: -libW * 0.5 + wt,
      maxX: libW * 0.5 - wt,
      minZ: -libD * 0.5 + wt,
      maxZ: 2.2,
      cutout: { minX: -9.4, maxX: -7.0, minZ: -3.3, maxZ: 2.2 },
      material: this._materials.stairWood
    });

    // Mezzanine safety railing overlooking front atrium & stairwell
    const mezzRailGeo = new THREE.BoxGeometry(16.8, 0.95, 0.12);
    this._disposables.push(mezzRailGeo);
    const mezzRail = new THREE.Mesh(mezzRailGeo, this._materials.darkMetal);
    mezzRail.position.set(1.4, mezzY + 0.48, 2.1);
    group.add(mezzRail);
    this._addLocalCollider(cx, baseY, cz, 0, 1.4, mezzY, 2.1, 16.8, 0.95, 0.12, { tag: 'guardrail', steppable: false });

    // Mezzanine Reading Tables & Upstairs Bookshelves
    for (const tx of [-2.4, 3.2, 7.6]) {
      const rTable = new THREE.Mesh(tableGeo, this._materials.bookshelf);
      rTable.position.set(tx, mezzY + 0.39, -0.4);
      rTable.castShadow = true;
      group.add(rTable);
      this._addLocalCollider(cx, baseY, cz, 0, tx, mezzY, -0.4, 2.6, 0.78, 1.3, { tag: 'table', steppable: false });
    }
    for (const bx of [-3.0, 2.4, 7.4]) {
      const uShelf = new THREE.Mesh(shelfGeo, this._materials.bookshelf);
      uShelf.position.set(bx, mezzY + 1.18, -4.6);
      uShelf.castShadow = true;
      group.add(uShelf);
      this._addLocalCollider(cx, baseY, cz, 0, bx, mezzY, -4.6, 3.6, 2.35, 0.65, { tag: 'bookshelf', steppable: false });
    }

    // 5. Classical Portico Columns
    const colGeo = new THREE.CylinderGeometry(0.42, 0.48, hallH, 12);
    const capGeo = new THREE.BoxGeometry(1.15, 0.35, 1.15);
    this._disposables.push(colGeo, capGeo);

    for (const colX of [-8.2, -4.9, -1.7, 1.7, 4.9, 8.2]) {
      const col = new THREE.Mesh(colGeo, this._materials.marble);
      col.position.set(colX, podiumH + hallH * 0.5, libD * 0.5 + 1.45);
      col.castShadow = true;
      col.receiveShadow = true;

      const cap = new THREE.Mesh(capGeo, this._materials.marble);
      cap.position.set(colX, podiumH + hallH - 0.15, libD * 0.5 + 1.45);
      group.add(col, cap);

      this.collisionSystem.addBoxCollider(
        cx + colX - 0.55,
        baseY + podiumH,
        cz + libD * 0.5 + 1.45 - 0.55,
        cx + colX + 0.55,
        baseY + podiumH + hallH,
        cz + libD * 0.5 + 1.45 + 0.55,
        { tag: 'column', steppable: false }
      );
    }

    // 6. Pediment, Dome & Signboard
    const pedGeo = new THREE.ConeGeometry(9.6, 2.8, 4);
    const domeGeo = new THREE.SphereGeometry(3.8, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
    this._disposables.push(pedGeo, domeGeo);

    const pediment = new THREE.Mesh(pedGeo, this._materials.marble);
    pediment.rotation.y = Math.PI / 4;
    pediment.scale.set(1.65, 1, 0.36);
    pediment.position.set(0, podiumH + hallH + 2.6, libD * 0.5 + 0.65);
    pediment.castShadow = true;

    const dome = new THREE.Mesh(domeGeo, this._materials.atriumGlow);
    dome.position.set(0, podiumH + hallH + 1.2, -0.8);
    group.add(pediment, dome);

    const sign = this._makeSignMesh(
      'OAKWOOD BAY · PUBLIC LIBRARY',
      '#1e3a5f',
      '#fde68a',
      '#ffffff',
      11.5,
      1.3,
      0.18
    );
    sign.position.set(0, podiumH + hallH + 0.68, libD * 0.5 + 2.55);
    group.add(sign);

    // 7. Outdoor Reading Plaza Benches & Trees
    this.propFactory.createParkBench(cx - 8.8, cz + 15.5, 0);
    this.propFactory.createParkBench(cx + 8.8, cz + 15.5, 0);
    this.propFactory.createParkBench(cx - 8.8, cz + 21.5, Math.PI);
    this.propFactory.createParkBench(cx + 8.8, cz + 21.5, Math.PI);

    this.vegetationFactory.addMatureTree(cx - 12.2, cz + 12.5, 1.05, 'maple', baseY);
    this.vegetationFactory.addMatureTree(cx + 12.2, cz + 12.5, 1.05, 'oak', baseY);
    this.vegetationFactory.addMatureTree(cx - 12.2, cz + 23.0, 1.0, 'birch', baseY);
    this.vegetationFactory.addMatureTree(cx + 12.2, cz + 23.0, 1.0, 'maple', baseY);

    this.vegetationFactory.addFlowerBed(cx - 7.5, cz + 11.2, 4.2, 1.2, baseY + 0.04);
    this.vegetationFactory.addFlowerBed(cx + 7.5, cz + 11.2, 4.2, 1.2, baseY + 0.04);

    this.group.add(group);
    this.collisionSystem.addOcclusionMesh(group);
    this.collisionSystem.addMinimapRect(cx, cz, libW, libD, 'building');

    // Interior zone registered BEFORE outer Library plaza zone
    this.collisionSystem.addZone(
      cx - libW * 0.46,
      baseY + podiumH - 0.1,
      cz - libD * 0.46,
      cx + libW * 0.46,
      baseY + podiumH + hallH,
      cz + libD * 0.46,
      'INSIDE · OAKWOOD BAY LIBRARY'
    );
    this.collisionSystem.addZone(163, 0, -47, 193, 16, -6, 'OAKWOOD BAY · CITY LIBRARY');
  }

  _buildCentralPark() {
    const cx = 180;
    const cz = 30;
    const parkW = 46;
    const parkD = 42;
    const baseY = 0.14;
    const group = new THREE.Group();
    group.position.set(cx, baseY, cz);

    const ewPathGeo = new THREE.BoxGeometry(parkW, 0.03, 3.4);
    const nsPathGeo = new THREE.BoxGeometry(3.4, 0.03, parkD);
    const plazaDiscGeo = new THREE.CylinderGeometry(8.6, 8.8, 0.04, 24);
    this._disposables.push(ewPathGeo, nsPathGeo, plazaDiscGeo);

    const ewPath = new THREE.Mesh(ewPathGeo, this._materials.limestone);
    ewPath.position.y = 0.015;
    ewPath.receiveShadow = true;
    const nsPath = new THREE.Mesh(nsPathGeo, this._materials.limestone);
    nsPath.position.y = 0.015;
    nsPath.receiveShadow = true;
    const plazaDisc = new THREE.Mesh(plazaDiscGeo, this._materials.limestone);
    plazaDisc.position.y = 0.02;
    plazaDisc.receiveShadow = true;
    group.add(ewPath, nsPath, plazaDisc);

    // Central Multi-Tier Fountain
    const basinOuterGeo = new THREE.CylinderGeometry(3.7, 3.9, 0.65, 20);
    const waterPoolGeo = new THREE.CylinderGeometry(3.25, 3.25, 0.56, 20);
    const pedGeo = new THREE.CylinderGeometry(0.65, 0.9, 1.8, 12);
    const bowlGeo = new THREE.CylinderGeometry(1.75, 0.75, 0.45, 16);
    const topSpoutGeo = new THREE.CylinderGeometry(0.32, 0.52, 1.1, 12);
    const jetGeo = new THREE.CylinderGeometry(0.14, 0.34, 1.55, 10);
    const sprayRingGeo = new THREE.TorusGeometry(1.4, 0.12, 8, 20);
    this._disposables.push(basinOuterGeo, waterPoolGeo, pedGeo, bowlGeo, topSpoutGeo, jetGeo, sprayRingGeo);

    const basin = new THREE.Mesh(basinOuterGeo, this._materials.marble);
    basin.position.y = 0.32;
    basin.castShadow = true;
    basin.receiveShadow = true;
    const fountainWater = new THREE.Mesh(waterPoolGeo, this._materials.poolWater);
    fountainWater.position.y = 0.38;
    this._fountainWater = fountainWater;
    const ped = new THREE.Mesh(pedGeo, this._materials.marble);
    ped.position.y = 1.1;
    ped.castShadow = true;
    const bowl = new THREE.Mesh(bowlGeo, this._materials.marble);
    bowl.position.y = 1.95;
    bowl.castShadow = true;
    const topSpout = new THREE.Mesh(topSpoutGeo, this._materials.marble);
    topSpout.position.y = 2.6;
    topSpout.castShadow = true;
    const topJet = new THREE.Mesh(jetGeo, this._materials.fountainJet);
    topJet.position.y = 3.65;
    this._fountainJets.push({ mesh: topJet, baseY: 3.65, phase: 0 });
    const ringJet = new THREE.Mesh(sprayRingGeo, this._materials.fountainJet);
    ringJet.rotation.x = Math.PI / 2;
    ringJet.position.y = 1.55;
    this._fountainJets.push({ mesh: ringJet, baseY: 1.55, phase: 1.6, isRing: true });

    group.add(basin, fountainWater, ped, bowl, topSpout, topJet, ringJet);
    this.collisionSystem.addBoxCollider(cx - 3.9, baseY, cz - 3.9, cx + 3.9, baseY + 2.8, cz + 3.9, {
      tag: 'fountain',
      steppable: false
    });

    this._buildParkPergola(cx - 14, cz - 11, baseY);
    this._buildParkPergola(cx + 14, cz + 11, baseY);

    for (const [fx, fz, fw, fd] of [
      [cx - 8.5, cz - 8.5, 4.2, 2.2],
      [cx + 8.5, cz - 8.5, 4.2, 2.2],
      [cx - 8.5, cz + 8.5, 4.2, 2.2],
      [cx + 8.5, cz + 8.5, 4.2, 2.2],
      [cx - 16, cz + 12, 3.6, 2.0],
      [cx + 16, cz - 12, 3.6, 2.0]
    ]) {
      this.vegetationFactory.addFlowerBed(fx, fz, fw, fd, baseY);
    }

    this.propFactory.createParkBench(cx - 6.4, cz - 2.4, Math.PI / 2);
    this.propFactory.createParkBench(cx + 6.4, cz + 2.4, -Math.PI / 2);
    this.propFactory.createParkBench(cx - 2.4, cz + 6.4, Math.PI);
    this.propFactory.createParkBench(cx + 2.4, cz - 6.4, 0);
    this.propFactory.createParkBench(cx - 14.5, cz + 2.6, Math.PI);
    this.propFactory.createParkBench(cx + 14.5, cz - 2.6, 0);

    for (const [lx, lz, rot] of [
      [cx - 6.5, cz - 6.5, Math.PI / 4],
      [cx + 6.5, cz - 6.5, -Math.PI / 4],
      [cx - 6.5, cz + 6.5, (3 * Math.PI) / 4],
      [cx + 6.5, cz + 6.5, (-3 * Math.PI) / 4]
    ]) {
      this.propFactory.createStreetlight(lx, lz, rot);
    }

    const parkTrees = [
      [cx - 18.5, cz - 15.5, 1.25, 'oak'],
      [cx - 8.0, cz - 16.5, 1.1, 'maple'],
      [cx + 8.0, cz - 16.5, 1.2, 'birch'],
      [cx + 18.5, cz - 15.5, 1.25, 'oak'],
      [cx - 18.5, cz + 15.5, 1.2, 'maple'],
      [cx - 8.0, cz + 16.5, 1.15, 'birch'],
      [cx + 8.0, cz + 16.5, 1.2, 'oak'],
      [cx + 18.5, cz + 15.5, 1.25, 'maple'],
      [cx - 18.0, cz - 4.0, 1.1, 'birch'],
      [cx + 18.0, cz + 4.0, 1.15, 'oak']
    ];
    for (const [tx, tz, sc, sp] of parkTrees) {
      this.vegetationFactory.addMatureTree(tx, tz, sc, sp, baseY);
      this.vegetationFactory.scatterGrassPatch(tx, tz, 3.8, 36, baseY);
    }

    const parkSign = this._makeSignMesh(
      'OAKWOOD BAY · CENTRAL PARK',
      '#14532d',
      '#fde68a',
      '#ffffff',
      5.6,
      0.85,
      0.12
    );
    parkSign.position.set(4.5, 1.45, -parkD * 0.5 + 0.5);
    const signPostGeo = new THREE.CylinderGeometry(0.08, 0.1, 1.4, 8);
    this._disposables.push(signPostGeo);
    for (const px of [2.5, 6.5]) {
      const post = new THREE.Mesh(signPostGeo, this._materials.pilingWood);
      post.position.set(px, 0.7, -parkD * 0.5 + 0.5);
      group.add(post);
    }
    group.add(parkSign);

    this.group.add(group);
    this.collisionSystem.addZone(157, 0, 9, 203, 14, 51, 'OAKWOOD BAY · CENTRAL PARK');
  }

  _buildParkPergola(px, pz, baseY) {
    const group = new THREE.Group();
    group.position.set(px, baseY, pz);

    const padGeo = new THREE.BoxGeometry(6.4, 0.05, 6.4);
    const postGeo = new THREE.BoxGeometry(0.22, 2.9, 0.22);
    const beamGeo = new THREE.BoxGeometry(6.6, 0.18, 0.22);
    const slatGeo = new THREE.BoxGeometry(0.14, 0.12, 6.4);
    this._disposables.push(padGeo, postGeo, beamGeo, slatGeo);

    const pad = new THREE.Mesh(padGeo, this._materials.limestone);
    pad.position.y = 0.025;
    pad.receiveShadow = true;
    group.add(pad);

    for (const ox of [-2.6, 2.6]) {
      for (const oz of [-2.6, 2.6]) {
        const post = new THREE.Mesh(postGeo, this._materials.pilingWood);
        post.position.set(ox, 1.45, oz);
        post.castShadow = true;
        group.add(post);

        this.collisionSystem.addBoxCollider(
          px + ox - 0.16,
          baseY,
          pz + oz - 0.16,
          px + ox + 0.16,
          baseY + 2.9,
          pz + oz + 0.16,
          { tag: 'pergola-post', steppable: false }
        );
      }
    }

    for (const oz of [-2.6, 2.6]) {
      const beam = new THREE.Mesh(beamGeo, this._materials.pilingWood);
      beam.position.set(0, 2.95, oz);
      beam.castShadow = true;
      group.add(beam);
    }
    for (let sx = -2.6; sx <= 2.6; sx += 0.65) {
      const slat = new THREE.Mesh(slatGeo, this._materials.boardwalk);
      slat.position.set(sx, 3.08, 0);
      slat.castShadow = true;
      group.add(slat);
    }

    this.group.add(group);
  }

  _buildBeachAndResort() {
    // 1. Sloped Golden Sandy Beach & Seabed (x = 230..348, z = -144..+145, north edge meets Airport seawall at z=-145)
    const buildSandSlope = (x0, x1, y0, y1, zMin, zMax) => {
      const pos = new Float32Array([
        x0, y0, zMin,
        x1, y1, zMin,
        x1, y1, zMax,
        x0, y0, zMin,
        x1, y1, zMax,
        x0, y0, zMax
      ]);
      const uv = new Float32Array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geo.computeVertexNormals();
      this._disposables.push(geo);
      const mesh = new THREE.Mesh(geo, this._materials.sand);
      mesh.receiveShadow = true;
      this.group.add(mesh);
    };

    buildSandSlope(230, 258, 0.14, -0.35, -144, 145);
    buildSandSlope(258, 300, -0.35, -2.4, -144, 145);
    buildSandSlope(300, 348, -2.4, -2.4, -144, 145);

    // Swimmable Ocean Water Zone (kept south of Airport Runway peninsula z = -144)
    this.collisionSystem.addWaterZone?.({
      minX: 252,
      maxX: 345,
      minZ: -144,
      maxZ: 150,
      waterY: -0.35,
      bedY: -2.4,
      name: 'SUNSET BAY · OCEAN'
    });

    // Steppable dry sand + gently stepped underwater seabed colliders so player can wade & swim freely
    this.collisionSystem.addBoxCollider(230, -0.4, -144, 244, 0.12, 87, {
      tag: 'sidewalk',
      steppable: true
    });
    this.collisionSystem.addBoxCollider(244, -0.4, -144, 254, 0.04, 87, {
      tag: 'sidewalk',
      steppable: true
    });
    this.collisionSystem.addBoxCollider(230, -0.4, 123, 254, 0.08, 145, {
      tag: 'sidewalk',
      steppable: true
    });

    const seabedSteps = [
      [254, 258, -0.25],
      [258, 263, -0.55],
      [263, 269, -0.88],
      [269, 276, -1.25],
      [276, 284, -1.65],
      [284, 294, -2.05],
      [294, 348, -2.40]
    ];
    for (const [sx0, sx1, sy] of seabedSteps) {
      this.collisionSystem.addBoxCollider(sx0, -3.0, -144, sx1, sy, 145, {
        tag: 'seabed',
        steppable: true
      });
    }

    // 2. Turquoise Ocean Seashore Water (x = 258..350, z = -144..+156, y = -0.35)
    const oceanLen = 300;
    const oceanCenterZ = 6;
    const oceanGeo = new THREE.PlaneGeometry(92, oceanLen, 18, 44);
    oceanGeo.rotateX(-Math.PI / 2);
    const posAttr = oceanGeo.attributes.position;
    this._oceanBaseX = new Float32Array(posAttr.count);
    this._oceanBaseZ = new Float32Array(posAttr.count);
    for (let i = 0; i < posAttr.count; i++) {
      this._oceanBaseX[i] = posAttr.getX(i);
      this._oceanBaseZ[i] = posAttr.getZ(i);
    }
    this._disposables.push(oceanGeo);

    const oceanMesh = new THREE.Mesh(oceanGeo, this._materials.ocean);
    oceanMesh.position.set(304, -0.35, oceanCenterZ);
    oceanMesh.receiveShadow = true;
    this._oceanMesh = oceanMesh;
    this.group.add(oceanMesh);

    // Foamy animated surf strip hugging the shoreline (x ≈ 258)
    const surfGeo = new THREE.PlaneGeometry(4.4, oceanLen - 4);
    this._disposables.push(surfGeo);
    const surfMesh = new THREE.Mesh(surfGeo, this._materials.surf);
    surfMesh.rotation.x = -Math.PI / 2;
    surfMesh.position.set(258.5, -0.30, oceanCenterZ);
    this._surfMesh = surfMesh;
    this.group.add(surfMesh);

    this.collisionSystem.addMinimapRect(244, 0, 28, 280, 'sand');
    this.collisionSystem.addMinimapRect(304, oceanCenterZ, 92, oceanLen, 'water');

    // 3. GRAND COASTAL RESORT (walk-in multi-floor + closed doors + rooftop helipad)
    this._buildCoastalResort();

    // 4. Wooden Seashore Boardwalk & Ocean Pier
    this._buildBoardwalkAndPier();

    // 5. Beach Volleyball Court, Umbrellas, Lounge Chairs & Coastal Palm Trees
    this._buildBeachPropsAndPalms();

    this.collisionSystem.addZone(230, -3, -144, 350, 24, 145, 'SUNSET BAY · BEACH & SEASHORE');
  }

  _buildCoastalResort() {
    const rx = 235;
    const rz = -42;
    const baseY = 0.22;
    const group = new THREE.Group();
    group.position.set(rx, baseY, rz);

    // Travertine coastal resort terrace / pool deck (x = 228.5..254, z = -66..-18)
    const deckGeo = new THREE.BoxGeometry(25.5, 0.24, 48);
    this._disposables.push(deckGeo);
    const deck = new THREE.Mesh(deckGeo, this._materials.limestone);
    deck.position.set(6.25, -0.1, 0);
    deck.receiveShadow = true;
    group.add(deck);

    this.collisionSystem.addBoxCollider(228.5, 0, -66, 254, baseY, -18, {
      tag: 'sidewalk',
      steppable: true
    });
    this.collisionSystem.addMinimapRect(241.25, -42, 25.5, 48, 'sidewalk');

    // Hollow 3-storey Resort Main Spine (centered at local x = -1.2 -> world x = 233.8, width 10.2, depth 42)
    const spineCenterX = -1.2;
    const spineW = 10.2;
    const spineD = 42;
    const floorH = 3.4;
    const floors = 3;
    const spineH = floors * floorH; // 10.2m -> roofY = baseY + 10.2 = 10.42
    const wt = 0.36;

    const spineGroup = new THREE.Group();
    spineGroup.position.set(spineCenterX, 0, 0);
    group.add(spineGroup);

    const endWallGeo = new THREE.BoxGeometry(spineW, spineH, wt);
    const longSideSplitGeo = new THREE.BoxGeometry(wt, spineH, (spineD - 2.6) * 0.5);
    const longDoorTopGeo = new THREE.BoxGeometry(wt, spineH - 2.7, 2.6);
    const roofTrimGeo = new THREE.BoxGeometry(spineW + 0.4, 0.45, spineD + 0.4);
    const coralBandGeo = new THREE.BoxGeometry(spineW + 0.2, 0.85, spineD + 0.2);
    const glassBandGeo = new THREE.BoxGeometry(0.14, 1.8, spineD - 6);
    this._disposables.push(endWallGeo, longSideSplitGeo, longDoorTopGeo, roofTrimGeo, coralBandGeo, glassBandGeo);

    // North & South end walls of spine
    for (const sz of [-1, 1]) {
      const ew = new THREE.Mesh(endWallGeo, this._materials.resortWall);
      ew.position.set(0, spineH * 0.5, sz * (spineD * 0.5 - wt * 0.5));
      ew.castShadow = true;
      ew.receiveShadow = true;
      spineGroup.add(ew);
      this._addLocalCollider(rx + spineCenterX, baseY, rz, 0, 0, 0, sz * (spineD * 0.5 - wt * 0.5), spineW, spineH, wt, {
        tag: 'building',
        steppable: false
      });
    }

    // West (street) & East (pool) walls with closed interactive doors at z = 0
    for (const sx of [-1, 1]) {
      const wxLocal = sx * (spineW * 0.5 - wt * 0.5);
      for (const sz of [-1, 1]) {
        const zOff = sz * (1.3 + (spineD - 2.6) * 0.25);
        const sw = new THREE.Mesh(longSideSplitGeo, this._materials.resortWall);
        sw.position.set(wxLocal, spineH * 0.5, zOff);
        sw.castShadow = true;
        sw.receiveShadow = true;
        spineGroup.add(sw);
        this._addLocalCollider(rx + spineCenterX, baseY, rz, 0, wxLocal, 0, zOff, wt, spineH, (spineD - 2.6) * 0.5, {
          tag: 'building',
          steppable: false
        });
      }
      const dTop = new THREE.Mesh(longDoorTopGeo, this._materials.resortWall);
      dTop.position.set(wxLocal, 2.7 + (spineH - 2.7) * 0.5, 0);
      spineGroup.add(dTop);
      this._addLocalCollider(rx + spineCenterX, baseY, rz, 0, wxLocal, 2.7, 0, wt, spineH - 2.7, 2.6, {
        tag: 'building',
        steppable: false
      });

      this._registerInteractiveDoor({
        group: spineGroup,
        wx: rx + spineCenterX,
        baseY,
        wz: rz,
        groupRotY: 0,
        doorRotY: sx === 1 ? Math.PI / 2 : -Math.PI / 2,
        lx: wxLocal,
        ly: 0.06,
        lz: 0,
        width: 2.4,
        height: 2.6,
        label: sx === -1 ? 'Resort Front Door' : 'Resort Pool Door',
        isDoubleGlass: true
      });
    }

    // Coastal trim & balcony glass bands
    const spineCoralBand = new THREE.Mesh(coralBandGeo, this._materials.resortCoral);
    spineCoralBand.position.set(0, 3.2, 0);
    spineGroup.add(spineCoralBand);
    for (const fl of [1, 2]) {
      const yPos = fl * floorH + 1.1;
      for (const sx of [-1, 1]) {
        const gb = new THREE.Mesh(glassBandGeo, this._materials.atriumGlow);
        gb.position.set(sx * (spineW * 0.5 + 0.04), yPos, 0);
        spineGroup.add(gb);
      }
    }

    // Resort Interior Floors, Reception Lobby, Suites, Switchback Stairs -> Rooftop Helipad
    const lobbyFloorGeo = new THREE.BoxGeometry(spineW - wt * 2, 0.06, spineD - wt * 2);
    const deskGeo = new THREE.BoxGeometry(1.1, 1.0, 4.6);
    const lightGeo = new THREE.BoxGeometry(2.2, 0.08, 4.2);
    this._disposables.push(lobbyFloorGeo, deskGeo, lightGeo);

    const lobbyFloor = new THREE.Mesh(lobbyFloorGeo, this._materials.marble);
    lobbyFloor.position.y = 0.03;
    lobbyFloor.receiveShadow = true;
    const reception = new THREE.Mesh(deskGeo, this._materials.resortTeal);
    reception.position.set(1.8, 0.56, -5.5);
    reception.castShadow = true;
    spineGroup.add(lobbyFloor, reception);
    this._addLocalCollider(rx + spineCenterX, baseY, rz, 0, 0, 0, 0, spineW - wt * 2, 0.06, spineD - wt * 2, {
      tag: 'sidewalk',
      steppable: true
    });
    this._addLocalCollider(rx + spineCenterX, baseY, rz, 0, 1.8, 0.06, -5.5, 1.1, 1.0, 4.6, { tag: 'desk', steppable: false });

    const stairCutout = { minX: -4.4, maxX: -0.8, minZ: 10.4, maxZ: 16.0 };
    const stairRailGeo = new THREE.BoxGeometry(0.1, 0.95, 5.6);
    this._disposables.push(stairRailGeo);
    for (let fl = 0; fl < floors; fl++) {
      const fy = fl === 0 ? 0.06 : fl * floorH;
      const ny = (fl + 1) * floorH;
      const isGoingNorth = fl % 2 === 0;

      const cLamp = new THREE.Mesh(lightGeo, this._materials.ceilingGlow);
      cLamp.position.set(0, fy + floorH - 0.3, 0);
      spineGroup.add(cLamp);

      // Dedicated bright stairwell lamp so steps going down are clearly visible
      const stLamp = new THREE.Mesh(lightGeo, this._materials.ceilingGlow);
      stLamp.scale.set(0.7, 1, 0.8);
      stLamp.position.set(-2.5, ny + 2.9, 13.2);
      spineGroup.add(stLamp);

      this._buildStaircase({
        group: spineGroup,
        wx: rx + spineCenterX,
        baseY,
        wz: rz,
        rotY: 0,
        centerX: isGoingNorth ? -3.4 : -1.7,
        zStart: isGoingNorth ? 16.0 : 10.4,
        zEnd: isGoingNorth ? 10.4 : 16.0,
        y0: fy,
        riseH: ny - fy,
        stairWidth: 1.45,
        steps: 16
      });

      this._buildFloorSlabWithCutout({
        group: spineGroup,
        wx: rx + spineCenterX,
        baseY,
        wz: rz,
        rotY: 0,
        slabY: ny,
        slabThick: 0.24,
        minX: -spineW * 0.5,
        maxX: spineW * 0.5,
        minZ: -spineD * 0.5,
        maxZ: spineD * 0.5,
        cutout: stairCutout,
        material: fl === floors - 1 ? this._materials.resortTeal : this._materials.interiorFloor
      });

      // Upper-floor stairwell safety guardrail framing the opening
      const sRail = new THREE.Mesh(stairRailGeo, this._materials.darkMetal);
      sRail.position.set(stairCutout.maxX + 0.08, ny + 0.48, 13.2);
      spineGroup.add(sRail);
    }

    // Resort Rooftop Helipad Deck (positioned cleanly north of stairwell hatch z = 10.4..16.0)
    this._buildRooftopHelipad({
      group: spineGroup,
      wx: rx + spineCenterX,
      baseY,
      wz: rz,
      rotY: 0,
      roofY: spineH,
      deckCenterX: 0,
      deckCenterZ: -5.5,
      padW: spineW,
      padD: 30,
      padId: 'sunset_resort_pad',
      buildingName: 'SUNSET BAY RESORT',
      spotOffsets: [
        { id: 'H1', lx: 0, lz: -12.5 },
        { id: 'H2', lx: 0, lz: 0.5 }
      ]
    });

    // Hollow Walk-In North & South Resort Wings (2 storeys each, closed interactive doors facing pool courtyard)
    const wingW = 12.5;
    const wingD = 8.0;
    const wingH = 6.8;
    const wEndGeo = new THREE.BoxGeometry(wt, wingH, wingD);
    const wBackGeo = new THREE.BoxGeometry(wingW, wingH, wt);
    const wFrontSplitGeo = new THREE.BoxGeometry((wingW - 2.2) * 0.5, wingH, wt);
    const wDoorTopGeo = new THREE.BoxGeometry(2.2, wingH - 2.6, wt);
    const wRoofGeo = new THREE.BoxGeometry(wingW + 0.3, 0.35, wingD + 0.3);
    this._disposables.push(wEndGeo, wBackGeo, wFrontSplitGeo, wDoorTopGeo, wRoofGeo);

    for (const wz of [-17.2, 17.2]) {
      const wingGroup = new THREE.Group();
      wingGroup.position.set(10.25, 0, wz);
      group.add(wingGroup);

      const isNorthWing = wz < 0;
      const wingRotY = isNorthWing ? 0 : Math.PI; // North wing door faces +Z (pool), South wing faces -Z (pool)
      wingGroup.rotation.y = wingRotY;

      const wBack = new THREE.Mesh(wBackGeo, this._materials.resortWall);
      wBack.position.set(0, wingH * 0.5, -wingD * 0.5 + wt * 0.5);
      wBack.castShadow = true;
      const wLeft = new THREE.Mesh(wEndGeo, this._materials.resortWall);
      wLeft.position.set(-wingW * 0.5 + wt * 0.5, wingH * 0.5, 0);
      wLeft.castShadow = true;
      const wRight = new THREE.Mesh(wEndGeo, this._materials.resortWall);
      wRight.position.set(wingW * 0.5 - wt * 0.5, wingH * 0.5, 0);
      wRight.castShadow = true;
      const wRoof = new THREE.Mesh(wRoofGeo, this._materials.resortTeal);
      wRoof.position.set(0, wingH + 0.17, 0);
      wingGroup.add(wBack, wLeft, wRight, wRoof);

      const wingWX = rx + 10.25;
      const wingWZ = rz + wz;
      this._addLocalCollider(wingWX, baseY, wingWZ, wingRotY, 0, 0, -wingD * 0.5 + wt * 0.5, wingW, wingH, wt, { tag: 'building', steppable: false });
      this._addLocalCollider(wingWX, baseY, wingWZ, wingRotY, -wingW * 0.5 + wt * 0.5, 0, 0, wt, wingH, wingD, { tag: 'building', steppable: false });
      this._addLocalCollider(wingWX, baseY, wingWZ, wingRotY, wingW * 0.5 - wt * 0.5, 0, 0, wt, wingH, wingD, { tag: 'building', steppable: false });

      const wfZ = wingD * 0.5 - wt * 0.5;
      for (const sx of [-1, 1]) {
        const fx = sx * (1.1 + (wingW - 2.2) * 0.25);
        const wfs = new THREE.Mesh(wFrontSplitGeo, this._materials.resortWall);
        wfs.position.set(fx, wingH * 0.5, wfZ);
        wfs.castShadow = true;
        wingGroup.add(wfs);
        this._addLocalCollider(wingWX, baseY, wingWZ, wingRotY, fx, 0, wfZ, (wingW - 2.2) * 0.5, wingH, wt, { tag: 'building', steppable: false });
      }
      const wdTop = new THREE.Mesh(wDoorTopGeo, this._materials.resortWall);
      wdTop.position.set(0, 2.6 + (wingH - 2.6) * 0.5, wfZ);
      wingGroup.add(wdTop);
      this._addLocalCollider(wingWX, baseY, wingWZ, wingRotY, 0, 2.6, wfZ, 2.2, wingH - 2.6, wt, { tag: 'building', steppable: false });

      this._registerInteractiveDoor({
        group: wingGroup,
        wx: wingWX,
        baseY,
        wz: wingWZ,
        rotY: wingRotY,
        lx: 0,
        ly: 0,
        lz: wfZ,
        width: 2.0,
        height: 2.5,
        label: isNorthWing ? 'North Suite Door' : 'South Suite Door',
        isDoubleGlass: true
      });

      this._buildStaircase({
        group: wingGroup,
        wx: wingWX,
        baseY,
        wz: wingWZ,
        rotY: wingRotY,
        centerX: -wingW * 0.5 + 1.35,
        zStart: 2.4,
        zEnd: -2.6,
        y0: 0,
        riseH: 3.4,
        stairWidth: 1.4,
        steps: 15
      });

      this._buildFloorSlabWithCutout({
        group: wingGroup,
        wx: wingWX,
        baseY,
        wz: wingWZ,
        rotY: wingRotY,
        slabY: 3.4,
        slabThick: 0.22,
        minX: -wingW * 0.5 + wt,
        maxX: wingW * 0.5 - wt,
        minZ: -wingD * 0.5 + wt,
        maxZ: wingD * 0.5 - wt,
        cutout: { minX: -wingW * 0.5 + wt, maxX: -wingW * 0.5 + 2.25, minZ: -2.7, maxZ: 2.5 },
        material: this._materials.interiorFloor
      });

      this.collisionSystem.addMinimapRect(wingWX, wingWZ, wingW, wingD, 'building');
    }

    // Resort West Porte-Cochere Canopy facing Oceanfront Pkwy (clear of Bay 4)
    const canopyGeo = new THREE.BoxGeometry(3.2, 0.35, 11.4);
    const canopyColGeo = new THREE.CylinderGeometry(0.24, 0.28, 3.6, 10);
    this._disposables.push(canopyGeo, canopyColGeo);
    const canopy = new THREE.Mesh(canopyGeo, this._materials.resortCoral);
    canopy.position.set(spineCenterX - spineW * 0.5 - 1.4, 3.6, 0);
    canopy.castShadow = true;
    group.add(canopy);
    for (const cz of [-5.2, 5.2]) {
      const col = new THREE.Mesh(canopyColGeo, this._materials.marble);
      col.position.set(spineCenterX - spineW * 0.5 - 2.7, 1.8, cz);
      col.castShadow = true;
      group.add(col);
    }

    // SUNSET BAY RESORT Signs
    const signWest = this._makeSignMesh('SUNSET BAY RESORT', '#0f766e', '#f97362', '#ffffff', 9.6, 1.35, 0.16);
    signWest.rotation.y = -Math.PI / 2;
    signWest.position.set(spineCenterX - spineW * 0.5 - 0.25, 6.2, 0);
    const signEast = this._makeSignMesh('SUNSET BAY RESORT', '#0f766e', '#f97362', '#ffffff', 9.6, 1.35, 0.16);
    signEast.rotation.y = Math.PI / 2;
    signEast.position.set(spineCenterX + spineW * 0.5 + 0.25, 6.2, 0);
    group.add(signWest, signEast);

    // Resort Swimming Pool Courtyard
    const poolRimGeo = new THREE.BoxGeometry(9.6, 0.22, 18.6);
    const poolWaterGeo = new THREE.BoxGeometry(8.2, 0.18, 17.2);
    this._disposables.push(poolRimGeo, poolWaterGeo);

    const poolRim = new THREE.Mesh(poolRimGeo, this._materials.marble);
    poolRim.position.set(9.5, 0.08, 0);
    poolRim.receiveShadow = true;
    const poolWater = new THREE.Mesh(poolWaterGeo, this._materials.poolWater);
    poolWater.position.set(9.5, 0.14, 0);
    this._poolWater = poolWater;
    group.add(poolRim, poolWater);

    const cabPostGeo = new THREE.BoxGeometry(0.14, 2.35, 0.14);
    const cabRoofGeo = new THREE.ConeGeometry(2.1, 0.85, 4);
    this._disposables.push(cabPostGeo, cabRoofGeo);
    for (const cz of [-10.8, 10.8]) {
      const cab = new THREE.Group();
      cab.position.set(9.5, 0, cz);
      for (const ox of [-1.2, 1.2]) {
        for (const oz of [-1.2, 1.2]) {
          const p = new THREE.Mesh(cabPostGeo, this._materials.marble);
          p.position.set(ox, 1.18, oz);
          p.castShadow = true;
          cab.add(p);
        }
      }
      const roof = new THREE.Mesh(cabRoofGeo, this._materials.resortCoral);
      roof.position.y = 2.72;
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      cab.add(roof);
      group.add(cab);
    }

    for (const lz of [-6, -2, 2, 6]) {
      this._addLoungeChair(rx + 15.2, baseY, rz + lz, -Math.PI / 2, 0x0d9488);
    }

    this.group.add(group);
    this.collisionSystem.addOcclusionMesh(group);
    this.collisionSystem.addMinimapRect(rx + spineCenterX, rz, spineW, spineD, 'building');

    // Interior & Courtyard Zones
    this.collisionSystem.addZone(
      rx + spineCenterX - spineW * 0.45,
      baseY - 0.1,
      rz - spineD * 0.46,
      rx + spineCenterX + spineW * 0.45,
      baseY + spineH,
      rz + spineD * 0.46,
      'INSIDE · SUNSET BAY RESORT'
    );
    this.collisionSystem.addZone(226, 0, -68, 254, 18, -16, 'SUNSET BAY · RESORT');
  }

  _buildBoardwalkAndPier() {
    const bwY = 0.22;
    const bwLen = 100;
    const bwCenterZ = 36;
    const bwGeo = new THREE.BoxGeometry(3.5, 0.22, bwLen);
    this._disposables.push(bwGeo);
    const bw = new THREE.Mesh(bwGeo, this._materials.boardwalk);
    bw.position.set(230.25, bwY * 0.5, bwCenterZ);
    bw.receiveShadow = true;
    bw.castShadow = true;
    this.group.add(bw);

    this.collisionSystem.addBoxCollider(228.5, 0, -14, 232, bwY, 86, {
      tag: 'sidewalk',
      steppable: true
    });
    this.collisionSystem.addMinimapRect(230.25, bwCenterZ, 3.5, bwLen, 'bridge');

    const rampSegs = 4;
    const rampLen = 6.0 / rampSegs;
    for (let i = 0; i < rampSegs; i++) {
      const rx0 = 232 + i * rampLen;
      const rx1 = rx0 + rampLen;
      const ry = THREE.MathUtils.lerp(bwY, 0.85, (i + 0.5) / rampSegs);
      const rGeo = new THREE.BoxGeometry(rampLen + 0.08, 0.24, 6.0);
      this._disposables.push(rGeo);
      const rMesh = new THREE.Mesh(rGeo, this._materials.boardwalk);
      rMesh.position.set((rx0 + rx1) * 0.5, ry - 0.12, 24);
      rMesh.rotation.z = Math.atan2(0.85 - bwY, 6.0);
      rMesh.receiveShadow = true;
      this.group.add(rMesh);

      this.collisionSystem.addBoxCollider(rx0, -0.2, 21, rx1, ry, 27, {
        tag: 'sidewalk',
        steppable: true
      });
    }

    const pierLen = 56;
    const pierCenterX = 266;
    const pierY = 0.85;
    const pierGeo = new THREE.BoxGeometry(pierLen, 0.26, 6.0);
    const pilingGeo = new THREE.CylinderGeometry(0.18, 0.2, 3.0, 8);
    const railPostGeo = new THREE.BoxGeometry(0.11, 0.96, 0.11);
    const railBarGeo = new THREE.BoxGeometry(pierLen, 0.08, 0.09);
    const endRailGeo = new THREE.BoxGeometry(0.09, 0.08, 6.0);
    this._disposables.push(pierGeo, pilingGeo, railPostGeo, railBarGeo, endRailGeo);

    const pierDeck = new THREE.Mesh(pierGeo, this._materials.boardwalk);
    pierDeck.position.set(pierCenterX, pierY - 0.13, 24);
    pierDeck.castShadow = true;
    pierDeck.receiveShadow = true;
    this.group.add(pierDeck);

    for (let px = 240; px <= 293; px += 4.4) {
      for (const pz of [21.3, 26.7]) {
        const piling = new THREE.Mesh(pilingGeo, this._materials.pilingWood);
        piling.position.set(px, pierY - 1.5, pz);
        piling.castShadow = true;
        const rPost = new THREE.Mesh(railPostGeo, this._materials.pilingWood);
        rPost.position.set(px, pierY + 0.48, pz);
        rPost.castShadow = true;
        this.group.add(piling, rPost);
      }
    }

    for (const pz of [21.2, 26.8]) {
      const topBar = new THREE.Mesh(railBarGeo, this._materials.boardwalk);
      topBar.position.set(pierCenterX, pierY + 0.92, pz);
      const midBar = new THREE.Mesh(railBarGeo, this._materials.boardwalk);
      midBar.position.set(pierCenterX, pierY + 0.52, pz);
      this.group.add(topBar, midBar);
    }
    const endTop = new THREE.Mesh(endRailGeo, this._materials.boardwalk);
    endTop.position.set(293.8, pierY + 0.92, 24);
    const endMid = new THREE.Mesh(endRailGeo, this._materials.boardwalk);
    endMid.position.set(293.8, pierY + 0.52, 24);
    this.group.add(endTop, endMid);

    const pierSign = this._makeSignMesh('SUNSET BAY · OCEAN PIER', '#78350f', '#fde68a', '#ffffff', 4.6, 0.75, 0.12);
    pierSign.rotation.y = Math.PI / 2;
    pierSign.position.set(238.2, pierY + 3.0, 24);
    const archPostGeo = new THREE.BoxGeometry(0.22, 3.2, 0.22);
    this._disposables.push(archPostGeo);
    for (const az of [21.6, 26.4]) {
      const ap = new THREE.Mesh(archPostGeo, this._materials.pilingWood);
      ap.position.set(238.2, pierY + 1.6, az);
      this.group.add(ap);
    }
    this.group.add(pierSign);

    // Keep pier deck minY at pierY - 0.35 = 0.50 so swimmers can swim right underneath the pier!
    this.collisionSystem.addBoxCollider(238, pierY - 0.35, 21.1, 294, pierY, 26.9, {
      tag: 'sidewalk',
      steppable: true
    });
    this.collisionSystem.addBoxCollider(238, pierY, 20.8, 294, pierY + 1.2, 21.3, {
      tag: 'guardrail',
      steppable: false
    });
    this.collisionSystem.addBoxCollider(238, pierY, 26.7, 294, pierY + 1.2, 27.2, {
      tag: 'guardrail',
      steppable: false
    });
    this.collisionSystem.addBoxCollider(293.6, pierY, 21.0, 294.2, pierY + 1.2, 27.0, {
      tag: 'guardrail',
      steppable: false
    });
    this.collisionSystem.addMinimapRect(pierCenterX, 24, pierLen, 5.8, 'bridge');
  }

  _buildBeachPropsAndPalms() {
    const palmSpots = [
      [225.2, -96, 1.05], [225.2, -74, 1.15], [225.2, -56, 1.1], [225.2, -28, 1.1],
      [225.2, -8, 1.05], [225.2, 12, 1.15], [225.2, 33, 1.1], [225.2, 68, 1.05],
      [225.2, 82, 1.15],
      [234.5, 6, 1.1], [235.5, 40, 1.05], [235.0, 74, 1.15], [236.0, -86, 1.1],
      [246.0, -96, 1.0], [248.0, 6, 1.05], [248.5, 80, 1.0], [254.0, -52, 0.95]
    ];
    for (const [px, pz, sc] of palmSpots) {
      this._createPalmTree(px, pz, sc);
    }

    const umbrellaColors = [0xef4444, 0x0ea5e9, 0xf59e0b, 0x10b981, 0xec4899, 0x3b82f6];
    const umbrellaSpots = [
      [242, -92], [244, -76], [243, -4], [244, 10],
      [245, 36], [243, 68], [245, 79], [243, -106]
    ];
    for (let i = 0; i < umbrellaSpots.length; i++) {
      const [ux, uz] = umbrellaSpots[i];
      const sandY = this._getBeachYAt(ux);
      this._createBeachUmbrella(ux, sandY, uz, umbrellaColors[i % umbrellaColors.length]);
      this._addLoungeChair(ux - 0.4, sandY, uz - 1.5, Math.PI / 2, umbrellaColors[i % umbrellaColors.length]);
      this._addLoungeChair(ux - 0.4, sandY, uz + 1.5, Math.PI / 2, 0xf8fafc);
    }

    const vx = 244;
    const vz = 52;
    const vy = this._getBeachYAt(vx);
    const courtGroup = new THREE.Group();
    courtGroup.position.set(vx, vy, vz);

    const lineWGeo = new THREE.BoxGeometry(7.2, 0.03, 0.12);
    const lineDGeo = new THREE.BoxGeometry(0.12, 0.03, 13.0);
    const postGeo = new THREE.CylinderGeometry(0.06, 0.07, 2.35, 8);
    const netGeo = new THREE.BoxGeometry(7.0, 0.85, 0.05);
    const ballGeo = new THREE.SphereGeometry(0.18, 10, 10);
    const netMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      transparent: true,
      opacity: 0.72,
      roughness: 0.8
    });
    const ballMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.5 });
    this._disposables.push(lineWGeo, lineDGeo, postGeo, netGeo, ballGeo, netMat, ballMat);

    for (const lz of [-6.5, 6.5]) {
      const l = new THREE.Mesh(lineWGeo, this._materials.whiteLine);
      l.position.set(0, 0.02, lz);
      courtGroup.add(l);
    }
    for (const lx of [-3.6, 3.6]) {
      const l = new THREE.Mesh(lineDGeo, this._materials.whiteLine);
      l.position.set(lx, 0.02, 0);
      courtGroup.add(l);
    }
    for (const px of [-3.6, 3.6]) {
      const p = new THREE.Mesh(postGeo, this._materials.pilingWood);
      p.position.set(px, 1.15, 0);
      p.castShadow = true;
      courtGroup.add(p);
      this.collisionSystem.addBoxCollider(vx + px - 0.12, vy, vz - 0.12, vx + px + 0.12, vy + 2.35, vz + 0.12, {
        tag: 'post',
        steppable: false
      });
    }
    const net = new THREE.Mesh(netGeo, netMat);
    net.position.set(0, 1.8, 0);
    const ball = new THREE.Mesh(ballGeo, ballMat);
    ball.position.set(1.2, 0.18, 2.8);
    courtGroup.add(net, ball);
    this.group.add(courtGroup);
  }

  _getBeachYAt(x) {
    if (x <= 230) return 0.14;
    if (x >= 258) return -0.35;
    const t = (x - 230) / 28;
    return THREE.MathUtils.lerp(0.14, -0.35, t);
  }

  _createPalmTree(x, z, scale = 1.0) {
    const baseY = x >= 230 ? this._getBeachYAt(x) : 0.12;
    const group = new THREE.Group();
    group.position.set(x, baseY, z);
    const leanYaw = ((Math.abs(x * 19 + z * 31) % 100) / 100) * Math.PI * 2;
    group.rotation.y = leanYaw;

    const segs = 6;
    const segH = 1.05 * scale;
    let curX = 0;
    let curY = 0;
    const trunkGeo = new THREE.CylinderGeometry(0.16 * scale, 0.21 * scale, segH + 0.08, 7);
    this._disposables.push(trunkGeo);

    for (let i = 0; i < segs; i++) {
      const lean = 0.055 * (i + 1);
      const seg = new THREE.Mesh(trunkGeo, this._materials.palmTrunk);
      curX += Math.sin(lean) * segH * 0.45;
      curY += Math.cos(lean) * segH * 0.5;
      seg.position.set(curX, curY, 0);
      seg.rotation.z = -lean;
      seg.castShadow = true;
      group.add(seg);
      curX += Math.sin(lean) * segH * 0.45;
      curY += Math.cos(lean) * segH * 0.5;
    }

    const frondGeo = new THREE.PlaneGeometry(0.75 * scale, 2.85 * scale, 2, 4);
    frondGeo.translate(0, 1.4 * scale, 0);
    const fPos = frondGeo.attributes.position;
    for (let i = 0; i < fPos.count; i++) {
      const y = fPos.getY(i);
      const frac = y / (2.85 * scale);
      fPos.setZ(i, -frac * frac * 0.95 * scale);
    }
    frondGeo.computeVertexNormals();
    this._disposables.push(frondGeo);

    for (let f = 0; f < 8; f++) {
      const frond = new THREE.Mesh(frondGeo, this._materials.palmFrond);
      frond.position.set(curX, curY, 0);
      frond.rotation.order = 'YXZ';
      frond.rotation.y = (f / 8) * Math.PI * 2;
      frond.rotation.x = 0.92 + (f % 2) * 0.18;
      frond.castShadow = true;
      group.add(frond);
    }

    this.group.add(group);
    this.collisionSystem.addBoxCollider(
      x - 0.3 * scale,
      baseY,
      z - 0.3 * scale,
      x + 0.3 * scale,
      baseY + 3.2,
      z + 0.3 * scale,
      { tag: 'tree', steppable: false }
    );
  }

  _createBeachUmbrella(x, y, z, colorHex) {
    const group = new THREE.Group();
    group.position.set(x, y, z);

    const poleGeo = new THREE.CylinderGeometry(0.04, 0.045, 2.4, 8);
    const canopyGeo = new THREE.ConeGeometry(1.65, 0.65, 8);
    const canopyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.7, side: THREE.DoubleSide });
    this._disposables.push(poleGeo, canopyGeo, canopyMat);

    const pole = new THREE.Mesh(poleGeo, this._materials.marble);
    pole.position.y = 1.2;
    pole.castShadow = true;
    const canopy = new THREE.Mesh(canopyGeo, canopyMat);
    canopy.position.y = 2.38;
    canopy.castShadow = true;

    group.add(pole, canopy);
    this.group.add(group);
    this.collisionSystem.addBoxCollider(x - 0.18, y, z - 0.18, x + 0.18, y + 2.4, z + 0.18, {
      tag: 'umbrella',
      steppable: false
    });
  }

  _addLoungeChair(x, y, z, rotY, cushionColor) {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.rotation.y = rotY;

    const frameGeo = new THREE.BoxGeometry(0.75, 0.24, 1.85);
    const backGeo = new THREE.BoxGeometry(0.72, 0.12, 0.68);
    const cushionMat = new THREE.MeshStandardMaterial({ color: cushionColor, roughness: 0.72 });
    this._disposables.push(frameGeo, backGeo, cushionMat);

    const frame = new THREE.Mesh(frameGeo, this._materials.marble);
    frame.position.y = 0.18;
    frame.castShadow = true;
    const cushion = new THREE.Mesh(frameGeo, cushionMat);
    cushion.scale.set(0.92, 0.4, 0.94);
    cushion.position.y = 0.31;
    const back = new THREE.Mesh(backGeo, cushionMat);
    back.position.set(0, 0.52, -0.62);
    back.rotation.x = 0.55;

    group.add(frame, cushion, back);
    this.group.add(group);
  }

  _buildStreetFurnitureAndTrees() {
    this.propFactory.createStreetSign(143.2, 5.2, 0, 'GRAND AVE', 'MARKET ST');
    this.propFactory.createStreetSign(143.2, -53.2, 0, 'CIVIC BLVD', 'MARKET ST');
    this.propFactory.createStreetSign(143.2, 62.8, 0, 'HARBOR BLVD', 'MARKET ST');
    this.propFactory.createStreetSign(215.2, 5.2, 0, 'GRAND AVE', 'OCEANFRONT');
    this.propFactory.createStreetSign(215.2, -53.2, 0, 'CIVIC BLVD', 'OCEANFRONT');
    this.propFactory.createStreetSign(215.2, 62.8, 0, 'HARBOR BLVD', 'OCEANFRONT');

    const lamps = [
      [134, 5.2, Math.PI],
      [162, 5.2, Math.PI],
      [194, 5.2, Math.PI],
      [162, -5.2, 0],
      [194, -5.2, 0],
      [166, -53.2, 0],
      [198, -53.2, 0],
      [166, 62.8, Math.PI],
      [204, 62.8, Math.PI],
      [143.2, -28, Math.PI / 2],
      [143.2, 28, Math.PI / 2],
      [215.2, -26, Math.PI / 2],
      [215.2, 26, Math.PI / 2]
    ];
    for (const [lx, lz, rot] of lamps) {
      this.propFactory.createStreetlight(lx, lz, rot);
    }

    this.propFactory.createParkBench(141.8, -8.5, Math.PI / 2);
    this.propFactory.createParkBench(141.8, 8.5, Math.PI / 2);
    this.propFactory.createParkBench(228.5, 16.0, Math.PI / 2);
    this.propFactory.createParkBench(228.5, 34.0, Math.PI / 2);
    this.propFactory.createParkBench(228.5, 64.0, Math.PI / 2);

    const streetTrees = [
      [125.2, -7.5, 1.0, 'maple'],
      [125.2, 7.5, 1.0, 'oak'],
      [141.5, -34, 0.95, 'birch'],
      [141.5, 34, 0.95, 'maple'],
      [155, -66, 1.1, 'oak'],
      [212, -66, 1.1, 'maple'],
      [155, 66, 1.1, 'birch'],
      [212, 66, 1.1, 'oak']
    ];
    for (const [tx, tz, sc, sp] of streetTrees) {
      this.vegetationFactory.addMatureTree(tx, tz, sc, sp, 0.12);
    }
  }

  _spawnParkedVehicles(options = {}) {
    const factory = typeof options.vehicleConfig === 'function' ? options.vehicleConfig : null;
    const baseCallbacks = {
      onImpact: options.onImpact,
      onHorn: options.onHorn,
      isMissionActive: options.isMissionActive,
      onAbandonedDespawn: options.onAbandonedDespawn,
      exhaustSystem: options.exhaustSystem,
      vehicleAudio: options.vehicleAudio
    };

    const specs = [
      {
        type: 'car',
        variant: 'sedan',
        x: 167,
        y: 0.04,
        z: -6.2,
        rotY: Math.PI / 2,
        color: 0x1d4ed8,
        modelName: 'Library Civic Sedan'
      },
      {
        type: 'car',
        variant: 'sport',
        x: 226.2,
        y: 0.04,
        z: -42,
        rotY: 0,
        color: 0xf97316,
        modelName: 'Sunset Bay Roadster'
      },
      {
        type: 'car',
        variant: 'suv',
        x: 188,
        y: 0.04,
        z: 64.1,
        rotY: -Math.PI / 2,
        color: 0x0f766e,
        modelName: 'Harbor Coastal SUV'
      },
      {
        type: 'car',
        variant: 'pickup',
        x: 226.2,
        y: 0.04,
        z: 42,
        rotY: Math.PI,
        color: 0x0284c7,
        modelName: 'Lifeguard Beach Pickup'
      },
      {
        type: 'bike',
        variant: 'cruiser',
        x: 163,
        y: 0.04,
        z: 6.2,
        rotY: -Math.PI / 2,
        color: 0xd97706,
        modelName: 'Central Park Cruiser'
      },
      {
        type: 'bike',
        variant: 'sportbike',
        x: 226.2,
        y: 0.04,
        z: 75.5,
        rotY: 0,
        color: 0xe11d48,
        modelName: 'Oceanfront Sport Moto'
      }
    ];

    for (const spec of specs) {
      if (!this._isParkingSpotSafe(spec.x, spec.z, spec.type === 'bike' ? 1.0 : 1.7)) {
        continue;
      }
      const extra = factory ? factory(spec) : options.vehicleConfig || {};
      const vehicle = new Vehicle(this.scene, this.collisionSystem, {
        ...spec,
        ...baseCallbacks,
        ...extra
      });
      this.vehicles.push(vehicle);
    }
  }

  _isParkingSpotSafe(x, z, radius = 1.7) {
    const colliders = this.collisionSystem.colliders;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (c.maxY < 0.08) continue;
      if (x + radius > c.minX && x - radius < c.maxX && z + radius > c.minZ && z - radius < c.maxZ) {
        return false;
      }
    }
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      const dx = x - v.position.x;
      const dz = z - v.position.z;
      const minSep = radius + v.collisionRadius;
      if (dx * dx + dz * dz < minSep * minSep) return false;
    }
    return true;
  }

  /**
   * Builds 2 covered glass-and-steel Bus Stops with waiting benches, route poles,
   * and yellow kerb loading bays along Grand Ave & Harbor Blvd.
   */
  _buildBusStops() {
    const stops = [
      { x: 138.0, z: -6.8, rotY: 0, kerbZ: -4.2, poleX: 140.4, poleZ: -5.2, label: 'GRAND AVE BUS STOP' },
      { x: 196.5, z: 64.6, rotY: Math.PI, kerbZ: 62.0, poleX: 199.0, poleZ: 63.1, label: 'HARBOR BLVD BUS STOP' }
    ];

    const baseY = 0.12;
    const roofGeo = new THREE.BoxGeometry(3.8, 0.14, 1.65);
    const postGeo = new THREE.BoxGeometry(0.1, 2.35, 0.1);
    const backGlassGeo = new THREE.BoxGeometry(3.5, 1.95, 0.06);
    const sideGlassGeo = new THREE.BoxGeometry(0.06, 1.95, 1.35);
    const benchGeo = new THREE.BoxGeometry(2.3, 0.1, 0.48);
    const poleGeo = new THREE.CylinderGeometry(0.05, 0.06, 2.8, 8);
    this._disposables.push(roofGeo, postGeo, backGlassGeo, sideGlassGeo, benchGeo, poleGeo);

    for (const st of stops) {
      const shelter = new THREE.Group();
      shelter.position.set(st.x, baseY, st.z);
      shelter.rotation.y = st.rotY;

      const roof = new THREE.Mesh(roofGeo, this._materials.resortTeal);
      roof.position.set(0, 2.4, 0);
      roof.castShadow = true;
      shelter.add(roof);

      for (const ox of [-1.75, 1.75]) {
        for (const oz of [-0.65, 0.65]) {
          const p = new THREE.Mesh(postGeo, this._materials.darkMetal);
          p.position.set(ox, 1.18, oz);
          p.castShadow = true;
          shelter.add(p);
        }
      }

      const backGlass = new THREE.Mesh(backGlassGeo, this._materials.doorGlass);
      backGlass.position.set(0, 1.22, -0.64);
      const leftGlass = new THREE.Mesh(sideGlassGeo, this._materials.doorGlass);
      leftGlass.position.set(-1.74, 1.22, 0);
      const bench = new THREE.Mesh(benchGeo, this._materials.stairWood);
      bench.position.set(0, 0.48, -0.25);
      bench.castShadow = true;
      shelter.add(backGlass, leftGlass, bench);
      this.group.add(shelter);

      // Shelter collider (solid back & bench footprint)
      this._addLocalCollider(st.x, baseY, st.z, st.rotY, 0, 0, -0.2, 3.6, 2.4, 1.1, {
        tag: 'bus-stop',
        steppable: false
      });

      // Route pole & sign
      const pole = new THREE.Mesh(poleGeo, this._materials.darkMetal);
      pole.position.set(st.poleX, baseY + 1.4, st.poleZ);
      pole.castShadow = true;
      const sign = this._makeSignMesh('BUS STOP', '#0284c7', '#fde047', '#ffffff', 1.1, 0.42, 0.08);
      sign.position.set(st.poleX, baseY + 2.65, st.poleZ);
      this.group.add(pole, sign);
      this.collisionSystem.addBoxCollider(
        st.poleX - 0.14,
        baseY,
        st.poleZ - 0.14,
        st.poleX + 0.14,
        baseY + 2.8,
        st.poleZ + 0.14,
        { tag: 'sign', steppable: false }
      );

      // Painted yellow kerb bus loading bay stripe
      this._addStripe(st.x, st.kerbZ, 8.2, 0.32, 0.02, this._materials.yellowLine);
    }
  }

  /**
   * Builds the South Sunset Bay Harbor Port, Ferry Terminal, Gantry Crane,
   * Shipping Containers, and Boarding Gangway leading to sea berth (x=278, z=104).
   */
  _buildHarborPort() {
    const dockY = 0.35;
    // 1. Concrete Harbor Dock Pier (x = 228.5..268, z = 88..122) + access apron from Oceanfront Pkwy
    const dockGeo = new THREE.BoxGeometry(39.5, 2.6, 34);
    const apronGeo = new THREE.BoxGeometry(4.5, 0.24, 34);
    this._disposables.push(dockGeo, apronGeo);

    const dock = new THREE.Mesh(dockGeo, this._materials.sidewalk);
    dock.position.set(248.25, dockY - 1.3, 105);
    dock.receiveShadow = true;
    dock.castShadow = true;
    this.group.add(dock);

    const apron = new THREE.Mesh(apronGeo, this._materials.sidewalk);
    apron.position.set(226.4, 0.18, 105);
    apron.rotation.z = Math.atan2(dockY - 0.12, 4.5);
    apron.receiveShadow = true;
    this.group.add(apron);

    this.collisionSystem.addBoxCollider(224.3, -0.2, 88, 228.5, 0.24, 122, {
      tag: 'sidewalk',
      steppable: true
    });
    this.collisionSystem.addBoxCollider(228.5, -2.5, 88, 268, dockY, 122, {
      tag: 'sidewalk',
      steppable: true
    });
    this.collisionSystem.addMinimapRect(248.25, 105, 39.5, 34, 'bridge');

    // Yellow harbor edge safety line & mooring bollards
    this._addStripe(267.4, 105, 0.35, 33.4, dockY + 0.015, this._materials.yellowLine);
    const bollardGeo = new THREE.CylinderGeometry(0.16, 0.22, 0.65, 8);
    this._disposables.push(bollardGeo);
    for (const bz of [90, 97, 111, 118]) {
      const b = new THREE.Mesh(bollardGeo, this._materials.darkMetal);
      b.position.set(266.8, dockY + 0.32, bz);
      b.castShadow = true;
      this.group.add(b);
      this.collisionSystem.addBoxCollider(266.5, dockY, bz - 0.25, 267.1, dockY + 0.7, bz + 0.25, {
        tag: 'bollard',
        steppable: false
      });
    }

    // 2. Ferry & Port Ticket Booth + Queue Railings (x = 236, z = 95)
    const boothGeo = new THREE.BoxGeometry(5.2, 3.2, 4.0);
    const boothRoofGeo = new THREE.BoxGeometry(6.0, 0.28, 4.8);
    const boothWinGeo = new THREE.BoxGeometry(3.2, 1.35, 0.12);
    this._disposables.push(boothGeo, boothRoofGeo, boothWinGeo);

    const booth = new THREE.Mesh(boothGeo, this._materials.resortWall);
    booth.position.set(236, dockY + 1.6, 95);
    booth.castShadow = true;
    const boothRoof = new THREE.Mesh(boothRoofGeo, this._materials.resortTeal);
    boothRoof.position.set(236, dockY + 3.3, 95);
    boothRoof.castShadow = true;
    const boothWin = new THREE.Mesh(boothWinGeo, this._materials.doorGlass);
    boothWin.position.set(236, dockY + 1.75, 97.05);
    const portSign = this._makeSignMesh('FERRY & PORT TERMINAL', '#0f766e', '#fde047', '#ffffff', 5.4, 0.85, 0.12);
    portSign.position.set(236, dockY + 3.9, 97.2);
    this.group.add(booth, boothRoof, boothWin, portSign);
    this.collisionSystem.addBoxCollider(233.3, dockY, 92.9, 238.7, dockY + 3.5, 97.1, {
      tag: 'building',
      steppable: false
    });

    const qRailGeo = new THREE.BoxGeometry(10.0, 0.9, 0.1);
    this._disposables.push(qRailGeo);
    for (const qz of [98.6, 101.2]) {
      const qr = new THREE.Mesh(qRailGeo, this._materials.hvacMetal);
      qr.position.set(244, dockY + 0.45, qz);
      this.group.add(qr);
      this.collisionSystem.addBoxCollider(239, dockY, qz - 0.1, 249, dockY + 0.95, qz + 0.1, {
        tag: 'guardrail',
        steppable: false
      });
    }

    // 3. Stacked Colorful Shipping Containers (x = 242..256, z = 112..119)
    const contGeo = new THREE.BoxGeometry(6.2, 2.6, 2.5);
    const contColors = [0xdc2626, 0x1d4ed8, 0x0d9488, 0xd97706];
    this._disposables.push(contGeo);
    const contSpecs = [
      [244, dockY + 1.3, 114.5, 0],
      [244, dockY + 1.3, 117.5, 1],
      [244, dockY + 3.9, 116.0, 2],
      [251.5, dockY + 1.3, 116.0, 3],
      [251.5, dockY + 3.9, 116.0, 0]
    ];
    for (const [cx, cy, cz, ci] of contSpecs) {
      const mat = new THREE.MeshStandardMaterial({ color: contColors[ci], roughness: 0.65 });
      this._disposables.push(mat);
      const mesh = new THREE.Mesh(contGeo, mat);
      mesh.position.set(cx, cy, cz);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      this.collisionSystem.addBoxCollider(cx - 3.1, cy - 1.3, cz - 1.25, cx + 3.1, cy + 1.3, cz + 1.25, {
        tag: 'container',
        steppable: false
      });
    }

    // 4. Tall Yellow Gantry Port Crane (x = 260, z = 113)
    const legGeo = new THREE.BoxGeometry(0.45, 9.6, 0.45);
    const boomGeo = new THREE.BoxGeometry(19.0, 0.75, 1.4);
    const cabGeo = new THREE.BoxGeometry(2.4, 2.0, 2.0);
    const cableGeo = new THREE.CylinderGeometry(0.05, 0.05, 4.4, 6);
    this._disposables.push(legGeo, boomGeo, cabGeo, cableGeo);

    for (const lx of [257.5, 262.5]) {
      for (const lz of [110.5, 116.5]) {
        const leg = new THREE.Mesh(legGeo, this._materials.yellowLine);
        leg.position.set(lx, dockY + 4.8, lz);
        leg.castShadow = true;
        this.group.add(leg);
        this.collisionSystem.addBoxCollider(lx - 0.3, dockY, lz - 0.3, lx + 0.3, dockY + 9.6, lz + 0.3, {
          tag: 'crane-leg',
          steppable: false
        });
      }
    }
    const boom = new THREE.Mesh(boomGeo, this._materials.yellowLine);
    boom.position.set(264.5, dockY + 9.8, 113.5);
    boom.castShadow = true;
    const cab = new THREE.Mesh(cabGeo, this._materials.darkMetal);
    cab.position.set(262.5, dockY + 8.4, 113.5);
    const cable = new THREE.Mesh(cableGeo, this._materials.darkMetal);
    cable.position.set(272.2, dockY + 7.4, 113.5);
    this.group.add(boom, cab, cable);

    // 5. Boarding Gangway Ramp leading to Ship Sea Berth (x = 266..275.5, z = 104)
    const gwSegs = 5;
    const gwLen = 9.5 / gwSegs;
    for (let i = 0; i < gwSegs; i++) {
      const gx0 = 266 + i * gwLen;
      const gx1 = gx0 + gwLen;
      const gy = THREE.MathUtils.lerp(dockY, 1.15, (i + 0.5) / gwSegs);
      const gwGeo = new THREE.BoxGeometry(gwLen + 0.08, 0.16, 3.0);
      this._disposables.push(gwGeo);
      const gwMesh = new THREE.Mesh(gwGeo, this._materials.boardwalk);
      gwMesh.position.set((gx0 + gx1) * 0.5, gy - 0.08, 104);
      gwMesh.rotation.z = Math.atan2(1.15 - dockY, 9.5);
      gwMesh.castShadow = true;
      gwMesh.receiveShadow = true;
      this.group.add(gwMesh);

      this.collisionSystem.addBoxCollider(gx0, -0.2, 102.5, gx1, gy, 105.5, {
        tag: 'sidewalk',
        steppable: true
      });
    }
    const gwRailGeo = new THREE.BoxGeometry(9.5, 0.85, 0.08);
    this._disposables.push(gwRailGeo);
    for (const gz of [102.55, 105.45]) {
      const gr = new THREE.Mesh(gwRailGeo, this._materials.darkMetal);
      gr.position.set(270.75, (dockY + 1.15) * 0.5 + 0.45, gz);
      gr.rotation.z = Math.atan2(1.15 - dockY, 9.5);
      this.group.add(gr);
    }

    this.collisionSystem.addZone(228, -1, 86, 276, 18, 126, 'SUNSET BAY · FERRY & PORT');
  }

  /**
   * Builds the North Regional Airport Terminal (walk-in with closed doors, check-in,
   * security arch & jet bridge), 167m Asphalt Runway, continuous Perimeter Security Fence,
   * and 5 uniformed Airport Staff / Ground Crew members.
   */
  _buildAirportAndRunway() {
    // 1. Airport Apron & Runway Peninsula Foundation (kept north of Beach z=-145 east of x=228)
    const westApronGeo = new THREE.BoxGeometry(96, 2.5, 50);
    const eastRunwayPenGeo = new THREE.BoxGeometry(100, 2.5, 31);
    this._disposables.push(westApronGeo, eastRunwayPenGeo);
    const westApron = new THREE.Mesh(westApronGeo, this._materials.asphalt);
    westApron.position.set(180, -1.25, -150);
    westApron.receiveShadow = true;
    const eastPen = new THREE.Mesh(eastRunwayPenGeo, this._materials.asphalt);
    eastPen.position.set(278, -1.25, -160.5);
    eastPen.receiveShadow = true;
    this.group.add(westApron, eastPen);

    // Concrete seawall retaining edge along z = -145 east of x = 228
    const seawallGeo = new THREE.BoxGeometry(102, 2.6, 0.8);
    this._disposables.push(seawallGeo);
    const seawall = new THREE.Mesh(seawallGeo, this._materials.curb);
    seawall.position.set(277, -1.2, -145);
    this.group.add(seawall);

    // Steppable runway & apron ground colliders (y = 0.04)
    this.collisionSystem.addBoxCollider(132, -2.5, -176, 228, 0.04, -125, {
      tag: 'sidewalk',
      steppable: true
    });
    this.collisionSystem.addBoxCollider(228, -2.5, -176, 328, 0.04, -145, {
      tag: 'sidewalk',
      steppable: true
    });

    // 2. Main Runway Strip (x = 158..325, z = -158, 16m wide -> z = -166..-150)
    const rwLen = 167;
    const rwCenterX = 241.5;
    const rwZ = -158;
    const rwY = 0.05;
    const rwGeo = new THREE.BoxGeometry(rwLen, 0.05, 16);
    this._disposables.push(rwGeo);
    const runway = new THREE.Mesh(rwGeo, this._materials.helipadSurface);
    runway.position.set(rwCenterX, rwY * 0.5, rwZ);
    runway.receiveShadow = true;
    this.group.add(runway);
    this.collisionSystem.addBoxCollider(158, 0, rwZ - 8, 325, rwY, rwZ + 8, {
      tag: 'sidewalk',
      steppable: true
    });
    this.collisionSystem.addMinimapRect(rwCenterX, rwZ, rwLen, 16, 'bridge');

    // Runway edge stripes, piano-key threshold markings, dashed centerline & edge lights
    this._addStripe(rwCenterX, rwZ - 7.6, rwLen - 2, 0.28, rwY + 0.01, this._materials.whiteLine);
    this._addStripe(rwCenterX, rwZ + 7.6, rwLen - 2, 0.28, rwY + 0.01, this._materials.whiteLine);
    for (let dx = 166; dx <= 316; dx += 8) {
      this._addStripe(dx, rwZ, 4.2, 0.36, rwY + 0.01, this._materials.whiteLine);
    }
    for (const tx of [161.5, 321.5]) {
      for (let tz = -6; tz <= 6; tz += 2) {
        this._addStripe(tx, rwZ + tz, 4.5, 0.85, rwY + 0.01, this._materials.whiteLine);
      }
    }

    const rwLightGeo = new THREE.SphereGeometry(0.16, 8, 8);
    this._disposables.push(rwLightGeo);
    for (let lx = 160; lx <= 324; lx += 16) {
      for (const lz of [rwZ - 8.3, rwZ + 8.3]) {
        const lgt = new THREE.Mesh(rwLightGeo, this._materials.helipadBeacon);
        lgt.position.set(lx, rwY + 0.16, lz);
        this.group.add(lgt);
      }
    }

    // 3. Walk-In Regional Airport Terminal ("OAKWOOD BAY AIRPORT" at x = 152, z = -133)
    const tx = 152;
    const tz = -133;
    const baseY = 0.12;
    const termW = 18;
    const termD = 10;
    const termH = 4.4;
    const wt = 0.34;
    const termGroup = new THREE.Group();
    termGroup.position.set(tx, baseY, tz);
    this.group.add(termGroup);

    const tFloorGeo = new THREE.BoxGeometry(termW, 0.12, termD);
    const tSideGeo = new THREE.BoxGeometry(wt, termH, termD);
    const tFrontSplitGeo = new THREE.BoxGeometry((termW - 2.6) * 0.5, termH, wt);
    const tDoorTopGeo = new THREE.BoxGeometry(2.6, termH - 2.7, wt);
    const tRoofGeo = new THREE.BoxGeometry(termW + 1.2, 0.35, termD + 1.6);
    this._disposables.push(tFloorGeo, tSideGeo, tFrontSplitGeo, tDoorTopGeo, tRoofGeo);

    const tFloor = new THREE.Mesh(tFloorGeo, this._materials.marble);
    tFloor.position.y = 0.06;
    tFloor.receiveShadow = true;
    const tLeft = new THREE.Mesh(tSideGeo, this._materials.resortWall);
    tLeft.position.set(-termW * 0.5 + wt * 0.5, termH * 0.5, 0);
    tLeft.castShadow = true;
    const tRight = new THREE.Mesh(tSideGeo, this._materials.resortWall);
    tRight.position.set(termW * 0.5 - wt * 0.5, termH * 0.5, 0);
    tRight.castShadow = true;
    const tRoof = new THREE.Mesh(tRoofGeo, this._materials.resortTeal);
    tRoof.position.set(0, termH + 0.17, 0);
    tRoof.castShadow = true;
    termGroup.add(tFloor, tLeft, tRight, tRoof);

    this._addLocalCollider(tx, baseY, tz, 0, 0, 0, 0, termW, 0.12, termD, { tag: 'sidewalk', steppable: true });
    this._addLocalCollider(tx, baseY, tz, 0, -termW * 0.5 + wt * 0.5, 0, 0, wt, termH, termD, { tag: 'building', steppable: false });
    this._addLocalCollider(tx, baseY, tz, 0, termW * 0.5 - wt * 0.5, 0, 0, wt, termH, termD, { tag: 'building', steppable: false });

    // South (street) & North (runway gate) walls with closed interactive doors
    for (const sz of [-1, 1]) {
      const zOff = sz * (termD * 0.5 - wt * 0.5);
      for (const sx of [-1, 1]) {
        const xOff = sx * (1.3 + (termW - 2.6) * 0.25);
        const wall = new THREE.Mesh(tFrontSplitGeo, this._materials.resortWall);
        wall.position.set(xOff, termH * 0.5, zOff);
        wall.castShadow = true;
        termGroup.add(wall);
        this._addLocalCollider(tx, baseY, tz, 0, xOff, 0, zOff, (termW - 2.6) * 0.5, termH, wt, {
          tag: 'building',
          steppable: false
        });
      }
      const dTop = new THREE.Mesh(tDoorTopGeo, this._materials.atriumGlow);
      dTop.position.set(0, 2.7 + (termH - 2.7) * 0.5, zOff);
      termGroup.add(dTop);
      this._addLocalCollider(tx, baseY, tz, 0, 0, 2.7, zOff, 2.6, termH - 2.7, wt, {
        tag: 'building',
        steppable: false
      });

      this._registerInteractiveDoor({
        group: termGroup,
        wx: tx,
        baseY,
        wz: tz,
        groupRotY: 0,
        doorRotY: sz === 1 ? 0 : Math.PI,
        lx: 0,
        ly: 0.12,
        lz: zOff,
        width: 2.4,
        height: 2.55,
        label: sz === 1 ? 'Airport Entrance Door' : 'Airport Gate Door',
        isDoubleGlass: true
      });
    }

    // Illuminated Airport Signs
    const airSignS = this._makeSignMesh('OAKWOOD BAY AIRPORT', '#0f172a', '#38bdf8', '#ffffff', 9.2, 1.1, 0.14);
    airSignS.position.set(0, termH + 0.72, termD * 0.5 + 0.2);
    const airSignN = this._makeSignMesh('OAKWOOD BAY AIRPORT', '#0f172a', '#38bdf8', '#ffffff', 9.2, 1.1, 0.14);
    airSignN.rotation.y = Math.PI;
    airSignN.position.set(0, termH + 0.72, -termD * 0.5 - 0.2);
    termGroup.add(airSignS, airSignN);

    // Terminal Interior: Check-In Counter, Security Arch Frame, Seating & Ceiling Lights
    const counterGeo = new THREE.BoxGeometry(5.0, 1.05, 1.1);
    const archPostGeo = new THREE.BoxGeometry(0.22, 2.4, 0.45);
    const archTopGeo = new THREE.BoxGeometry(1.8, 0.24, 0.45);
    const seatGeo = new THREE.BoxGeometry(3.4, 0.65, 0.8);
    const tLampGeo = new THREE.BoxGeometry(4.2, 0.08, 1.8);
    this._disposables.push(counterGeo, archPostGeo, archTopGeo, seatGeo, tLampGeo);

    const counter = new THREE.Mesh(counterGeo, this._materials.resortTeal);
    counter.position.set(5.0, 0.64, 0.4);
    counter.castShadow = true;
    const seatBench = new THREE.Mesh(seatGeo, this._materials.furnitureFabric);
    seatBench.position.set(-5.0, 0.44, 0.4);
    const tLamp = new THREE.Mesh(tLampGeo, this._materials.ceilingGlow);
    tLamp.position.set(0, termH - 0.15, 0);
    termGroup.add(counter, seatBench, tLamp);
    this._addLocalCollider(tx, baseY, tz, 0, 5.0, 0.12, 0.4, 5.0, 1.05, 1.1, { tag: 'desk', steppable: false });
    this._addLocalCollider(tx, baseY, tz, 0, -5.0, 0.12, 0.4, 3.4, 0.65, 0.8, { tag: 'bench', steppable: false });

    // Security Arch Frame (walk-through metal detector frame in front of boarding gate)
    for (const ax of [-0.78, 0.78]) {
      const ap = new THREE.Mesh(archPostGeo, this._materials.darkMetal);
      ap.position.set(ax, 1.32, -2.5);
      termGroup.add(ap);
      this._addLocalCollider(tx, baseY, tz, 0, ax, 0.12, -2.5, 0.26, 2.4, 0.45, { tag: 'security-arch', steppable: false });
    }
    const archTop = new THREE.Mesh(archTopGeo, this._materials.darkMetal);
    archTop.position.set(0, 2.52, -2.5);
    termGroup.add(archTop);

    // Boarding Walkway Ramp from North Gate out toward Runway Apron (z = -138..-146)
    const jetWalkGeo = new THREE.BoxGeometry(3.2, 0.14, 8.2);
    this._disposables.push(jetWalkGeo);
    const jetWalk = new THREE.Mesh(jetWalkGeo, this._materials.sidewalk);
    jetWalk.position.set(tx, 0.08, -142);
    jetWalk.receiveShadow = true;
    this.group.add(jetWalk);

    // 4. Perimeter Chain-Link Security Fence around Airport & Runway (only entry is through Airport Terminal)
    this._buildAirportPerimeterFence();

    // 5. Five Uniformed Airport Staff & Runway Ground Crew
    this._buildAirportStaff();

    this.collisionSystem.addOcclusionMesh(termGroup);
    this.collisionSystem.addMinimapRect(tx, tz, termW, termD, 'building');

    // Interior & Airport Zones registered BEFORE broad zones
    this.collisionSystem.addZone(
      tx - termW * 0.46,
      baseY,
      tz - termD * 0.46,
      tx + termW * 0.46,
      baseY + termH,
      tz + termD * 0.46,
      'INSIDE · OAKWOOD BAY AIRPORT'
    );
    this.collisionSystem.addZone(132, -1, -176, 328, 30, -125, 'OAKWOOD BAY · AIRPORT');
  }

  _buildAirportPerimeterFence() {
    const fenceH = 2.6;
    const fenceMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.55,
      metalness: 0.6,
      transparent: true,
      opacity: 0.48
    });
    const postGeo = new THREE.CylinderGeometry(0.06, 0.07, fenceH + 0.15, 6);
    this._disposables.push(fenceMat, postGeo);

    const addFenceSpan = (x1, z1, x2, z2) => {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      if (len < 0.5) return;
      const cx = (x1 + x2) * 0.5;
      const cz = (z1 + z2) * 0.5;
      const yaw = Math.atan2(dx, dz);

      const panelGeo = new THREE.BoxGeometry(0.06, fenceH - 0.15, len);
      const railGeo = new THREE.BoxGeometry(0.09, 0.08, len);
      this._disposables.push(panelGeo, railGeo);

      const span = new THREE.Group();
      span.position.set(cx, 0, cz);
      span.rotation.y = yaw;

      const panel = new THREE.Mesh(panelGeo, fenceMat);
      panel.position.y = fenceH * 0.5;
      const topRail = new THREE.Mesh(railGeo, this._materials.hvacMetal);
      topRail.position.y = fenceH;
      const midRail = new THREE.Mesh(railGeo, this._materials.hvacMetal);
      midRail.position.y = fenceH * 0.5;
      span.add(panel, topRail, midRail);

      const postCount = Math.max(2, Math.round(len / 8) + 1);
      for (let i = 0; i < postCount; i++) {
        const pz = -len * 0.5 + (i / (postCount - 1)) * len;
        const post = new THREE.Mesh(postGeo, this._materials.darkMetal);
        post.position.set(0, fenceH * 0.5, pz);
        span.add(post);
      }

      this.group.add(span);

      const isAlongX = Math.abs(dx) >= Math.abs(dz);
      const hx = isAlongX ? len * 0.5 : 0.25;
      const hz = isAlongX ? 0.25 : len * 0.5;
      this.collisionSystem.addBoxCollider(cx - hx, 0, cz - hz, cx + hx, fenceH + 0.2, cz + hz, {
        tag: 'airport-fence',
        steppable: false
      });
    };

    // North perimeter (x = 132..328, z = -175.8)
    addFenceSpan(132, -175.8, 328, -175.8);
    // West perimeter (x = 132.2, z = -175.8..-125.2)
    addFenceSpan(132.2, -175.8, 132.2, -125.2);
    // South perimeter West of Terminal (x = 132.2..143.0, z = -125.2, plus link to Terminal wall z = -128.0)
    addFenceSpan(132.2, -125.2, 143.0, -125.2);
    addFenceSpan(143.0, -125.2, 143.0, -128.0);
    // South perimeter East of Terminal (Terminal wall x = 161.0, z = -128.0..-125.2 -> x = 228.0)
    addFenceSpan(161.0, -128.0, 161.0, -125.2);
    addFenceSpan(161.0, -125.2, 228.0, -125.2);
    // Jog north along x = 228 to meet Runway seawall z = -145.2, then East to 327.8, then North to -175.8
    addFenceSpan(228.0, -125.2, 228.0, -145.2);
    addFenceSpan(228.0, -145.2, 327.8, -145.2);
    addFenceSpan(327.8, -145.2, 327.8, -175.8);
  }

  _buildAirportStaff() {
    const specs = [
      { x: 156.0, y: 0.24, z: -131.6, rotY: Math.PI, role: 'Check-In Agent', shirtHex: 0x1e3a8a, vestHex: 0x0f172a, hasWands: false },
      { x: 150.2, y: 0.24, z: -135.2, rotY: 0, role: 'Security Officer', shirtHex: 0x334155, vestHex: 0x1d4ed8, hasWands: false },
      { x: 154.0, y: 0.24, z: -137.0, rotY: 0, role: 'Gate Attendant', shirtHex: 0x0f766e, vestHex: 0x1e293b, hasWands: false },
      { x: 176.5, y: 0.05, z: -151.0, rotY: -Math.PI / 4, role: 'Runway Marshaller', shirtHex: 0xf8fafc, vestHex: 0x84cc16, hasWands: true },
      { x: 190.5, y: 0.05, z: -164.5, rotY: (3 * Math.PI) / 4, role: 'Ground Technician', shirtHex: 0x475569, vestHex: 0xf97316, hasWands: true }
    ];

    const legGeo = new THREE.BoxGeometry(0.16, 0.78, 0.18);
    const torsoGeo = new THREE.BoxGeometry(0.44, 0.56, 0.24);
    const armGeo = new THREE.BoxGeometry(0.13, 0.52, 0.14);
    const headGeo = new THREE.SphereGeometry(0.14, 10, 8);
    const capGeo = new THREE.CylinderGeometry(0.15, 0.16, 0.08, 10);
    const wandGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.34, 6);
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xd69d78, roughness: 0.65 });
    const wandMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xfb923c,
      emissiveIntensity: 1.1,
      roughness: 0.3
    });
    this._disposables.push(legGeo, torsoGeo, armGeo, headGeo, capGeo, wandGeo, pantsMat, skinMat, wandMat);

    for (let i = 0; i < specs.length; i++) {
      const s = specs[i];
      const staff = new THREE.Group();
      staff.position.set(s.x, s.y, s.z);
      staff.rotation.y = s.rotY;

      const vestMat = new THREE.MeshStandardMaterial({ color: s.vestHex, roughness: 0.65 });
      const shirtMat = new THREE.MeshStandardMaterial({ color: s.shirtHex, roughness: 0.72 });
      this._disposables.push(vestMat, shirtMat);

      for (const lx of [-0.1, 0.1]) {
        const leg = new THREE.Mesh(legGeo, pantsMat);
        leg.position.set(lx, 0.39, 0);
        leg.castShadow = true;
        staff.add(leg);
      }

      const torso = new THREE.Mesh(torsoGeo, vestMat);
      torso.position.y = 1.06;
      torso.castShadow = true;
      staff.add(torso);

      const leftArmPivot = new THREE.Group();
      leftArmPivot.position.set(-0.29, 1.28, 0);
      const rightArmPivot = new THREE.Group();
      rightArmPivot.position.set(0.29, 1.28, 0);

      for (const [pivot, sx] of [
        [leftArmPivot, -1],
        [rightArmPivot, 1]
      ]) {
        const arm = new THREE.Mesh(armGeo, shirtMat);
        arm.position.set(0, -0.24, 0);
        arm.castShadow = true;
        pivot.add(arm);
        if (s.hasWands) {
          const wand = new THREE.Mesh(wandGeo, wandMat);
          wand.position.set(0, -0.56, 0.08);
          wand.rotation.x = Math.PI * 0.38;
          pivot.add(wand);
          pivot.rotation.z = sx * 0.45;
        }
        staff.add(pivot);
      }

      const headGroup = new THREE.Group();
      headGroup.position.y = 1.48;
      const head = new THREE.Mesh(headGeo, skinMat);
      const cap = new THREE.Mesh(capGeo, vestMat);
      cap.position.y = 0.11;
      headGroup.add(head, cap);
      staff.add(headGroup);

      this.group.add(staff);
      this.collisionSystem.addBoxCollider(s.x - 0.32, s.y, s.z - 0.32, s.x + 0.32, s.y + 1.72, s.z + 0.32, {
        tag: 'airport-staff',
        steppable: false
      });

      this.airportStaff.push({
        role: s.role,
        group: staff,
        headGroup,
        leftArmPivot,
        rightArmPivot,
        hasWands: s.hasWands,
        phase: i * 1.35
      });
    }
  }

  /**
   * Returns exact transport spawn anchors for Metro Bus, Harbor Ferry/Cargo Ship,
   * and Regional Runway Jet.
   */
  getTransportAnchors() {
    return {
      portBerth: { x: 278, y: -0.35, z: 104, rotY: 0 },
      runwayPlane: { x: 182, y: 0.05, z: -158, rotY: Math.PI / 2 },
      busStops: [
        { x: 140, y: 0.05, z: -3.2, rotY: Math.PI / 2 },
        { x: 195, y: 0.05, z: 61.2, rotY: -Math.PI / 2 }
      ]
    };
  }

  /**
   * Returns rooftop helipad anchors, each with 2 side-by-side Helicopter Parking Spaces (H1 & H2).
   */
  getHelipadAnchors() {
    return this.helipads;
  }

  /**
   * Returns exact world-space anchors for AnimalSystem population across
   * Town Parks, Town Plazas, Library Plaza, Beach Shore, and River/Ocean Sky.
   */
  getAnimalZones() {
    return {
      parkAnchors: [
        { x: 180, y: 0.14, z: 30, radius: 18, label: 'OAKWOOD BAY · CENTRAL PARK' },
        { x: 166, y: 0.14, z: 19, radius: 7, label: 'CENTRAL PARK NORTHWEST' },
        { x: 194, y: 0.14, z: 41, radius: 7, label: 'CENTRAL PARK SOUTHEAST' }
      ],
      libraryPlaza: { x: 178, y: 0.14, z: -15, radius: 11, label: 'OAKWOOD BAY · CITY LIBRARY' },
      townPlazas: [
        { x: 136, y: 0.14, z: -10, radius: 6, label: 'MARKET ST NORTH PLAZA' },
        { x: 136, y: 0.14, z: 10, radius: 6, label: 'MARKET ST SOUTH PLAZA' },
        { x: 240, y: 0.22, z: -42, radius: 9, label: 'SUNSET BAY · RESORT' },
        { x: 229, y: 0.22, z: 24, radius: 8, label: 'SUNSET BAY BOARDWALK' }
      ],
      beachShore: {
        x: 246,
        y: 0.08,
        z: 10,
        radius: 18,
        shoreX: 254,
        waterX: 261,
        waterY: -0.35,
        minX: 236,
        maxX: 256,
        minZ: -110,
        maxZ: 110,
        waterEdgeX: 258,
        pierZ: 24,
        label: 'SUNSET BAY · BEACH & SEASHORE'
      },
      riverSky: {
        x: 96,
        y: 18,
        z: 0,
        radius: 36,
        bankLeftX: 72.5,
        bankRightX: 119.5,
        waterY: -0.35,
        minZ: -120,
        maxZ: 120,
        riverCenter: { x: 96, y: 18, z: 0, radiusX: 22, radiusZ: 95 },
        parkCenter: { x: 180, y: 20, z: 30, radiusX: 28, radiusZ: 26 },
        oceanCenter: { x: 276, y: 19, z: 10, radiusX: 28, radiusZ: 95 }
      }
    };
  }

  applyGraphicsSettings(settings) {
    this.vegetationFactory?.setGraphicsQuality(settings);
  }

  update(dt, elapsedSec, playerPos = null) {
    // 1. Smoothly animate interactive doors
    const safeDt = Math.min(dt || 0.016, 0.05);
    const doorAlpha = 1 - Math.exp(-10 * safeDt);
    for (let i = 0; i < this.doors.length; i++) {
      const door = this.doors[i];
      if (Math.abs(door.currentAngle - door.targetAngle) > 0.002) {
        door.currentAngle = THREE.MathUtils.lerp(door.currentAngle, door.targetAngle, doorAlpha);
        door.pivot.rotation.y = door.currentAngle;
      } else if (door.currentAngle !== door.targetAngle) {
        door.currentAngle = door.targetAngle;
        door.pivot.rotation.y = door.targetAngle;
      }
    }

    // 2. Central Park fountain water jet & basin shimmer (skip when far west in Oakwood)
    const nearPark =
      !playerPos || (Math.abs(playerPos.x - 180) < 110 && Math.abs(playerPos.z - 30) < 110);
    if (nearPark) {
      for (let i = 0; i < this._fountainJets.length; i++) {
        const jet = this._fountainJets[i];
        const pulse = Math.sin(elapsedSec * 5.2 + jet.phase);
        if (jet.isRing) {
          const s = 0.92 + 0.12 * pulse;
          jet.mesh.scale.set(s, s, 1);
          jet.mesh.position.y = jet.baseY + pulse * 0.08;
        } else {
          jet.mesh.scale.set(1, 0.9 + 0.15 * pulse, 1);
          jet.mesh.position.y = jet.baseY + pulse * 0.06;
        }
      }
    }

    // 3. Ocean wave vertex swell & shore surf oscillation (skip when far from coast, throttle 20Hz)
    const nearCoast = !playerPos || playerPos.x > 110;
    if (nearCoast) {
      this._waveAccum += safeDt;
      if (this._waveAccum >= 0.05 && this._oceanMesh && this._oceanBaseX && this._oceanBaseZ) {
        this._waveAccum = 0;
        const posAttr = this._oceanMesh.geometry.attributes.position;
        for (let i = 0; i < posAttr.count; i++) {
          const bx = this._oceanBaseX[i];
          const bz = this._oceanBaseZ[i];
          const shoreFade = THREE.MathUtils.clamp((bx + 46) / 14, 0.08, 1.0);
          const wave =
            Math.sin(bx * 0.24 - elapsedSec * 1.9 + bz * 0.06) * 0.18 +
            Math.cos(bz * 0.14 + elapsedSec * 1.2) * 0.07;
          posAttr.setY(i, wave * shoreFade);
        }
        posAttr.needsUpdate = true;
      }

      if (this._oceanTex) {
        this._oceanTex.offset.y = (elapsedSec * 0.018) % 1;
      }

      if (this._surfMesh && this._surfMat) {
        const wash = Math.sin(elapsedSec * 1.6);
        this._surfMesh.position.x = 258.2 + wash * 1.35;
        this._surfMat.opacity = 0.45 + (wash * 0.5 + 0.5) * 0.35;
      }
    }

    // 4. Subtle animated idle/marshalling cues for uniformed Airport Staff (only near Airport)
    const nearAirport = !playerPos || (playerPos.x > 85 && playerPos.z < -25);
    if (nearAirport) {
      for (let i = 0; i < this.airportStaff.length; i++) {
        const s = this.airportStaff[i];
        const t = elapsedSec + s.phase;
        s.headGroup.rotation.y = Math.sin(t * 0.9) * 0.24;
        if (s.hasWands) {
          s.leftArmPivot.rotation.x = -1.1 + Math.sin(t * 3.4) * 0.38;
          s.rightArmPivot.rotation.x = -1.1 + Math.sin(t * 3.4 + 0.4) * 0.38;
        } else {
          s.leftArmPivot.rotation.x = Math.sin(t * 1.3) * 0.06;
          s.rightArmPivot.rotation.x = -Math.sin(t * 1.3) * 0.06;
        }
      }
    }

    // 5. Distance-cull heavy interior staircase & trim groups beyond 58m (~4 Hz check)
    if (playerPos && this._cullableDetails.length > 0) {
      this._detailCullAccum += safeDt;
      if (this._detailCullAccum >= 0.25) {
        this._detailCullAccum = 0;
        const maxDistSq = 58 * 58;
        for (let i = 0; i < this._cullableDetails.length; i++) {
          const entry = this._cullableDetails[i];
          const dx = entry.x - playerPos.x;
          const dz = entry.z - playerPos.z;
          const vis = dx * dx + dz * dz <= maxDistSq;
          if (entry.obj.visible !== vis) {
            entry.obj.visible = vis;
          }
        }
      }
    }
  }

  dispose() {
    this.vegetationFactory?.dispose();
    this.propFactory?.dispose();
    for (const item of this._disposables) {
      item?.dispose?.();
    }
    this._disposables.length = 0;
    this._textureCache.clear();
    this.doors.length = 0;
    this.helipads.length = 0;
    this.airportStaff.length = 0;
    this._cullableDetails.length = 0;
  }
}
