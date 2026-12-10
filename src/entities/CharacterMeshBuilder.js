import * as THREE from 'three';

/**
 * Builds a realistic-proportioned, anatomical 3D character matching the reference:
 * short-sleeve light-grey/blue crew-neck t-shirt, faded indigo denim jeans,
 * black sneakers with twin white side stripes and gum rubber soles, bare arms
 * with a left silver wristwatch, and short brown hair with trimmed beard.
 */
export function buildRealisticCharacter() {
  const root = new THREE.Group();
  const visualPivot = new THREE.Group();
  root.add(visualPivot);

  const textures = createCharacterTextures();

  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xd9a180,
    roughness: 0.62,
    metalness: 0.02
  });
  const headMat = new THREE.MeshStandardMaterial({
    map: textures.faceTex,
    roughness: 0.64,
    metalness: 0.02
  });
  const hairMat = new THREE.MeshStandardMaterial({
    map: textures.hairTex,
    roughness: 0.82
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    map: textures.shirtTex,
    bumpMap: textures.shirtTex,
    bumpScale: 0.008,
    roughness: 0.84
  });
  const jeansMat = new THREE.MeshStandardMaterial({
    map: textures.jeansTex,
    bumpMap: textures.jeansTex,
    bumpScale: 0.01,
    roughness: 0.86
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    map: textures.shoeTex,
    roughness: 0.52,
    metalness: 0.08
  });
  const soleMat = new THREE.MeshStandardMaterial({
    color: 0x5c3a25,
    roughness: 0.78
  });
  const watchMetalMat = new THREE.MeshStandardMaterial({
    color: 0xd5dbe3,
    roughness: 0.22,
    metalness: 0.88
  });
  const watchDialMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.15,
    metalness: 0.5
  });

  // 1. Torso pivot at hip height (y = 0.90m)
  const torsoBaseY = 0.9;
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, torsoBaseY, 0);
  visualPivot.add(torsoGroup);

  // Jeans Pelvis / Waist bridging smoothly into thighs and shirt
  const pelvisGeo = createLoftedMesh(
    [
      { y: -0.05, rx: 0.158, rz: 0.104, oz: -0.004 },
      { y: 0.01, rx: 0.165, rz: 0.108, oz: 0 },
      { y: 0.06, rx: 0.156, rz: 0.102, oz: 0.002 },
      { y: 0.09, rx: 0.148, rz: 0.098, oz: 0.002 }
    ],
    18
  );
  const pelvisMesh = new THREE.Mesh(pelvisGeo, jeansMat);
  pelvisMesh.castShadow = true;
  pelvisMesh.receiveShadow = true;
  torsoGroup.add(pelvisMesh);

  // Crew-neck T-Shirt Torso (natural athletic V-taper + subtle tuck wrinkles)
  const shirtGeo = createLoftedMesh(
    [
      { y: 0.065, rx: 0.152, rz: 0.101, oz: 0.003 },
      { y: 0.16, rx: 0.146, rz: 0.098, oz: 0.004 },
      { y: 0.29, rx: 0.166, rz: 0.11, oz: 0.006 },
      { y: 0.42, rx: 0.188, rz: 0.116, oz: 0.004 },
      { y: 0.5, rx: 0.175, rz: 0.102, oz: -0.002 },
      { y: 0.555, rx: 0.072, rz: 0.066, oz: -0.004 }
    ],
    20
  );
  const shirtMesh = new THREE.Mesh(shirtGeo, shirtMat);
  shirtMesh.castShadow = true;
  shirtMesh.receiveShadow = true;
  torsoGroup.add(shirtMesh);

  // Crew neck collar trim
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.014, 8, 16), shirtMat);
  collar.rotation.x = Math.PI / 2 + 0.12;
  collar.position.set(0, 0.552, 0.004);
  torsoGroup.add(collar);

  // Neck
  const neckGeo = createLoftedMesh(
    [
      { y: 0.54, rx: 0.058, rz: 0.058 },
      { y: 0.61, rx: 0.051, rz: 0.053 },
      { y: 0.66, rx: 0.05, rz: 0.052 }
    ],
    14
  );
  const neck = new THREE.Mesh(neckGeo, skinMat);
  neck.castShadow = true;
  torsoGroup.add(neck);

  // 2. Head Group (realistic 1:7.5 human scale)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.65, 0.005);

  // Sculpted anatomical head (jaw -> cheek -> cranium -> crown)
  const headGeo = createLoftedMesh(
    [
      { y: -0.015, rx: 0.042, rz: 0.058, oz: 0.018 },
      { y: 0.025, rx: 0.064, rz: 0.078, oz: 0.014 },
      { y: 0.075, rx: 0.074, rz: 0.09, oz: 0.006 },
      { y: 0.13, rx: 0.077, rz: 0.094, oz: 0.0 },
      { y: 0.18, rx: 0.066, rz: 0.082, oz: -0.005 },
      { y: 0.21, rx: 0.036, rz: 0.046, oz: -0.008 }
    ],
    20
  );
  const headMesh = new THREE.Mesh(headGeo, headMat);
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  // Sculpted nose
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.04, 8), skinMat);
  nose.rotation.x = Math.PI / 2 + 0.15;
  nose.position.set(0, 0.082, 0.095);
  headGroup.add(nose);

  // Ears
  for (const ex of [-0.074, 0.074]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), skinMat);
    ear.scale.set(0.45, 1.15, 0.78);
    ear.position.set(ex, 0.092, -0.004);
    headGroup.add(ear);
  }

  // Short cropped textured brown hair cap
  const hairBack = new THREE.Mesh(
    new THREE.SphereGeometry(0.089, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.64),
    hairMat
  );
  hairBack.scale.set(0.92, 1.05, 1.08);
  hairBack.rotation.x = -0.32;
  hairBack.position.set(0, 0.125, -0.012);
  hairBack.castShadow = true;

  const hairTop = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.068, 6, 12), hairMat);
  hairTop.rotation.x = Math.PI / 2 - 0.14;
  hairTop.scale.set(1.16, 1, 0.66);
  hairTop.position.set(0, 0.182, 0.008);
  hairTop.castShadow = true;
  headGroup.add(hairBack, hairTop);

  torsoGroup.add(headGroup);

  // 3. Articulated Arms (Short-Sleeve T-Shirt + Bare Muscular Forearm + Left Watch + Hand)
  const buildArm = (sideX, isLeft) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(sideX, 0.49, 0);

    // T-shirt short sleeve cap
    const sleeveGeo = createLoftedMesh(
      [
        { y: -0.135, rx: 0.056, rz: 0.058 },
        { y: -0.05, rx: 0.062, rz: 0.064 },
        { y: 0.025, rx: 0.06, rz: 0.062 },
        { y: 0.055, rx: 0.044, rz: 0.046 }
      ],
      14
    );
    const sleeve = new THREE.Mesh(sleeveGeo, shirtMat);
    sleeve.castShadow = true;

    // Bare upper bicep below sleeve
    const bicepGeo = createLoftedMesh(
      [
        { y: -0.27, rx: 0.044, rz: 0.044 },
        { y: -0.18, rx: 0.05, rz: 0.051 },
        { y: -0.11, rx: 0.051, rz: 0.052 }
      ],
      12
    );
    const bicep = new THREE.Mesh(bicepGeo, skinMat);
    bicep.castShadow = true;

    const elbow = new THREE.Group();
    elbow.position.y = -0.265;

    // Bare tapered forearm
    const forearmGeo = createLoftedMesh(
      [
        { y: -0.245, rx: 0.031, rz: 0.029 },
        { y: -0.12, rx: 0.042, rz: 0.04 },
        { y: -0.03, rx: 0.045, rz: 0.044 },
        { y: 0.015, rx: 0.042, rz: 0.041 }
      ],
      12
    );
    const forearm = new THREE.Mesh(forearmGeo, skinMat);
    forearm.castShadow = true;
    elbow.add(forearm);

    // Silver wristwatch on left wrist (matching reference image)
    if (isLeft) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.022, 12), watchMetalMat);
      band.position.y = -0.215;
      const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.01, 12), watchDialMat);
      dial.rotation.z = Math.PI / 2;
      dial.position.set(0.033, -0.215, 0.005);
      elbow.add(band, dial);
    }

    // Sculpted hand & thumb
    const handGroup = new THREE.Group();
    handGroup.position.set(0, -0.285, 0.006);
    const palm = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.046, 5, 10), skinMat);
    palm.scale.set(0.68, 1, 1.15);
    palm.castShadow = true;
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.024, 4, 6), skinMat);
    thumb.position.set(isLeft ? -0.014 : 0.014, 0.008, 0.026);
    thumb.rotation.x = 0.45;
    handGroup.add(palm, thumb);

    elbow.add(handGroup);
    shoulder.add(sleeve, bicep, elbow);
    torsoGroup.add(shoulder);
    return { shoulder, elbow };
  };

  // In +Z forward local space, +X is character's left side and -X is character's right side
  const rightArm = buildArm(-0.205, false);
  const leftArm = buildArm(0.205, true);

  // 4. Articulated Legs (Faded Indigo Denim Jeans + Black/White-Stripe Sneakers)
  const buildLeg = (sideX) => {
    const hip = new THREE.Group();
    hip.position.set(sideX, torsoBaseY, 0);

    // Tapered denim thigh
    const thighGeo = createLoftedMesh(
      [
        { y: -0.43, rx: 0.06, rz: 0.062 },
        { y: -0.24, rx: 0.074, rz: 0.078 },
        { y: -0.08, rx: 0.086, rz: 0.09 },
        { y: 0.02, rx: 0.084, rz: 0.088 }
      ],
      16
    );
    const thigh = new THREE.Mesh(thighGeo, jeansMat);
    thigh.castShadow = true;
    thigh.receiveShadow = true;

    const knee = new THREE.Group();
    knee.position.y = -0.42;

    // Tapered denim lower leg / calf
    const shinGeo = createLoftedMesh(
      [
        { y: -0.415, rx: 0.048, rz: 0.052 },
        { y: -0.28, rx: 0.054, rz: 0.058 },
        { y: -0.14, rx: 0.061, rz: 0.066 },
        { y: 0.02, rx: 0.06, rz: 0.062 }
      ],
      14
    );
    const shin = new THREE.Mesh(shinGeo, jeansMat);
    shin.castShadow = true;
    shin.receiveShadow = true;

    // Black sneaker with twin white side stripes + gum sole
    const shoeGroup = new THREE.Group();
    shoeGroup.position.set(0, -0.445, 0.036);

    const shoeUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.135, 6, 12), shoeMat);
    shoeUpper.rotation.x = Math.PI / 2;
    shoeUpper.scale.set(1.12, 1, 0.8);
    shoeUpper.position.y = 0.012;
    shoeUpper.castShadow = true;

    const shoeSole = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.14, 4, 10), soleMat);
    shoeSole.rotation.x = Math.PI / 2;
    shoeSole.scale.set(1.16, 1, 0.34);
    shoeSole.position.y = -0.022;
    shoeSole.castShadow = true;

    shoeGroup.add(shoeUpper, shoeSole);
    knee.add(shin, shoeGroup);
    hip.add(thigh, knee);
    visualPivot.add(hip);
    return { hip, knee };
  };

  const leftLeg = buildLeg(-0.095);
  const rightLeg = buildLeg(0.095);

  return {
    root,
    visualPivot,
    torsoGroup,
    torsoBaseY,
    headGroup,
    leftArmPivot: leftArm.shoulder,
    leftElbowPivot: leftArm.elbow,
    rightArmPivot: rightArm.shoulder,
    rightElbowPivot: rightArm.elbow,
    leftLegPivot: leftLeg.hip,
    leftKneePivot: leftLeg.knee,
    rightLegPivot: rightLeg.hip,
    rightKneePivot: rightLeg.knee
  };
}

/**
 * Generates a smooth lofted organic mesh from elliptical cross-section rings,
 * mapping U=0.5 to front (+Z) and U=0/1 to back (-Z) for intuitive clothing painting.
 */
export function createLoftedMesh(rings, radialSegs = 16) {
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let r = 0; r < rings.length; r++) {
    const ring = rings[r];
    const v = r / (rings.length - 1);
    const ox = ring.ox || 0;
    const oz = ring.oz || 0;

    for (let s = 0; s <= radialSegs; s++) {
      const u = s / radialSegs;
      const theta = (u - 0.5) * Math.PI * 2; // 0 at u=0.5 (+Z front)
      const x = ox + Math.sin(theta) * ring.rx;
      const z = oz + Math.cos(theta) * ring.rz;
      positions.push(x, ring.y, z);
      uvs.push(u, v);
    }
  }

  const stride = radialSegs + 1;
  for (let r = 0; r < rings.length - 1; r++) {
    for (let s = 0; s < radialSegs; s++) {
      const a = r * stride + s;
      const b = a + 1;
      const c = (r + 1) * stride + s;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createCharacterTextures() {
  // 1. Light grey-blue crew-neck t-shirt with chest pocket & soft cloth fold shading
  const shirtCanvas = document.createElement('canvas');
  shirtCanvas.width = 256;
  shirtCanvas.height = 256;
  const sctx = shirtCanvas.getContext('2d');
  sctx.fillStyle = '#cbd5e0';
  sctx.fillRect(0, 0, 256, 256);

  // Subtle cotton weave & light/shadow folds near waist
  for (let i = 0; i < 3500; i++) {
    sctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(60,75,95,0.05)';
    sctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  for (let f = 0; f < 6; f++) {
    const fy = 28 + f * 12;
    sctx.strokeStyle = 'rgba(85, 100, 120, 0.16)';
    sctx.lineWidth = 2;
    sctx.beginPath();
    sctx.moveTo(0, fy);
    sctx.bezierCurveTo(85, fy + 6, 170, fy - 5, 256, fy + 3);
    sctx.stroke();
  }
  // Left-chest pocket on front (u ~ 0.54, v ~ 0.65) -> canvas Y is inverted in Three.js (y=0 top)
  sctx.strokeStyle = 'rgba(90, 105, 125, 0.45)';
  sctx.lineWidth = 2;
  sctx.strokeRect(142, 74, 24, 28);
  const shirtTex = new THREE.CanvasTexture(shirtCanvas);
  shirtTex.colorSpace = THREE.SRGBColorSpace;

  // 2. Faded indigo denim jeans (front thigh fades + rear pockets & belt loops)
  const jeansCanvas = document.createElement('canvas');
  jeansCanvas.width = 256;
  jeansCanvas.height = 256;
  const jctx = jeansCanvas.getContext('2d');
  jctx.fillStyle = '#283d58';
  jctx.fillRect(0, 0, 256, 256);

  // Front thigh fade (centered around u = 0.5 -> x = 128)
  const fadeGrad = jctx.createRadialGradient(128, 120, 8, 128, 120, 74);
  fadeGrad.addColorStop(0, 'rgba(98, 126, 162, 0.62)');
  fadeGrad.addColorStop(1, 'rgba(40, 61, 88, 0)');
  jctx.fillStyle = fadeGrad;
  jctx.fillRect(40, 20, 176, 220);

  // Denim twill grain
  for (let i = 0; i < 4500; i++) {
    jctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(10,18,30,0.08)';
    jctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 1);
  }

  // Rear pockets & top stitching (back is u ~ 0 and u ~ 1 -> x near 18 and 238)
  jctx.fillStyle = '#21334a';
  jctx.strokeStyle = '#6c7c92';
  jctx.lineWidth = 2;
  jctx.fillRect(10, 48, 40, 44);
  jctx.strokeRect(10, 48, 40, 44);
  jctx.fillRect(206, 48, 40, 44);
  jctx.strokeRect(206, 48, 40, 44);

  const jeansTex = new THREE.CanvasTexture(jeansCanvas);
  jeansTex.wrapS = THREE.RepeatWrapping;
  jeansTex.colorSpace = THREE.SRGBColorSpace;

  // 3. Black sneaker with twin diagonal white side stripes
  const shoeCanvas = document.createElement('canvas');
  shoeCanvas.width = 128;
  shoeCanvas.height = 128;
  const shctx = shoeCanvas.getContext('2d');
  shctx.fillStyle = '#191c22';
  shctx.fillRect(0, 0, 128, 128);
  shctx.fillStyle = '#f1f5f9';
  for (const sx of [52, 72]) {
    shctx.beginPath();
    shctx.moveTo(sx, 110);
    shctx.lineTo(sx + 10, 110);
    shctx.lineTo(sx + 24, 30);
    shctx.lineTo(sx + 14, 30);
    shctx.closePath();
    shctx.fill();
  }
  const shoeTex = new THREE.CanvasTexture(shoeCanvas);
  shoeTex.colorSpace = THREE.SRGBColorSpace;

  // 4. Head & short trimmed beard/stubble + eyes/brows (front is u=0.5 -> x=128)
  const faceCanvas = document.createElement('canvas');
  faceCanvas.width = 256;
  faceCanvas.height = 256;
  const fctx = faceCanvas.getContext('2d');
  fctx.fillStyle = '#d9a180';
  fctx.fillRect(0, 0, 256, 256);

  // Subtle beard/stubble covering lower jaw (remember V=0 is bottom jaw -> canvas y near bottom 165..256)
  const beardGrad = fctx.createLinearGradient(0, 145, 0, 256);
  beardGrad.addColorStop(0, 'rgba(58, 42, 33, 0)');
  beardGrad.addColorStop(0.25, 'rgba(58, 42, 33, 0.42)');
  beardGrad.addColorStop(1, 'rgba(46, 33, 26, 0.78)');
  fctx.fillStyle = beardGrad;
  fctx.fillRect(72, 145, 112, 110);

  // Mustache & mouth
  fctx.fillStyle = 'rgba(55, 38, 30, 0.72)';
  fctx.fillRect(114, 174, 28, 7);
  fctx.fillStyle = '#9f6152';
  fctx.fillRect(117, 184, 22, 5);

  // Eyebrows & natural eyes (v ~ 0.55 -> canvas y ~ 115)
  fctx.fillStyle = '#382920';
  fctx.fillRect(98, 108, 22, 5);
  fctx.fillRect(136, 108, 22, 5);
  fctx.fillStyle = '#f8fafc';
  fctx.fillRect(102, 118, 15, 7);
  fctx.fillRect(139, 118, 15, 7);
  fctx.fillStyle = '#2c221d';
  fctx.fillRect(107, 118, 6, 7);
  fctx.fillRect(144, 118, 6, 7);

  // Hairline at back/top (y = 0..70)
  fctx.fillStyle = '#3b2c22';
  fctx.fillRect(0, 0, 256, 68);
  fctx.fillRect(0, 68, 74, 130);
  fctx.fillRect(182, 68, 74, 130);

  const faceTex = new THREE.CanvasTexture(faceCanvas);
  faceTex.colorSpace = THREE.SRGBColorSpace;

  // 5. Textured short brown hair
  const hairCanvas = document.createElement('canvas');
  hairCanvas.width = 128;
  hairCanvas.height = 128;
  const hctx = hairCanvas.getContext('2d');
  hctx.fillStyle = '#3a2b22';
  hctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i++) {
    hctx.fillStyle = i % 2 === 0 ? 'rgba(82,62,48,0.45)' : 'rgba(28,20,16,0.45)';
    hctx.fillRect(Math.random() * 128, Math.random() * 128, 2, 6);
  }
  const hairTex = new THREE.CanvasTexture(hairCanvas);
  hairTex.colorSpace = THREE.SRGBColorSpace;

  return { shirtTex, jeansTex, shoeTex, faceTex, hairTex };
}
