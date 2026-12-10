import * as THREE from 'three';

/**
 * Pooled particle puff system for vehicle exhaust, diesel funnel smoke,
 * turbine vapor trails, and swimming water splashes.
 */
export class ExhaustEffectSystem {
  constructor(scene, poolSize = 64) {
    this.scene = scene;
    this.poolSize = poolSize;
    this.group = new THREE.Group();
    this.scene?.add(this.group);

    this._geometry = new THREE.SphereGeometry(1, 8, 6);
    this._slots = [];
    this._cursor = 0;

    for (let i = 0; i < this.poolSize; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xcbd5e1,
        transparent: true,
        opacity: 0.55,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(this._geometry, mat);
      mesh.visible = false;
      this.group.add(mesh);

      this._slots.push({
        mesh,
        mat,
        active: false,
        vel: new THREE.Vector3(),
        age: 0,
        life: 0.9,
        baseSize: 0.28,
        grow: 1.4,
        startOpacity: 0.55
      });
    }
  }

  emit(
    pos,
    {
      vel = new THREE.Vector3(0, 0.8, 0),
      color = 0xcbd5e1,
      size = 0.28,
      grow = 1.4,
      life = 0.9,
      opacity = 0.55
    } = {}
  ) {
    if (!pos || this._slots.length === 0) return null;

    let slot = null;
    for (let i = 0; i < this._slots.length; i++) {
      const idx = (this._cursor + i) % this._slots.length;
      if (!this._slots[idx].active) {
        slot = this._slots[idx];
        this._cursor = (idx + 1) % this._slots.length;
        break;
      }
    }

    if (!slot) {
      slot = this._slots[this._cursor];
      this._cursor = (this._cursor + 1) % this._slots.length;
    }

    slot.active = true;
    slot.age = 0;
    slot.life = Math.max(0.05, life);
    slot.baseSize = Math.max(0.02, size);
    slot.grow = grow;
    slot.startOpacity = Math.max(0, Math.min(1, opacity));

    slot.vel.set(vel.x ?? 0, vel.y ?? 0.8, vel.z ?? 0);
    slot.mesh.position.set(pos.x ?? 0, pos.y ?? 0, pos.z ?? 0);
    slot.mesh.scale.setScalar(slot.baseSize);
    slot.mat.color.set(color);
    slot.mat.opacity = slot.startOpacity;
    slot.mesh.visible = true;

    return slot;
  }

  update(dt) {
    if (!dt || dt <= 0) return;

    const dragFactor = Math.max(0, 1 - 1.25 * dt);
    for (let i = 0; i < this._slots.length; i++) {
      const slot = this._slots[i];
      if (!slot.active) continue;

      slot.age += dt;
      if (slot.age >= slot.life) {
        slot.active = false;
        slot.mesh.visible = false;
        continue;
      }

      const t = slot.age / slot.life;
      slot.mesh.position.addScaledVector(slot.vel, dt);
      slot.vel.multiplyScalar(dragFactor);
      slot.vel.y += 0.35 * dt;

      const scale = slot.baseSize * (1 + slot.grow * t);
      slot.mesh.scale.setScalar(scale);
      slot.mat.opacity = slot.startOpacity * (1 - t) * (1 - t * 0.2);
    }
  }

  getActiveCount() {
    let count = 0;
    for (let i = 0; i < this._slots.length; i++) {
      if (this._slots[i].active) count++;
    }
    return count;
  }

  dispose() {
    for (let i = 0; i < this._slots.length; i++) {
      this._slots[i].mat.dispose();
    }
    this._geometry.dispose();
    this.scene?.remove(this.group);
    this._slots.length = 0;
  }
}
