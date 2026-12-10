import * as THREE from 'three';
import { createLoftedMesh } from './CharacterMeshBuilder.js';

const SKIN_TONES = ['#f2cbb0', '#e3b291', '#d69d78', '#b87d56', '#8d583a', '#633c27'];
const HAIR_COLORS = ['#241b16', '#3d2b1f', '#5a3d28', '#8b5e34', '#c99e57', '#6c727d'];
const SHIRT_COLORS = [
  '#3b6ea5', '#b84a45', '#4f7d5e', '#d69e46', '#6b5b8c',
  '#cad3dd', '#2f3a47', '#b9694a', '#3b827c', '#9c516b'
];
const PANTS_COLORS = ['#283b54', '#1f2937', '#4a4339', '#6e6452', '#353e4a', '#3d2e29'];
const SHOE_COLORS = ['#1b1f26', '#dfe4ea', '#4a3525', '#2c3e55'];

const MALE_FIRST_NAMES = ['Alex', 'Marcus', 'Daniel', 'Liam', 'Carlos', 'Noah', 'Ethan', 'David', 'Sam', 'Owen'];
const FEMALE_FIRST_NAMES = ['Maya', 'Elena', 'Sophia', 'Chloe', 'Hannah', 'Nadia', 'Claire', 'Grace', 'Zoe', 'Ava'];

let _sharedTextures = null;

function getSharedNPCTextures() {
  if (_sharedTextures) return _sharedTextures;

  // Shared subtle cotton weave normal/bump texture
  const weaveCanvas = document.createElement('canvas');
  weaveCanvas.width = 128;
  weaveCanvas.height = 128;
  const wctx = weaveCanvas.getContext('2d');
  wctx.fillStyle = '#d4d4d4';
  wctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1600; i++) {
    wctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(40,40,40,0.08)';
    wctx.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
  }
  const weaveTex = new THREE.CanvasTexture(weaveCanvas);
  weaveTex.wrapS = THREE.RepeatWrapping;
  weaveTex.wrapT = THREE.RepeatWrapping;
  weaveTex.colorSpace = THREE.SRGBColorSpace;

  // Shared neutral face detail texture (tinted per NPC skin color)
  const faceCanvas = document.createElement('canvas');
  faceCanvas.width = 128;
  faceCanvas.height = 128;
  const fctx = faceCanvas.getContext('2d');
  fctx.fillStyle = '#ffffff';
  fctx.fillRect(0, 0, 128, 128);
  // Subtle eyebrows & eyes around front u=0.5 (x=64)
  fctx.fillStyle = '#261d17';
  fctx.fillRect(48, 54, 12, 3);
  fctx.fillRect(68, 54, 12, 3);
  fctx.fillStyle = '#f8fafc';
  fctx.fillRect(50, 59, 8, 4);
  fctx.fillRect(70, 59, 8, 4);
  fctx.fillStyle = '#1f1814';
  fctx.fillRect(53, 59, 3, 4);
  fctx.fillRect(73, 59, 3, 4);
  // Mouth accent
  fctx.fillStyle = '#b46f64';
  fctx.fillRect(59, 91, 10, 3);

  const faceOverlayTex = new THREE.CanvasTexture(faceCanvas);
  faceOverlayTex.colorSpace = THREE.SRGBColorSpace;

  _sharedTextures = { weaveTex, faceOverlayTex };
  return _sharedTextures;
}

/**
 * Generates deterministic or randomized realistic pedestrian appearance profiles
 * with varied gender, body shape, height, clothing, hair, and skin tone.
 */
export function createNPCAppearance(seedIndex = 0, options = {}) {
  const pick = (arr, offset = 0) => arr[Math.abs(seedIndex * 7 + offset) % arr.length];
  const ageGroup = options.ageGroup || 'adult'; // 'child' | 'adult' | 'elder'
  const gender = options.gender || (seedIndex % 2 === 0 ? 'male' : 'female');
  const bodyShapes = ageGroup === 'child' ? ['slim', 'average'] : ['slim', 'average', 'athletic', 'broad'];
  const maleHair = ['short-crop', 'side-part', 'buzz'];
  const femaleHair = ['ponytail', 'bob', 'long-waves'];
  const outfits =
    ageGroup === 'child'
      ? ['tee-jeans', 'hoodie-joggers']
      : gender === 'female'
        ? ['tee-jeans', 'blouse-slacks', 'cardigan-skirt', 'hoodie-joggers']
        : ['tee-jeans', 'jacket-chinos', 'hoodie-joggers', 'polo-chinos'];

  let heightScale;
  if (ageGroup === 'child') {
    heightScale = 0.76 + ((seedIndex * 3) % 5) * 0.018;
  } else {
    heightScale =
      gender === 'female'
        ? 0.93 + ((seedIndex * 3) % 8) * 0.014
        : 0.96 + ((seedIndex * 5) % 9) * 0.013;
  }

  const firstName =
    gender === 'female' ? pick(FEMALE_FIRST_NAMES, 1) : pick(MALE_FIRST_NAMES, 2);

  return {
    name: options.name || `${firstName}`,
    ageGroup,
    gender,
    bodyShape: pick(bodyShapes, 3),
    heightScale,
    skinColor: options.skinColor || pick(SKIN_TONES, 1),
    hairColor: ageGroup === 'elder' ? '#8c94a0' : pick(HAIR_COLORS, 5),
    hairStyle: gender === 'female' ? pick(femaleHair, 2) : pick(maleHair, 4),
    outfitStyle: pick(outfits, 3),
    shirtColor: pick(SHIRT_COLORS, 2),
    pantsColor: pick(PANTS_COLORS, 4),
    shoeColor: pick(SHOE_COLORS, 1),
    hasBag: ageGroup !== 'child' && seedIndex % 4 === 1,
    hasCap: gender === 'male' && (ageGroup === 'child' ? seedIndex % 2 === 0 : seedIndex % 5 === 0)
  };
}

/**
 * Builds an articulated, realistic human-proportioned modular NPC rig with
 * high-detail lofted geometry for close inspection and a lightweight LOD proxy
 * silhouette for distant optimization.
 */
export function buildNPCCharacter(appearance) {
  const textures = getSharedNPCTextures();
  const root = new THREE.Group();
  const visualPivot = new THREE.Group();
  root.add(visualPivot);

  const isFemale = appearance.gender === 'female';
  const widthFactor =
    appearance.bodyShape === 'slim'
      ? 0.9
      : appearance.bodyShape === 'broad'
        ? 1.13
        : appearance.bodyShape === 'athletic'
          ? 1.05
          : 1.0;

  const skinMat = new THREE.MeshStandardMaterial({
    color: appearance.skinColor,
    roughness: 0.64,
    metalness: 0.02
  });
  const headMat = new THREE.MeshStandardMaterial({
    color: appearance.skinColor,
    map: textures.faceOverlayTex,
    roughness: 0.64,
    metalness: 0.02
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: appearance.hairColor,
    roughness: 0.82
  });
  const topMat = new THREE.MeshStandardMaterial({
    color: appearance.shirtColor,
    map: textures.weaveTex,
    bumpMap: textures.weaveTex,
    bumpScale: 0.008,
    roughness: 0.84
  });
  const bottomMat = new THREE.MeshStandardMaterial({
    color: appearance.pantsColor,
    map: textures.weaveTex,
    bumpMap: textures.weaveTex,
    bumpScale: 0.01,
    roughness: 0.86
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: appearance.shoeColor,
    roughness: 0.56,
    metalness: 0.08
  });

  const detailGroup = new THREE.Group();
  visualPivot.add(detailGroup);

  const torsoBaseY = 0.89;
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, torsoBaseY, 0);
  detailGroup.add(torsoGroup);

  const shoulderHalf = (isFemale ? 0.165 : 0.19) * widthFactor;
  const waistRx = (isFemale ? 0.125 : 0.146) * widthFactor;
  const chestRx = (isFemale ? 0.158 : 0.175) * widthFactor;
  const hipRx = (isFemale ? 0.166 : 0.156) * widthFactor;
  const isLongSleeve =
    appearance.outfitStyle === 'jacket-chinos' ||
    appearance.outfitStyle === 'hoodie-joggers' ||
    appearance.outfitStyle === 'cardigan-skirt';
  const isSkirt = appearance.outfitStyle === 'cardigan-skirt';

  // 1. Pelvis / Skirt
  const pelvisGeo = createLoftedMesh(
    isSkirt
      ? [
          { y: -0.22, rx: hipRx * 1.18, rz: 0.128 },
          { y: -0.06, rx: hipRx * 1.08, rz: 0.114 },
          { y: 0.04, rx: hipRx * 0.96, rz: 0.102 },
          { y: 0.09, rx: waistRx * 1.02, rz: 0.096 }
        ]
      : [
          { y: -0.05, rx: hipRx * 0.98, rz: 0.102, oz: -0.004 },
          { y: 0.01, rx: hipRx * 1.02, rz: 0.106, oz: 0 },
          { y: 0.08, rx: waistRx * 1.02, rz: 0.098, oz: 0.002 }
        ],
    14
  );
  const pelvisMesh = new THREE.Mesh(pelvisGeo, bottomMat);
  pelvisMesh.castShadow = true;
  pelvisMesh.receiveShadow = true;
  torsoGroup.add(pelvisMesh);

  // 2. Torso Top
  const shirtGeo = createLoftedMesh(
    [
      { y: 0.065, rx: waistRx * 1.04, rz: 0.1, oz: 0.002 },
      { y: 0.18, rx: waistRx * 1.01, rz: 0.098, oz: 0.004 },
      { y: 0.31, rx: chestRx, rz: 0.112, oz: 0.007 },
      { y: 0.43, rx: shoulderHalf, rz: 0.11, oz: 0.003 },
      { y: 0.51, rx: shoulderHalf * 0.9, rz: 0.096, oz: -0.002 },
      { y: 0.555, rx: 0.068, rz: 0.064, oz: -0.004 }
    ],
    14
  );
  const shirtMesh = new THREE.Mesh(shirtGeo, topMat);
  shirtMesh.castShadow = true;
  shirtMesh.receiveShadow = true;
  torsoGroup.add(shirtMesh);

  if (appearance.outfitStyle === 'hoodie-joggers') {
    const hoodCollar = new THREE.Mesh(
      new THREE.TorusGeometry(0.082, 0.024, 6, 12),
      topMat
    );
    hoodCollar.rotation.x = Math.PI / 2 - 0.25;
    hoodCollar.position.set(0, 0.555, -0.025);
    torsoGroup.add(hoodCollar);
  }

  // Optional casual shoulder strap bag
  if (appearance.hasBag) {
    const strap = new THREE.Mesh(
      new THREE.TorusGeometry(0.18, 0.012, 5, 14),
      shoeMat
    );
    strap.rotation.y = Math.PI / 2;
    strap.rotation.z = 0.52;
    strap.scale.set(0.65, 1.35, 1);
    strap.position.set(0.01, 0.32, 0);
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.2, 0.19), shoeMat);
    bag.position.set(hipRx + 0.04, 0.04, -0.03);
    torsoGroup.add(strap, bag);
  }

  // Neck
  const neckGeo = createLoftedMesh(
    [
      { y: 0.54, rx: 0.052, rz: 0.052 },
      { y: 0.65, rx: 0.046, rz: 0.048 }
    ],
    10
  );
  torsoGroup.add(new THREE.Mesh(neckGeo, skinMat));

  // 3. Head & Varied Hairstyles
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.64, 0.005);

  const headScale = isFemale ? 0.94 : 1.0;
  const headGeo = createLoftedMesh(
    [
      { y: -0.012, rx: 0.038 * headScale, rz: 0.054 * headScale, oz: 0.016 },
      { y: 0.028, rx: 0.06 * headScale, rz: 0.074 * headScale, oz: 0.012 },
      { y: 0.08, rx: 0.071 * headScale, rz: 0.086 * headScale, oz: 0.005 },
      { y: 0.135, rx: 0.074 * headScale, rz: 0.09 * headScale, oz: 0 },
      { y: 0.185, rx: 0.06 * headScale, rz: 0.076 * headScale, oz: -0.005 },
      { y: 0.208, rx: 0.034 * headScale, rz: 0.044 * headScale, oz: -0.008 }
    ],
    14
  );
  const headMesh = new THREE.Mesh(headGeo, headMat);
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.013, 0.034, 6), skinMat);
  nose.rotation.x = Math.PI / 2 + 0.15;
  nose.position.set(0, 0.082, 0.09 * headScale);
  headGroup.add(nose);

  this_addHair(headGroup, appearance, hairMat, topMat, headScale);
  torsoGroup.add(headGroup);

  // 4. Articulated Arms
  const armOffset = shoulderHalf + 0.022;
  const armRadius = (isFemale ? 0.88 : 1.0) * (0.9 + widthFactor * 0.1);
  const buildArm = (sideX) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(sideX, 0.485, 0);

    const sleeveGeo = createLoftedMesh(
      isLongSleeve
        ? [
            { y: -0.26, rx: 0.045 * armRadius, rz: 0.045 * armRadius },
            { y: -0.1, rx: 0.053 * armRadius, rz: 0.054 * armRadius },
            { y: 0.035, rx: 0.052 * armRadius, rz: 0.054 * armRadius }
          ]
        : [
            { y: -0.13, rx: 0.052 * armRadius, rz: 0.054 * armRadius },
            { y: -0.04, rx: 0.056 * armRadius, rz: 0.058 * armRadius },
            { y: 0.04, rx: 0.046 * armRadius, rz: 0.048 * armRadius }
          ],
      10
    );
    const sleeve = new THREE.Mesh(sleeveGeo, topMat);
    sleeve.castShadow = true;
    shoulder.add(sleeve);

    if (!isLongSleeve) {
      const bicepGeo = createLoftedMesh(
        [
          { y: -0.265, rx: 0.04 * armRadius, rz: 0.04 * armRadius },
          { y: -0.12, rx: 0.046 * armRadius, rz: 0.047 * armRadius }
        ],
        10
      );
      const bicep = new THREE.Mesh(bicepGeo, skinMat);
      bicep.castShadow = true;
      shoulder.add(bicep);
    }

    const elbow = new THREE.Group();
    elbow.position.y = -0.26;
    const forearmGeo = createLoftedMesh(
      [
        { y: -0.24, rx: 0.029 * armRadius, rz: 0.028 * armRadius },
        { y: -0.08, rx: 0.039 * armRadius, rz: 0.038 * armRadius },
        { y: 0.015, rx: 0.041 * armRadius, rz: 0.04 * armRadius }
      ],
      10
    );
    const forearm = new THREE.Mesh(forearmGeo, isLongSleeve ? topMat : skinMat);
    forearm.castShadow = true;

    const hand = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.021 * armRadius, 0.044, 4, 8),
      skinMat
    );
    hand.scale.set(0.68, 1, 1.1);
    hand.position.set(0, -0.275, 0.005);
    hand.castShadow = true;

    elbow.add(forearm, hand);
    shoulder.add(elbow);
    torsoGroup.add(shoulder);
    return { shoulder, elbow };
  };

  const rightArm = buildArm(-armOffset);
  const leftArm = buildArm(armOffset);

  // 5. Articulated Legs
  const legSpread = isFemale ? 0.082 : 0.094;
  const legThickness = (isFemale ? 0.92 : 1.0) * (0.88 + widthFactor * 0.12);
  const buildLeg = (sideX) => {
    const hip = new THREE.Group();
    hip.position.set(sideX, torsoBaseY, 0);

    const legMat = isSkirt ? skinMat : bottomMat;
    const thighGeo = createLoftedMesh(
      [
        { y: -0.425, rx: 0.056 * legThickness, rz: 0.058 * legThickness },
        { y: -0.22, rx: 0.072 * legThickness, rz: 0.074 * legThickness },
        { y: 0.01, rx: 0.082 * legThickness, rz: 0.084 * legThickness }
      ],
      12
    );
    const thigh = new THREE.Mesh(thighGeo, isSkirt ? bottomMat : legMat);
    thigh.castShadow = true;

    const knee = new THREE.Group();
    knee.position.y = -0.415;

    const shinGeo = createLoftedMesh(
      [
        { y: -0.415, rx: 0.044 * legThickness, rz: 0.048 * legThickness },
        { y: -0.18, rx: 0.055 * legThickness, rz: 0.06 * legThickness },
        { y: 0.015, rx: 0.056 * legThickness, rz: 0.058 * legThickness }
      ],
      10
    );
    const shin = new THREE.Mesh(shinGeo, legMat);
    shin.castShadow = true;

    const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.125, 4, 8), shoeMat);
    shoe.rotation.x = Math.PI / 2;
    shoe.scale.set(1.06, 1, 0.72);
    shoe.position.set(0, -0.44, 0.032);
    shoe.castShadow = true;

    knee.add(shin, shoe);
    hip.add(thigh, knee);
    detailGroup.add(hip);
    return { hip, knee };
  };

  const leftLeg = buildLeg(-legSpread);
  const rightLeg = buildLeg(legSpread);

  // 6. Lightweight Distant LOD Proxy Silhouette (toggled automatically at >38m or LOW preset)
  const proxyGroup = new THREE.Group();
  proxyGroup.visible = false;
  const pLegs = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.88, 7), bottomMat);
  pLegs.position.y = 0.44;
  const pTorso = new THREE.Mesh(
    new THREE.CylinderGeometry(shoulderHalf * 0.95, waistRx * 0.95, 0.58, 7),
    topMat
  );
  pTorso.position.y = 1.15;
  const pHead = new THREE.Mesh(new THREE.SphereGeometry(0.095, 7, 6), hairMat);
  pHead.position.y = 1.56;
  proxyGroup.add(pLegs, pTorso, pHead);
  visualPivot.add(proxyGroup);

  visualPivot.scale.setScalar(appearance.heightScale);

  return {
    root,
    visualPivot,
    detailGroup,
    proxyGroup,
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
    rightKneePivot: rightLeg.knee,
    materials: {
      skinMat,
      headMat,
      hairMat,
      topMat,
      bottomMat,
      shoeMat
    },
    disposables: [
      skinMat,
      headMat,
      hairMat,
      topMat,
      bottomMat,
      shoeMat,
      pelvisGeo,
      shirtGeo,
      neckGeo,
      headGeo
    ]
  };
}

function this_addHair(headGroup, appearance, hairMat, topMat, headScale) {
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.085 * headScale, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.64),
    hairMat
  );
  cap.scale.set(0.92, 1.04, 1.06);
  cap.rotation.x = -0.3;
  cap.position.set(0, 0.124, -0.01);
  cap.castShadow = true;
  headGroup.add(cap);

  if (appearance.hairStyle === 'side-part' || appearance.hairStyle === 'short-crop') {
    const top = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.052 * headScale, 0.062, 4, 8),
      hairMat
    );
    top.rotation.x = Math.PI / 2 - 0.14;
    top.scale.set(1.12, 1, 0.62);
    top.position.set(0, 0.178, 0.008);
    headGroup.add(top);
  } else if (appearance.hairStyle === 'ponytail') {
    const tail = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.032, 0.14, 4, 8),
      hairMat
    );
    tail.rotation.x = 0.45;
    tail.position.set(0, 0.08, -0.105);
    tail.castShadow = true;
    headGroup.add(tail);
  } else if (appearance.hairStyle === 'bob') {
    const sides = new THREE.Mesh(
      new THREE.CylinderGeometry(0.084 * headScale, 0.094 * headScale, 0.14, 10, 1, false, Math.PI * 0.45, Math.PI * 1.1),
      hairMat
    );
    sides.position.set(0, 0.08, -0.015);
    sides.castShadow = true;
    headGroup.add(sides);
  } else if (appearance.hairStyle === 'long-waves') {
    const drape = new THREE.Mesh(
      new THREE.CylinderGeometry(0.082 * headScale, 0.102 * headScale, 0.25, 10, 1, false, Math.PI * 0.55, Math.PI * 0.9),
      hairMat
    );
    drape.position.set(0, 0.03, -0.022);
    drape.castShadow = true;
    headGroup.add(drape);
  }

  if (appearance.hasCap) {
    const capDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.089 * headScale, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
      topMat
    );
    capDome.position.set(0, 0.128, 0);
    const brim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.088 * headScale, 0.09 * headScale, 0.014, 10, 1, false, -0.8, 1.6),
      topMat
    );
    brim.position.set(0, 0.132, 0.042);
    headGroup.add(capDome, brim);
  }
}
