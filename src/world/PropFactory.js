import * as THREE from 'three';

/**
 * Generates suburban street and yard infrastructure:
 * wooden utility poles, catenary overhead electrical wires, residential streetlights,
 * street & traffic signs, mailboxes, wheeled garbage/recycling bins, and wooden/metal fences.
 */
export class PropFactory {
  constructor(scene, collisionSystem) {
    this.scene = scene;
    this.collisionSystem = collisionSystem;
    this._disposables = [];

    this.materials = {
      woodPole: new THREE.MeshStandardMaterial({ color: 0x6b5340, roughness: 0.92 }),
      darkMetal: new THREE.MeshStandardMaterial({ color: 0x1f2733, roughness: 0.42, metalness: 0.72 }),
      silverPole: new THREE.MeshStandardMaterial({ color: 0xbac1ca, roughness: 0.36, metalness: 0.72 }),
      whiteWood: new THREE.MeshStandardMaterial({ color: 0xf1efe9, roughness: 0.78 }),
      vinylFence: new THREE.MeshStandardMaterial({ color: 0xd9d7d0, roughness: 0.72 }),
      cedarWood: new THREE.MeshStandardMaterial({ color: 0x9b6b43, roughness: 0.85 }),
      insulator: new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.15 }),
      lampGlow: new THREE.MeshStandardMaterial({
        color: 0xfff8e1,
        emissive: 0xfde68a,
        emissiveIntensity: 0.75,
        roughness: 0.2
      }),
      binGreen: new THREE.MeshStandardMaterial({ color: 0x2f5e3e, roughness: 0.65 }),
      binDark: new THREE.MeshStandardMaterial({ color: 0x2a3038, roughness: 0.65 }),
      wire: new THREE.LineBasicMaterial({ color: 0x1e242c })
    };

    this._disposables.push(...Object.values(this.materials));
    this.poleNodes = [];
    this.benches = [];
    this.group = new THREE.Group();
    this.scene.add(this.group);
  }

  createUtilityPole(x, z, rotY = 0, hasTransformer = false) {
    const baseY = 0.12;
    const poleH = 8.4;
    const group = new THREE.Group();
    group.position.set(x, baseY, z);
    group.rotation.y = rotY;

    const poleGeo = new THREE.CylinderGeometry(0.14, 0.2, poleH, 8);
    const armGeo = new THREE.BoxGeometry(2.3, 0.14, 0.14);
    const insGeo = new THREE.CylinderGeometry(0.045, 0.055, 0.14, 8);
    this._disposables.push(poleGeo, armGeo, insGeo);

    const pole = new THREE.Mesh(poleGeo, this.materials.woodPole);
    pole.position.y = poleH * 0.5;
    pole.castShadow = true;
    pole.receiveShadow = true;
    group.add(pole);

    // Top crossarm + 3 ceramic insulators
    const arm = new THREE.Mesh(armGeo, this.materials.woodPole);
    arm.position.y = poleH - 0.55;
    arm.castShadow = true;
    group.add(arm);

    const wireAnchors = [];
    for (const ox of [-0.95, 0, 0.95]) {
      const ins = new THREE.Mesh(insGeo, this.materials.insulator);
      ins.position.set(ox, poleH - 0.42, 0);
      group.add(ins);

      const worldPt = new THREE.Vector3(ox, poleH - 0.35, 0);
      worldPt.applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
      worldPt.add(new THREE.Vector3(x, baseY, z));
      wireAnchors.push(worldPt);
    }

    if (hasTransformer) {
      const txGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.72, 10);
      this._disposables.push(txGeo);
      const tx = new THREE.Mesh(txGeo, this.materials.darkMetal);
      tx.position.set(0.32, poleH - 1.65, 0);
      tx.castShadow = true;
      group.add(tx);
    }

    this.group.add(group);
    this.collisionSystem.addBoxCollider(x - 0.22, baseY, z - 0.22, x + 0.22, baseY + poleH, z + 0.22, {
      tag: 'utility-pole',
      steppable: false
    });

    const node = { x, z, anchors: wireAnchors };
    this.poleNodes.push(node);
    return node;
  }

  /**
   * Connects pairs of utility poles with sagged catenary electrical wires in a single LineSegments draw call.
   */
  connectUtilitySpan(poleA, poleB) {
    if (!poleA || !poleB) return;
    if (!this._wireSegments) this._wireSegments = [];

    const steps = 8;
    for (let w = 0; w < 3; w++) {
      const p0 = poleA.anchors[w];
      const p1 = poleB.anchors[w];
      const dist = p0.distanceTo(p1);
      const sag = Math.min(1.1, dist * 0.028);

      for (let s = 0; s < steps; s++) {
        const t0 = s / steps;
        const t1 = (s + 1) / steps;
        const drop0 = Math.sin(t0 * Math.PI) * sag;
        const drop1 = Math.sin(t1 * Math.PI) * sag;

        this._wireSegments.push(
          THREE.MathUtils.lerp(p0.x, p1.x, t0),
          THREE.MathUtils.lerp(p0.y, p1.y, t0) - drop0,
          THREE.MathUtils.lerp(p0.z, p1.z, t0),
          THREE.MathUtils.lerp(p0.x, p1.x, t1),
          THREE.MathUtils.lerp(p0.y, p1.y, t1) - drop1,
          THREE.MathUtils.lerp(p0.z, p1.z, t1)
        );
      }
    }
  }

  finalizePowerLines() {
    if (!this._wireSegments || this._wireSegments.length === 0) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this._wireSegments, 3));
    const lines = new THREE.LineSegments(geo, this.materials.wire);
    this.group.add(lines);
    this._disposables.push(geo);
    this._wireSegments = [];
  }

  createStreetlight(x, z, rotY = 0) {
    const baseY = 0.12;
    const group = new THREE.Group();
    group.position.set(x, baseY, z);
    group.rotation.y = rotY;

    const baseGeo = new THREE.CylinderGeometry(0.14, 0.2, 0.65, 8);
    const poleGeo = new THREE.CylinderGeometry(0.065, 0.09, 4.9, 8);
    const armGeo = new THREE.BoxGeometry(0.07, 0.07, 1.05);
    const headGeo = new THREE.CylinderGeometry(0.18, 0.14, 0.28, 8);
    this._disposables.push(baseGeo, poleGeo, armGeo, headGeo);

    const base = new THREE.Mesh(baseGeo, this.materials.silverPole);
    base.position.y = 0.32;
    base.castShadow = true;

    const pole = new THREE.Mesh(poleGeo, this.materials.silverPole);
    pole.position.y = 2.7;
    pole.castShadow = true;

    const arm = new THREE.Mesh(armGeo, this.materials.silverPole);
    arm.position.set(0, 5.1, 0.45);

    const head = new THREE.Mesh(headGeo, this.materials.lampGlow);
    head.position.set(0, 4.96, 0.92);

    group.add(base, pole, arm, head);
    this.group.add(group);

    this.collisionSystem.addBoxCollider(x - 0.2, baseY, z - 0.2, x + 0.2, baseY + 5.2, z + 0.2, {
      tag: 'streetlight',
      steppable: false
    });
    return group;
  }

  createStreetSign(x, z, rotY = 0, streetA = 'MAPLE AVE', streetB = 'ELM ST') {
    const baseY = 0.12;
    const group = new THREE.Group();
    group.position.set(x, baseY, z);
    group.rotation.y = rotY;

    const postGeo = new THREE.CylinderGeometry(0.04, 0.045, 2.9, 8);
    this._disposables.push(postGeo);
    const post = new THREE.Mesh(postGeo, this.materials.darkMetal);
    post.position.y = 1.45;
    post.castShadow = true;
    group.add(post);

    const makeBlade = (label, yPos, rot) => {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 56;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#166534';
      ctx.fillRect(0, 0, 256, 56);
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 3;
      ctx.strokeRect(3, 3, 250, 50);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 26px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 128, 28);

      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 });
      const geo = new THREE.BoxGeometry(1.1, 0.22, 0.04);
      this._disposables.push(tex, mat, geo);

      const blade = new THREE.Mesh(geo, mat);
      blade.position.y = yPos;
      blade.rotation.y = rot;
      return blade;
    };

    group.add(makeBlade(streetA, 2.8, 0));
    group.add(makeBlade(streetB, 2.55, Math.PI / 2));

    this.group.add(group);
    this.collisionSystem.addBoxCollider(x - 0.12, baseY, z - 0.12, x + 0.12, baseY + 3.0, z + 0.12, {
      tag: 'sign',
      steppable: false
    });
  }

  createTrafficSign(x, z, rotY = 0, type = 'stop') {
    const baseY = 0.12;
    const group = new THREE.Group();
    group.position.set(x, baseY, z);
    group.rotation.y = rotY;

    const postGeo = new THREE.CylinderGeometry(0.038, 0.042, 2.6, 8);
    this._disposables.push(postGeo);
    const post = new THREE.Mesh(postGeo, this.materials.darkMetal);
    post.position.y = 1.3;
    post.castShadow = true;
    group.add(post);

    if (type === 'stop') {
      const geo = new THREE.CylinderGeometry(0.35, 0.35, 0.04, 8);
      const mat = new THREE.MeshStandardMaterial({ color: 0xc92a2a, roughness: 0.48 });
      this._disposables.push(geo, mat);
      const sign = new THREE.Mesh(geo, mat);
      sign.rotation.x = Math.PI / 2;
      sign.position.set(0, 2.38, 0.04);
      sign.castShadow = true;
      group.add(sign);
    } else if (type === 'warning') {
      const geo = new THREE.BoxGeometry(0.52, 0.52, 0.04);
      const mat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45 });
      this._disposables.push(geo, mat);
      const sign = new THREE.Mesh(geo, mat);
      sign.rotation.z = Math.PI / 4;
      sign.position.set(0, 2.38, 0.04);
      sign.castShadow = true;
      group.add(sign);
    } else {
      const geo = new THREE.BoxGeometry(0.46, 0.58, 0.04);
      const mat = new THREE.MeshStandardMaterial({ color: 0xf4f4f2, roughness: 0.5 });
      this._disposables.push(geo, mat);
      const plate = new THREE.Mesh(geo, mat);
      plate.position.set(0, 2.38, 0.04);
      plate.castShadow = true;
      group.add(plate);
    }

    this.group.add(group);
    this.collisionSystem.addBoxCollider(x - 0.12, baseY, z - 0.12, x + 0.12, baseY + 2.7, z + 0.12, {
      tag: 'sign',
      steppable: false
    });
  }

  createMailbox(x, z, rotY = 0, boxColor = 0x2a3441) {
    const baseY = 0.12;
    const group = new THREE.Group();
    group.position.set(x, baseY, z);
    group.rotation.y = rotY;

    const postGeo = new THREE.BoxGeometry(0.11, 1.05, 0.11);
    const boxGeo = new THREE.BoxGeometry(0.24, 0.24, 0.46);
    const flagGeo = new THREE.BoxGeometry(0.03, 0.16, 0.08);
    const boxMat = new THREE.MeshStandardMaterial({ color: boxColor, roughness: 0.45, metalness: 0.35 });
    const flagMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 });
    this._disposables.push(postGeo, boxGeo, flagGeo, boxMat, flagMat);

    const post = new THREE.Mesh(postGeo, this.materials.whiteWood);
    post.position.y = 0.525;
    post.castShadow = true;

    const box = new THREE.Mesh(boxGeo, boxMat);
    box.position.set(0, 1.12, 0.04);
    box.castShadow = true;

    const flag = new THREE.Mesh(flagGeo, flagMat);
    flag.position.set(0.135, 1.18, 0.06);

    group.add(post, box, flag);
    this.group.add(group);

    this.collisionSystem.addBoxCollider(x - 0.2, baseY, z - 0.2, x + 0.2, baseY + 1.25, z + 0.2, {
      tag: 'mailbox',
      steppable: true
    });
  }

  createGarbageBins(x, z, rotY = 0) {
    const baseY = 0.12;
    const group = new THREE.Group();
    group.position.set(x, baseY, z);
    group.rotation.y = rotY;

    const bodyGeo = new THREE.BoxGeometry(0.52, 0.88, 0.52);
    const lidGeo = new THREE.BoxGeometry(0.56, 0.08, 0.56);
    this._disposables.push(bodyGeo, lidGeo);

    for (const [ox, mat] of [
      [-0.34, this.materials.binDark],
      [0.34, this.materials.binGreen]
    ]) {
      const bin = new THREE.Mesh(bodyGeo, mat);
      bin.position.set(ox, 0.44, 0);
      bin.castShadow = true;
      bin.receiveShadow = true;

      const lid = new THREE.Mesh(lidGeo, mat);
      lid.position.set(ox, 0.9, 0);
      lid.castShadow = true;
      group.add(bin, lid);
    }

    this.group.add(group);
    this.collisionSystem.addBoxFromObject(group, { tag: 'bin', steppable: true });
  }

  addFenceSpan(x1, z1, x2, z2, style = 'wood-picket') {
    const baseY = 0.12;
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.5) return;

    const cx = (x1 + x2) * 0.5;
    const cz = (z1 + z2) * 0.5;
    const yaw = Math.atan2(dx, dz);

    const fenceGroup = new THREE.Group();
    fenceGroup.position.set(cx, baseY, cz);
    fenceGroup.rotation.y = yaw;

    const isPrivacy = style === 'wood-privacy' || style === 'vinyl-privacy';
    const isMetal = style === 'metal';
    const fenceH = isPrivacy ? 1.72 : isMetal ? 1.15 : 1.05;
    const mat =
      style === 'vinyl-privacy'
        ? this.materials.vinylFence
        : style === 'wood-privacy'
          ? this.materials.cedarWood
          : isMetal
            ? this.materials.darkMetal
            : this.materials.whiteWood;

    // Fence posts every ~2.2m
    const postCount = Math.max(2, Math.round(len / 2.2) + 1);
    const postGeo = new THREE.BoxGeometry(0.11, fenceH + 0.08, 0.11);
    this._disposables.push(postGeo);
    for (let i = 0; i < postCount; i++) {
      const tz = -len * 0.5 + (i / (postCount - 1)) * len;
      const post = new THREE.Mesh(postGeo, mat);
      post.position.set(0, (fenceH + 0.08) * 0.5, tz);
      post.castShadow = true;
      fenceGroup.add(post);
    }

    if (isPrivacy) {
      const panelGeo = new THREE.BoxGeometry(0.07, fenceH - 0.1, len);
      this._disposables.push(panelGeo);
      const panel = new THREE.Mesh(panelGeo, mat);
      panel.position.y = fenceH * 0.5;
      panel.castShadow = true;
      panel.receiveShadow = true;
      fenceGroup.add(panel);
    } else {
      // Horizontal rails
      const railGeo = new THREE.BoxGeometry(0.05, 0.07, len);
      this._disposables.push(railGeo);
      for (const ry of [0.28, fenceH - 0.2]) {
        const rail = new THREE.Mesh(railGeo, mat);
        rail.position.y = ry;
        fenceGroup.add(rail);
      }

      // Vertical pickets/bars
      const spacing = isMetal ? 0.24 : 0.28;
      const count = Math.floor(len / spacing);
      const picketGeo = new THREE.BoxGeometry(isMetal ? 0.03 : 0.035, fenceH - 0.06, isMetal ? 0.03 : 0.11);
      this._disposables.push(picketGeo);
      for (let i = 0; i <= count; i++) {
        const pz = -len * 0.5 + i * spacing;
        const p = new THREE.Mesh(picketGeo, mat);
        p.position.set(0, fenceH * 0.5, pz);
        p.castShadow = true;
        fenceGroup.add(p);
      }
    }

    this.group.add(fenceGroup);

    // Axis-aligned collider for the fence span
    const isAlongX = Math.abs(dx) > Math.abs(dz);
    const hx = isAlongX ? len * 0.5 : 0.16;
    const hz = isAlongX ? 0.16 : len * 0.5;
    this.collisionSystem.addBoxCollider(
      cx - hx,
      baseY,
      cz - hz,
      cx + hx,
      baseY + fenceH,
      cz + hz,
      { tag: 'fence', steppable: false }
    );
  }

  /**
   * Builds a suburban wood-slat & cast-iron bench facing +Z rotated by rotY,
   * registering both its solid obstacle collider and seating slot for NPCs.
   */
  createParkBench(x, z, rotY = 0) {
    const baseY = 0.12;
    const benchGroup = new THREE.Group();
    benchGroup.position.set(x, baseY, z);
    benchGroup.rotation.y = rotY;

    const legGeo = new THREE.BoxGeometry(0.08, 0.44, 0.52);
    const seatGeo = new THREE.BoxGeometry(1.62, 0.06, 0.46);
    const backGeo = new THREE.BoxGeometry(1.62, 0.42, 0.06);
    const armGeo = new THREE.BoxGeometry(0.07, 0.05, 0.48);
    this._disposables.push(legGeo, seatGeo, backGeo, armGeo);

    for (const sx of [-0.72, 0.72]) {
      const leg = new THREE.Mesh(legGeo, this.materials.darkMetal);
      leg.position.set(sx, 0.22, 0);
      leg.castShadow = true;
      const arm = new THREE.Mesh(armGeo, this.materials.darkMetal);
      arm.position.set(sx, 0.62, 0);
      benchGroup.add(leg, arm);
    }

    const seat = new THREE.Mesh(seatGeo, this.materials.cedarWood);
    seat.position.set(0, 0.45, 0.03);
    seat.castShadow = true;
    seat.receiveShadow = true;

    const back = new THREE.Mesh(backGeo, this.materials.cedarWood);
    back.position.set(0, 0.72, -0.2);
    back.rotation.x = -0.14;
    back.castShadow = true;

    benchGroup.add(seat, back);
    this.group.add(benchGroup);

    const isSideways = Math.abs(Math.sin(rotY)) > 0.7;
    const hx = isSideways ? 0.34 : 0.86;
    const hz = isSideways ? 0.86 : 0.34;
    this.collisionSystem.addBoxCollider(
      x - hx,
      baseY,
      z - hz,
      x + hx,
      baseY + 0.95,
      z + hz,
      { tag: 'bench', steppable: false }
    );

    const forward = new THREE.Vector3(Math.sin(rotY), 0, Math.cos(rotY));
    const seatPos = new THREE.Vector3(x, baseY, z).addScaledVector(forward, 0.06);
    const approachPos = new THREE.Vector3(x, baseY + 0.02, z).addScaledVector(forward, 0.9);
    this.benches.push({
      x: seatPos.x,
      z: seatPos.z,
      seatY: baseY + 0.48,
      facingYaw: rotY,
      approachX: approachPos.x,
      approachZ: approachPos.z,
      occupiedBy: null
    });
  }

  dispose() {
    for (const item of this._disposables) {
      item?.dispose?.();
    }
    this._disposables.length = 0;
  }
}
