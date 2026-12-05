import * as THREE from 'three';

/**
 * Handles static & dynamic collisions, walkable raised surfaces (curbs, interiors,
 * rooftops), interior/district zones, camera occlusion raycasting, and interactables.
 */
export class CollisionSystem {
  constructor() {
    this.colliders = [];
    this.vehicles = [];
    this.occlusionMeshes = [];
    this.interactables = [];
    this.minimapFootprints = [];
    this.zones = [];

    this.worldBounds = {
      minX: -62,
      maxX: 62,
      minZ: -62,
      maxZ: 62
    };

    this._raycaster = new THREE.Raycaster();
    this._rayDir = new THREE.Vector3();
    this._rayOrigin = new THREE.Vector3();
    this._camRight = new THREE.Vector3();
    this._camUp = new THREE.Vector3();
    this._worldUp = new THREE.Vector3(0, 1, 0);
  }

  setWorldBounds(minX, maxX, minZ, maxZ) {
    this.worldBounds = { minX, maxX, minZ, maxZ };
  }

  addBoxCollider(minX, minY, minZ, maxX, maxY, maxZ, meta = {}) {
    this.colliders.push({
      minX,
      minY,
      minZ,
      maxX,
      maxY,
      maxZ,
      tag: meta.tag || 'solid',
      steppable: meta.steppable !== undefined ? meta.steppable : true
    });
  }

  addBoxFromObject(object3D, meta = {}) {
    object3D.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(object3D);
    this.addBoxCollider(box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z, meta);
    return box;
  }

  registerVehicle(vehicle) {
    this.vehicles.push(vehicle);
  }

  addOcclusionMesh(mesh) {
    this.occlusionMeshes.push(mesh);
  }

  addMinimapRect(x, z, width, depth, type = 'building') {
    this.minimapFootprints.push({ x, z, width, depth, type });
  }

  registerInteractable(interactable) {
    this.interactables.push(interactable);
  }

  addZone(minX, minY, minZ, maxX, maxY, maxZ, label) {
    this.zones.push({ minX, minY, minZ, maxX, maxY, maxZ, label });
  }

  getZoneLabel(position, fallback = 'OAKWOOD · MAPLE AVE') {
    for (let i = 0; i < this.zones.length; i++) {
      const z = this.zones[i];
      if (
        position.x >= z.minX &&
        position.x <= z.maxX &&
        position.y >= z.minY &&
        position.y <= z.maxY &&
        position.z >= z.minZ &&
        position.z <= z.maxZ
      ) {
        return z.label;
      }
    }
    return fallback;
  }

  /**
   * Resolves player horizontal cylinder vs static AABBs + dynamic vehicles,
   * returning the highest walkable surface beneath the player with swept vertical support.
   */
  resolvePlayer(position, radius, height, stepTolerance = 0.36, prevY = position.y) {
    let supportY = 0;

    for (let iter = 0; iter < 2; iter++) {
      // Static world & interior colliders
      for (let i = 0; i < this.colliders.length; i++) {
        const c = this.colliders[i];
        supportY = this._resolveCircleVsBox(position, radius, height, stepTolerance, prevY, c, supportY);
      }

      // Dynamic vehicles (can stand on car roofs or collide horizontally)
      for (let i = 0; i < this.vehicles.length; i++) {
        const v = this.vehicles[i];
        if (v.isOccupied) continue;
        const box = v.getWorldBox();
        supportY = this._resolveCircleVsBox(position, radius, height, stepTolerance, prevY, box, supportY);
      }

      position.x = Math.max(this.worldBounds.minX + radius, Math.min(this.worldBounds.maxX - radius, position.x));
      position.z = Math.max(this.worldBounds.minZ + radius, Math.min(this.worldBounds.maxZ - radius, position.z));
    }

    return { supportY };
  }

  _resolveCircleVsBox(position, radius, height, stepTolerance, prevY, c, supportY) {
    if (
      position.x + radius <= c.minX ||
      position.x - radius >= c.maxX ||
      position.z + radius <= c.minZ ||
      position.z - radius >= c.maxZ
    ) {
      return supportY;
    }

    // Steppable surface check using both previous and current Y to prevent fall-through tunneling
    const highestFootRef = Math.max(position.y, prevY);
    if (c.steppable && highestFootRef >= c.maxY - stepTolerance && position.y <= c.maxY + 1.4) {
      if (c.maxY > supportY) {
        supportY = c.maxY;
      }
      return supportY;
    }

    if (position.y + height <= c.minY + 0.02 || position.y >= c.maxY - 0.02) {
      return supportY;
    }

    const closestX = Math.max(c.minX, Math.min(position.x, c.maxX));
    const closestZ = Math.max(c.minZ, Math.min(position.z, c.maxZ));

    const dx = position.x - closestX;
    const dz = position.z - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < radius * radius) {
      if (distSq > 1e-6) {
        const dist = Math.sqrt(distSq);
        const push = radius - dist;
        position.x += (dx / dist) * push;
        position.z += (dz / dist) * push;
      } else {
        const penLeft = Math.abs(position.x - c.minX);
        const penRight = Math.abs(c.maxX - position.x);
        const penTop = Math.abs(position.z - c.minZ);
        const penBottom = Math.abs(c.maxZ - position.z);
        const minPen = Math.min(penLeft, penRight, penTop, penBottom);

        if (minPen === penLeft) position.x = c.minX - radius;
        else if (minPen === penRight) position.x = c.maxX + radius;
        else if (minPen === penTop) position.z = c.minZ - radius;
        else position.z = c.maxZ + radius;
      }
    }

    return supportY;
  }

  /**
   * Returns the highest ground/walkable surface under (x, z) at or below maxCheckY.
   * Used by the camera controller to keep the camera from clipping into raised sidewalks or floors.
   */
  getGroundHeightAt(x, z, maxCheckY = 4.0) {
    let groundY = 0;
    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      if (!c.steppable) continue;
      if (x >= c.minX && x <= c.maxX && z >= c.minZ && z <= c.maxZ) {
        if (c.maxY <= maxCheckY && c.maxY > groundY) {
          groundY = c.maxY;
        }
      }
    }
    return groundY;
  }

  /**
   * Resolves vehicle circle collisions against solid obstacles (ignoring low curbs),
   * other vehicles, and world borders. Returns whether a collision impact occurred.
   */
  resolveVehicle(vehicle) {
    const pos = vehicle.position;
    const radius = vehicle.collisionRadius;
    let collided = false;
    let groundY = 0;

    for (let iter = 0; iter < 2; iter++) {
      for (let i = 0; i < this.colliders.length; i++) {
        const c = this.colliders[i];

        if (
          pos.x + radius <= c.minX ||
          pos.x - radius >= c.maxX ||
          pos.z + radius <= c.minZ ||
          pos.z - radius >= c.maxZ
        ) {
          continue;
        }

        // Allow vehicles to drive smoothly up onto sidewalks/curbs (<= 0.22m high)
        if (c.tag === 'sidewalk' || c.maxY <= 0.22) {
          if (c.maxY > groundY) groundY = c.maxY;
          continue;
        }

        // Ignore high overhangs above the vehicle height
        if (c.minY > vehicle.height + 0.2) {
          continue;
        }

        const closestX = Math.max(c.minX, Math.min(pos.x, c.maxX));
        const closestZ = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
        const dx = pos.x - closestX;
        const dz = pos.z - closestZ;
        const distSq = dx * dx + dz * dz;

        if (distSq < radius * radius) {
          collided = true;
          if (distSq > 1e-6) {
            const dist = Math.sqrt(distSq);
            const push = radius - dist;
            pos.x += (dx / dist) * push;
            pos.z += (dz / dist) * push;
          } else {
            pos.x += radius;
          }
        }
      }

      // Vehicle-vs-vehicle collisions
      for (let i = 0; i < this.vehicles.length; i++) {
        const other = this.vehicles[i];
        if (other === vehicle) continue;

        const minSep = radius + other.collisionRadius;
        const dx = pos.x - other.position.x;
        const dz = pos.z - other.position.z;
        const distSq = dx * dx + dz * dz;
        if (distSq < minSep * minSep && distSq > 1e-6) {
          collided = true;
          const dist = Math.sqrt(distSq);
          const overlap = minSep - dist;
          pos.x += (dx / dist) * overlap * 0.7;
          pos.z += (dz / dist) * overlap * 0.7;
          other.position.x -= (dx / dist) * overlap * 0.3;
          other.position.z -= (dz / dist) * overlap * 0.3;
          other.syncMeshTransform();
        }
      }

      // Clamp to outer boundaries
      const minX = this.worldBounds.minX + radius;
      const maxX = this.worldBounds.maxX - radius;
      const minZ = this.worldBounds.minZ + radius;
      const maxZ = this.worldBounds.maxZ - radius;
      if (pos.x <= minX || pos.x >= maxX || pos.z <= minZ || pos.z >= maxZ) {
        collided = true;
        pos.x = Math.max(minX, Math.min(maxX, pos.x));
        pos.z = Math.max(minZ, Math.min(maxZ, pos.z));
      }
    }

    return { collided, groundY };
  }

  resolveCameraDistance(pivot, desiredPos, maxDistance, minDistance = 1.15) {
    if (this.occlusionMeshes.length === 0) return maxDistance;

    this._rayDir.subVectors(desiredPos, pivot);
    const fullDist = this._rayDir.length();
    if (fullDist < 0.001) return maxDistance;
    this._rayDir.divideScalar(fullDist);

    // Multi-whisker raycast prevents camera frustum corners from clipping into building edges
    this._camRight.crossVectors(this._rayDir, this._worldUp);
    if (this._camRight.lengthSq() < 1e-4) {
      this._camRight.set(1, 0, 0);
    } else {
      this._camRight.normalize();
    }
    this._camUp.crossVectors(this._camRight, this._rayDir).normalize();

    const whiskerOffset = 0.26;
    const offsets = [
      [0, 0],
      [-whiskerOffset, 0],
      [whiskerOffset, 0],
      [0, whiskerOffset],
      [0, -whiskerOffset * 0.65]
    ];

    let closestSafe = maxDistance;
    this._raycaster.near = 0.1;
    this._raycaster.far = maxDistance;

    for (let i = 0; i < offsets.length; i++) {
      const [ox, oy] = offsets[i];
      this._rayOrigin
        .copy(pivot)
        .addScaledVector(this._camRight, ox)
        .addScaledVector(this._camUp, oy);

      this._raycaster.set(this._rayOrigin, this._rayDir);
      const hits = this._raycaster.intersectObjects(this.occlusionMeshes, true);
      if (hits.length > 0) {
        const candidate = Math.max(minDistance, hits[0].distance - 0.35);
        if (candidate < closestSafe) {
          closestSafe = candidate;
        }
      }
    }

    return closestSafe;
  }

  getNearestInteractable(playerPosition, maxRange = 3.2) {
    let best = null;
    let bestDistSq = maxRange * maxRange;

    for (let i = 0; i < this.interactables.length; i++) {
      const item = this.interactables[i];
      if (item.isEnabled && !item.isEnabled()) continue;
      const dx = item.position.x - playerPosition.x;
      const dz = item.position.z - playerPosition.z;
      const dy = (item.position.y || 0) - playerPosition.y;
      if (Math.abs(dy) > 2.8) continue;
      const distSq = dx * dx + dz * dz + dy * dy * 0.25;
      if (distSq < bestDistSq) {
        bestDistSq = distSq;
        best = item;
      }
    }

    return best;
  }
}
