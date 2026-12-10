import * as THREE from 'three';

/**
 * Functional traffic light & pedestrian signal controller coordinating
 * signalized 4-way junctions and the Mid-Maple zebra crossing.
 * Ensures zero conflicting green phases and includes yellow + all-red clearance intervals.
 */
export class TrafficSignalController {
  constructor(scene, collisionSystem) {
    this.scene = scene;
    this.collisionSystem = collisionSystem;
    this.group = new THREE.Group();
    this.scene.add(this.group);
    this._disposables = [];

    this.cycleDuration = 25.0;
    this.timer = 1.5; // Start cleanly in EW_GREEN

    this.ewState = 'green'; // 'green' | 'yellow' | 'red'
    this.nsState = 'red';
    this.ewPedState = 'walk'; // 'walk' | 'wait' (walking across N/S streets when N/S traffic is red)
    this.nsPedState = 'wait'; // 'walk' | 'wait' (walking across E/W streets when E/W traffic is red)

    this.midVehicleState = 'green';
    this.midPedState = 'wait';

    // Shared emissive materials updated once per phase change (near-zero runtime cost)
    this.mats = {
      pole: new THREE.MeshStandardMaterial({ color: 0x262f3b, roughness: 0.45, metalness: 0.72 }),
      housing: new THREE.MeshStandardMaterial({ color: 0x161b22, roughness: 0.55, metalness: 0.35 }),
      ewRed: this._makeSignalMat(0xef4444),
      ewYellow: this._makeSignalMat(0xf59e0b),
      ewGreen: this._makeSignalMat(0x22c55e),
      nsRed: this._makeSignalMat(0xef4444),
      nsYellow: this._makeSignalMat(0xf59e0b),
      nsGreen: this._makeSignalMat(0x22c55e),
      pedEwWait: this._makeSignalMat(0xf97316),
      pedEwWalk: this._makeSignalMat(0xe0f2fe),
      pedNsWait: this._makeSignalMat(0xf97316),
      pedNsWalk: this._makeSignalMat(0xe0f2fe),
      midRed: this._makeSignalMat(0xef4444),
      midYellow: this._makeSignalMat(0xf59e0b),
      midGreen: this._makeSignalMat(0x22c55e),
      midPedWait: this._makeSignalMat(0xf97316),
      midPedWalk: this._makeSignalMat(0xe0f2fe)
    };
    this._disposables.push(...Object.values(this.mats));

    this.junctions = [
      { id: 'maple-elm', x: -38, z: 0 },
      { id: 'maple-birch', x: 38, z: 0 },
      { id: 'cedar-elm', x: -38, z: -52 },
      { id: 'cedar-birch', x: 38, z: -52 },
      { id: 'willow-elm', x: -38, z: 52 },
      { id: 'willow-birch', x: 38, z: 52 }
    ];

    this._buildAllJunctionAssemblies();
    this._buildMidMapleCrosswalkSignal();
    this._applyEmissiveStates();
  }

  _makeSignalMat(color) {
    return new THREE.MeshStandardMaterial({
      color: 0x111827,
      emissive: color,
      emissiveIntensity: 0.08,
      roughness: 0.25
    });
  }

  _buildAllJunctionAssemblies() {
    const postGeo = new THREE.CylinderGeometry(0.11, 0.14, 5.4, 8);
    const armGeo = new THREE.CylinderGeometry(0.06, 0.08, 4.4, 8);
    const boxGeo = new THREE.BoxGeometry(0.32, 0.92, 0.26);
    const pedBoxGeo = new THREE.BoxGeometry(0.24, 0.42, 0.18);
    const lensGeo = new THREE.SphereGeometry(0.095, 8, 8);
    const pedLensGeo = new THREE.BoxGeometry(0.14, 0.12, 0.04);
    this._disposables.push(postGeo, armGeo, boxGeo, pedBoxGeo, lensGeo, pedLensGeo);

    const buildHead = (redMat, yellowMat, greenMat, faceRotY) => {
      const head = new THREE.Group();
      head.rotation.y = faceRotY;
      const body = new THREE.Mesh(boxGeo, this.mats.housing);
      head.add(body);
      for (const zSide of [0.12, -0.12]) {
        const r = new THREE.Mesh(lensGeo, redMat);
        r.position.set(0, 0.27, zSide);
        const y = new THREE.Mesh(lensGeo, yellowMat);
        y.position.set(0, 0, zSide);
        const g = new THREE.Mesh(lensGeo, greenMat);
        g.position.set(0, -0.27, zSide);
        head.add(r, y, g);
      }
      return head;
    };

    const buildPedHead = (waitMat, walkMat, faceRotY) => {
      const p = new THREE.Group();
      p.rotation.y = faceRotY;
      const box = new THREE.Mesh(pedBoxGeo, this.mats.housing);
      p.add(box);
      for (const zSide of [0.09, -0.09]) {
        const wait = new THREE.Mesh(pedLensGeo, waitMat);
        wait.position.set(0, 0.09, zSide);
        const walk = new THREE.Mesh(pedLensGeo, walkMat);
        walk.position.set(0, -0.09, zSide);
        p.add(wait, walk);
      }
      return p;
    };

    for (const j of this.junctions) {
      // Diagonal cantilever signal poles at SW & NE corners (clear of sidewalks z=+-7.1 & signs)
      const poles = [
        {
          x: j.x - 5.75,
          z: j.z + 5.75,
          armRotY: Math.PI * 0.25,
          ewRotY: Math.PI, // Facing Westbound or Eastbound drivers
          nsRotY: Math.PI / 2,
          pedEwRot: Math.PI / 2,
          pedNsRot: Math.PI
        },
        {
          x: j.x + 5.75,
          z: j.z - 5.75,
          armRotY: -Math.PI * 0.75,
          ewRotY: 0,
          nsRotY: -Math.PI / 2,
          pedEwRot: -Math.PI / 2,
          pedNsRot: 0
        }
      ];

      for (const spec of poles) {
        const g = new THREE.Group();
        g.position.set(spec.x, 0.12, spec.z);

        const post = new THREE.Mesh(postGeo, this.mats.pole);
        post.position.y = 2.7;
        post.castShadow = true;
        g.add(post);

        // Cantilever mast arm reaching diagonally toward junction edge
        const armPivot = new THREE.Group();
        armPivot.position.y = 5.15;
        armPivot.rotation.y = spec.armRotY;
        const arm = new THREE.Mesh(armGeo, this.mats.pole);
        arm.rotation.z = -Math.PI / 2;
        arm.position.x = 2.1;
        armPivot.add(arm);

        const ewHead = buildHead(
          this.mats.ewRed,
          this.mats.ewYellow,
          this.mats.ewGreen,
          spec.ewRotY - spec.armRotY
        );
        ewHead.position.set(3.8, -0.5, 0);
        const nsHead = buildHead(
          this.mats.nsRed,
          this.mats.nsYellow,
          this.mats.nsGreen,
          spec.nsRotY - spec.armRotY
        );
        nsHead.position.set(2.3, -0.5, 0);
        armPivot.add(ewHead, nsHead);
        g.add(armPivot);

        // Pedestrian crossing signals mounted at eye level (2.4m)
        const pedEw = buildPedHead(this.mats.pedEwWait, this.mats.pedEwWalk, spec.pedEwRot);
        pedEw.position.set(0, 2.35, spec.z > j.z ? -0.22 : 0.22);
        const pedNs = buildPedHead(this.mats.pedNsWait, this.mats.pedNsWalk, spec.pedNsRot);
        pedNs.position.set(spec.x < j.x ? 0.22 : -0.22, 2.35, 0);
        g.add(pedEw, pedNs);

        this.group.add(g);
        this.collisionSystem.addBoxCollider(
          spec.x - 0.18,
          0.12,
          spec.z - 0.18,
          spec.x + 0.18,
          5.6,
          spec.z + 0.18,
          { tag: 'traffic-light', steppable: false }
        );
      }
    }
  }

  _buildMidMapleCrosswalkSignal() {
    const postGeo = new THREE.CylinderGeometry(0.08, 0.1, 3.6, 8);
    const boxGeo = new THREE.BoxGeometry(0.28, 0.78, 0.22);
    const pedBoxGeo = new THREE.BoxGeometry(0.24, 0.42, 0.18);
    const lensGeo = new THREE.SphereGeometry(0.082, 8, 8);
    const pedLensGeo = new THREE.BoxGeometry(0.14, 0.12, 0.04);
    this._disposables.push(postGeo, boxGeo, pedBoxGeo, lensGeo, pedLensGeo);

    const sides = [
      { x: 14.4, z: 5.5, vRot: -Math.PI / 2, pRot: Math.PI },
      { x: 18.6, z: -5.5, vRot: Math.PI / 2, pRot: 0 }
    ];
    for (const s of sides) {
      const g = new THREE.Group();
      g.position.set(s.x, 0.12, s.z);

      const post = new THREE.Mesh(postGeo, this.mats.pole);
      post.position.y = 1.8;
      post.castShadow = true;
      g.add(post);

      const head = new THREE.Group();
      head.position.set(0, 3.25, 0);
      head.rotation.y = s.vRot;
      const box = new THREE.Mesh(boxGeo, this.mats.housing);
      head.add(box);
      for (const zSide of [0.11, -0.11]) {
        const r = new THREE.Mesh(lensGeo, this.mats.midRed);
        r.position.set(0, 0.22, zSide);
        const y = new THREE.Mesh(lensGeo, this.mats.midYellow);
        y.position.set(0, 0, zSide);
        const gr = new THREE.Mesh(lensGeo, this.mats.midGreen);
        gr.position.set(0, -0.22, zSide);
        head.add(r, y, gr);
      }

      const ped = new THREE.Group();
      ped.position.set(0, 2.25, 0);
      ped.rotation.y = s.pRot;
      const pBox = new THREE.Mesh(pedBoxGeo, this.mats.housing);
      ped.add(pBox);
      for (const zSide of [0.09, -0.09]) {
        const pw = new THREE.Mesh(pedLensGeo, this.mats.midPedWait);
        pw.position.set(0, 0.09, zSide);
        const pk = new THREE.Mesh(pedLensGeo, this.mats.midPedWalk);
        pk.position.set(0, -0.09, zSide);
        ped.add(pw, pk);
      }

      g.add(head, ped);
      this.group.add(g);
      this.collisionSystem.addBoxCollider(s.x - 0.14, 0.12, s.z - 0.14, s.x + 0.14, 3.8, s.z + 0.14, {
        tag: 'traffic-light',
        steppable: false
      });
    }
  }

  update(dt) {
    this.timer = (this.timer + dt) % this.cycleDuration;
    const t = this.timer;

    let newEw = 'red';
    let newNs = 'red';
    let newPedEw = 'wait';
    let newPedNs = 'wait';

    if (t < 9.0) {
      newEw = 'green';
      newNs = 'red';
      newPedEw = 'walk';
      newPedNs = 'wait';
    } else if (t < 11.5) {
      newEw = 'yellow';
      newNs = 'red';
    } else if (t < 12.5) {
      newEw = 'red';
      newNs = 'red';
    } else if (t < 21.5) {
      newEw = 'red';
      newNs = 'green';
      newPedEw = 'wait';
      newPedNs = 'walk';
    } else if (t < 24.0) {
      newEw = 'red';
      newNs = 'yellow';
    }

    let newMidVeh = 'green';
    let newMidPed = 'wait';
    if (t < 13.0) {
      newMidVeh = 'green';
      newMidPed = 'wait';
    } else if (t < 15.5) {
      newMidVeh = 'yellow';
      newMidPed = 'wait';
    } else if (t < 23.0) {
      newMidVeh = 'red';
      newMidPed = 'walk';
    } else {
      newMidVeh = 'red';
      newMidPed = 'wait';
    }

    if (
      newEw !== this.ewState ||
      newNs !== this.nsState ||
      newPedEw !== this.ewPedState ||
      newPedNs !== this.nsPedState ||
      newMidVeh !== this.midVehicleState ||
      newMidPed !== this.midPedState
    ) {
      this.ewState = newEw;
      this.nsState = newNs;
      this.ewPedState = newPedEw;
      this.nsPedState = newPedNs;
      this.midVehicleState = newMidVeh;
      this.midPedState = newMidPed;
      this._applyEmissiveStates();
    }
  }

  _applyEmissiveStates() {
    const on = 2.6;
    const off = 0.06;

    this.mats.ewRed.emissiveIntensity = this.ewState === 'red' ? on : off;
    this.mats.ewYellow.emissiveIntensity = this.ewState === 'yellow' ? on : off;
    this.mats.ewGreen.emissiveIntensity = this.ewState === 'green' ? on : off;

    this.mats.nsRed.emissiveIntensity = this.nsState === 'red' ? on : off;
    this.mats.nsYellow.emissiveIntensity = this.nsState === 'yellow' ? on : off;
    this.mats.nsGreen.emissiveIntensity = this.nsState === 'green' ? on : off;

    this.mats.pedEwWalk.emissiveIntensity = this.ewPedState === 'walk' ? on : off;
    this.mats.pedEwWait.emissiveIntensity = this.ewPedState === 'wait' ? on : off;

    this.mats.pedNsWalk.emissiveIntensity = this.nsPedState === 'walk' ? on : off;
    this.mats.pedNsWait.emissiveIntensity = this.nsPedState === 'wait' ? on : off;

    this.mats.midRed.emissiveIntensity = this.midVehicleState === 'red' ? on : off;
    this.mats.midYellow.emissiveIntensity = this.midVehicleState === 'yellow' ? on : off;
    this.mats.midGreen.emissiveIntensity = this.midVehicleState === 'green' ? on : off;
    this.mats.midPedWalk.emissiveIntensity = this.midPedState === 'walk' ? on : off;
    this.mats.midPedWait.emissiveIntensity = this.midPedState === 'wait' ? on : off;
  }

  /**
   * Returns current signal state ('green' | 'yellow' | 'red') for vehicles on given axis.
   */
  getVehicleSignal(axis = 'ew', junctionType = 'junction') {
    if (junctionType === 'mid-maple') {
      return this.midVehicleState;
    }
    return axis === 'ew' ? this.ewState : this.nsState;
  }

  /**
   * Returns current pedestrian crossing permission ('walk' | 'wait') for a zebra crossing ID.
   */
  getPedestrianSignal(crossingType = 'ns-cross') {
    if (crossingType === 'mid-maple') return this.midPedState;
    if (crossingType === 'ew-cross') return this.ewPedState;
    return this.nsPedState;
  }

  dispose() {
    for (const d of this._disposables) {
      d?.dispose?.();
    }
    this._disposables.length = 0;
  }
}
