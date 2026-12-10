import * as THREE from 'three';

/**
 * Builds detailed multi-part fictional 3D action-game weapon models & world pickups.
 * Uses contoured barrels, grips, optic rails, cooling vents, and emissive energy coils.
 */
export function buildWeaponMesh(weaponId) {
  const root = new THREE.Group();
  root.name = `weapon_${weaponId}`;

  const darkAlloyMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.35,
    metalness: 0.72
  });
  const brushedSteelMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.28,
    metalness: 0.85
  });
  const gripRubberMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.82,
    metalness: 0.1
  });
  const cyanCoreMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.4,
    roughness: 0.2,
    metalness: 0.2
  });
  const violetCoreMat = new THREE.MeshStandardMaterial({
    color: 0xc084fc,
    emissive: 0x9333ea,
    emissiveIntensity: 1.5,
    roughness: 0.2,
    metalness: 0.2
  });

  const muzzleAnchor = new THREE.Object3D();

  if (weaponId === 'shock_baton') {
    // Ergonomic handle + pommel + guard ring + tapered shaft + glowing twin arc prongs
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.023, 0.2, 12), gripRubberMat);
    handle.position.y = 0.04;
    const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), brushedSteelMat);
    pommel.position.y = -0.06;
    const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.03, 0.022, 14), brushedSteelMat);
    guard.position.y = 0.145;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.021, 0.36, 12), darkAlloyMat);
    shaft.position.y = 0.33;
    const coilBand = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.09, 12), cyanCoreMat);
    coilBand.position.y = 0.47;

    for (const px of [-0.013, 0.013]) {
      const prong = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.006, 0.075, 8), brushedSteelMat);
      prong.position.set(px, 0.545, 0);
      root.add(prong);
    }
    const arcTip = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), cyanCoreMat);
    arcTip.position.y = 0.56;
    root.add(handle, pommel, guard, shaft, coilBand, arcTip);
    muzzleAnchor.position.set(0, 0.56, 0);
    root.add(muzzleAnchor);
  } else if (weaponId === 'pulse_pistol') {
    // Angled grip + contoured lower frame + vented upper shroud + side energy cell + sight + emitter
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.022, 0.13, 10), gripRubberMat);
    grip.position.set(0, -0.045, -0.035);
    grip.rotation.x = -0.24;

    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.046, 0.21), darkAlloyMat);
    frame.position.set(0, 0.025, 0.04);

    const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.024, 0.23, 10), brushedSteelMat);
    shroud.rotation.x = Math.PI / 2;
    shroud.scale.set(0.88, 1, 1.08);
    shroud.position.set(0, 0.055, 0.06);

    const energyCore = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.016, 0.095), cyanCoreMat);
    energyCore.position.set(0, 0.052, 0.075);

    const rearSight = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.016, 0.022), brushedSteelMat);
    rearSight.position.set(0, 0.08, -0.03);
    const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.014, 0.016), cyanCoreMat);
    frontSight.position.set(0, 0.08, 0.155);

    const muzzleRing = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.019, 0.03, 12), cyanCoreMat);
    muzzleRing.rotation.x = Math.PI / 2;
    muzzleRing.position.set(0, 0.055, 0.185);

    muzzleAnchor.position.set(0, 0.055, 0.21);
    root.add(grip, frame, shroud, energyCore, rearSight, frontSight, muzzleRing, muzzleAnchor);
  } else if (weaponId === 'stun_carbine') {
    // Stock + receiver + ribbed handguard + optic rail + holographic sight + dual barrel + side cell
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.095, 0.18), gripRubberMat);
    stock.position.set(0, 0.01, -0.15);

    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.021, 0.125, 10), gripRubberMat);
    grip.position.set(0, -0.05, -0.035);
    grip.rotation.x = -0.28;

    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.072, 0.26), darkAlloyMat);
    receiver.position.set(0, 0.038, 0.05);

    const handguard = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.24, 12), brushedSteelMat);
    handguard.rotation.x = Math.PI / 2;
    handguard.position.set(0, 0.048, 0.25);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.22, 10), darkAlloyMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.05, 0.34);

    const sideCell = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.12, 10), cyanCoreMat);
    sideCell.rotation.x = Math.PI / 2;
    sideCell.position.set(0.032, 0.036, 0.12);

    const opticBase = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.026, 0.07), darkAlloyMat);
    opticBase.position.set(0, 0.088, 0.05);
    const opticGlass = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.012), cyanCoreMat);
    opticGlass.position.set(0, 0.095, 0.05);

    const muzzleEmitter = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.016, 0.045, 12), cyanCoreMat);
    muzzleEmitter.rotation.x = Math.PI / 2;
    muzzleEmitter.position.set(0, 0.05, 0.46);

    muzzleAnchor.position.set(0, 0.05, 0.49);
    root.add(
      stock,
      grip,
      receiver,
      handguard,
      barrel,
      sideCell,
      opticBase,
      opticGlass,
      muzzleEmitter,
      muzzleAnchor
    );
  } else {
    // Arc Pulse Emitter (compact futuristic non-lethal kinetic gadget)
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.023, 0.12, 10), gripRubberMat);
    grip.position.set(0, -0.045, -0.02);
    grip.rotation.x = -0.22;

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.038, 0.18, 12), darkAlloyMat);
    body.rotation.x = Math.PI / 2;
    body.position.set(0, 0.04, 0.07);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.008, 8, 20), violetCoreMat);
    ring.position.set(0, 0.04, 0.155);

    const dish = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.05, 12), brushedSteelMat);
    dish.rotation.x = -Math.PI / 2;
    dish.position.set(0, 0.04, 0.175);

    const core = new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 10), violetCoreMat);
    core.position.set(0, 0.04, 0.18);

    muzzleAnchor.position.set(0, 0.04, 0.22);
    root.add(grip, body, ring, dish, core, muzzleAnchor);
  }

  root.traverse((obj) => {
    if (obj.isMesh) obj.castShadow = true;
  });

  return { root, muzzleAnchor };
}
