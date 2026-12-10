import * as THREE from 'three';

/**
 * Renders non-obstructive 3D world mission markers (available gold diamonds,
 * active cyan objective beacons, and 3D pickup parcels/items).
 */
export class MissionWorldVisuals {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);
    this._disposables = [];

    // 1. Available Mission Giver Marker (Amber/Gold floating diamond + subtle ground ring)
    const diamondGeo = new THREE.OctahedronGeometry(0.26, 0);
    const ringGeo = new THREE.RingGeometry(0.65, 0.85, 24);
    const beamGeo = new THREE.CylinderGeometry(0.22, 0.45, 5.2, 12, 1, true);
    const boxGeo = new THREE.BoxGeometry(0.46, 0.34, 0.46);
    const tapeGeo = new THREE.BoxGeometry(0.48, 0.08, 0.14);

    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.5,
      roughness: 0.25
    });
    const cyanMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.7,
      roughness: 0.2
    });
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const ringGoldMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const ringCyanMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const parcelMat = new THREE.MeshStandardMaterial({ color: 0xb68652, roughness: 0.72 });
    const tapeMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 0.35 });

    this._disposables.push(
      diamondGeo,
      ringGeo,
      beamGeo,
      boxGeo,
      tapeGeo,
      goldMat,
      cyanMat,
      beamMat,
      ringGoldMat,
      ringCyanMat,
      parcelMat,
      tapeMat
    );

    // Available marker
    this.availableMarker = new THREE.Group();
    this.availDiamond = new THREE.Mesh(diamondGeo, goldMat);
    this.availDiamond.position.y = 2.45;
    const availRing = new THREE.Mesh(ringGeo, ringGoldMat);
    availRing.rotation.x = -Math.PI / 2;
    availRing.position.y = 0.04;
    this.availableMarker.add(this.availDiamond, availRing);
    this.availableMarker.visible = false;
    this.group.add(this.availableMarker);

    // Active objective marker
    this.activeMarker = new THREE.Group();
    this.activeDiamond = new THREE.Mesh(diamondGeo, cyanMat);
    this.activeDiamond.position.y = 2.55;
    this.activeRing = new THREE.Mesh(ringGeo, ringCyanMat);
    this.activeRing.rotation.x = -Math.PI / 2;
    this.activeRing.position.y = 0.04;
    this.activeBeam = new THREE.Mesh(beamGeo, beamMat);
    this.activeBeam.position.y = 2.6;
    this.activeMarker.add(this.activeDiamond, this.activeRing, this.activeBeam);
    this.activeMarker.visible = false;
    this.group.add(this.activeMarker);

    // Collectible 3D pickup object
    this.pickupMesh = new THREE.Group();
    const crate = new THREE.Mesh(boxGeo, parcelMat);
    crate.position.y = 0.24;
    crate.castShadow = true;
    const tape = new THREE.Mesh(tapeGeo, tapeMat);
    tape.position.y = 0.42;
    const glowHalo = new THREE.Mesh(ringGeo, ringGoldMat);
    glowHalo.rotation.x = -Math.PI / 2;
    glowHalo.scale.setScalar(0.65);
    glowHalo.position.y = 0.05;
    this.pickupMesh.add(crate, tape, glowHalo);
    this.pickupMesh.visible = false;
    this.group.add(this.pickupMesh);
  }

  update(elapsedSec, { availablePos = null, activePos = null, pickupPos = null, activeOverNpc = false }) {
    if (availablePos) {
      this.availableMarker.visible = true;
      this.availableMarker.position.copy(availablePos);
      this.availDiamond.position.y = 2.35 + Math.sin(elapsedSec * 3.2) * 0.14;
      this.availDiamond.rotation.y = elapsedSec * 1.8;
    } else {
      this.availableMarker.visible = false;
    }

    if (activePos) {
      this.activeMarker.visible = true;
      this.activeMarker.position.copy(activePos);
      this.activeDiamond.position.y = 2.5 + Math.sin(elapsedSec * 4.0) * 0.16;
      this.activeDiamond.rotation.y = elapsedSec * 2.4;
      this.activeBeam.visible = !activeOverNpc;
      const pulse = 0.92 + Math.sin(elapsedSec * 4.5) * 0.1;
      this.activeRing.scale.setScalar(pulse);
    } else {
      this.activeMarker.visible = false;
    }

    if (pickupPos) {
      this.pickupMesh.visible = true;
      this.pickupMesh.position.copy(pickupPos);
      this.pickupMesh.rotation.y = elapsedSec * 1.3;
    } else {
      this.pickupMesh.visible = false;
    }
  }

  dispose() {
    for (const d of this._disposables) {
      d?.dispose?.();
    }
    this._disposables.length = 0;
  }
}
