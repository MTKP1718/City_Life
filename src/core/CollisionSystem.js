import * as THREE from 'three';

/**
 * Handles static & dynamic collisions, walkable raised surfaces (curbs, interiors,
 * rooftops), interior/district zones, camera occlusion raycasting, and interactables.
 */
export class CollisionSystem {
  constructor() {
    this.colliders = [];
    this.vehicles = [];
    this.npcs = [];
    this.occlusionMeshes = [];
    this.interactables = [];
    this.minimapFootprints = [];
    this.zones = [];
    this.waterZones = [];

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

    // Spatial XZ hash grid for fast collider & camera-occlusion queries
    this._cellSize = 24;
    this._grid = new Map();
    this._specialColliders = [];
    this._indexedColliderCount = 0;
    this._queryStamp = 1;
    this._queryBuffer = [];
    this._camCandidates = [];
    this._camBox = new THREE.Box3();
    this._camRay = new THREE.Ray();
    this._camHit = new THREE.Vector3();
  }

  _ensureIndexed() {
    const total = this.colliders.length;
    if (this._indexedColliderCount === total) return;

    const cs = this._cellSize;
    for (let i = this._indexedColliderCount; i < total; i++) {
      const c = this.colliders[i];
      c._qId = 0;
      const spanX = c.maxX - c.minX;
      const spanZ = c.maxZ - c.minZ;
      if (c.tag === 'door-blocker' || c.tag === 'door' || spanX > 28 || spanZ > 28) {
        this._specialColliders.push(c);
        continue;
      }

      const gx0 = Math.floor(c.minX / cs);
      const gx1 = Math.floor(c.maxX / cs);
      const gz0 = Math.floor(c.minZ / cs);
      const gz1 = Math.floor(c.maxZ / cs);
      for (let gx = gx0; gx <= gx1; gx++) {
        for (let gz = gz0; gz <= gz1; gz++) {
          const key = (gx + 1024) * 4096 + (gz + 1024);
          let bucket = this._grid.get(key);
          if (!bucket) {
            bucket = [];
            this._grid.set(key, bucket);
          }
          bucket.push(c);
        }
      }
    }

    this._indexedColliderCount = total;
  }

  _queryCollidersXZ(minX, minZ, maxX, maxZ, out = this._queryBuffer) {
    this._ensureIndexed();
    out.length = 0;
    const stamp = ++this._queryStamp;
    const cs = this._cellSize;
    const gx0 = Math.floor(minX / cs);
    const gx1 = Math.floor(maxX / cs);
    const gz0 = Math.floor(minZ / cs);
    const gz1 = Math.floor(maxZ / cs);

    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const bucket = this._grid.get((gx + 1024) * 4096 + (gz + 1024));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const c = bucket[i];
          if (c._qId !== stamp) {
            c._qId = stamp;
            out.push(c);
          }
        }
      }
    }

    for (let i = 0; i < this._specialColliders.length; i++) {
      out.push(this._specialColliders[i]);
    }
    return out;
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

  addWaterZone({ minX, maxX, minZ, maxZ, waterY = -0.35, bedY = -1.8, name = 'Water' } = {}) {
    if (minX === undefined || maxX === undefined || minZ === undefined || maxZ === undefined) return;
    this.waterZones.push({
      minX: Math.min(minX, maxX),
      maxX: Math.max(minX, maxX),
      minZ: Math.min(minZ, maxZ),
      maxZ: Math.max(minZ, maxZ),
      waterY,
      bedY,
      name
    });
  }

  getWaterZoneAt(x, z) {
    for (let i = 0; i < this.waterZones.length; i++) {
      const wz = this.waterZones[i];
      if (x >= wz.minX && x <= wz.maxX && z >= wz.minZ && z <= wz.maxZ) {
        return wz;
      }
    }
    return null;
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
      const activeWaterZone = this.getWaterZoneAt(position.x, position.z);
      supportY = activeWaterZone ? activeWaterZone.bedY : 0;

      // Static world & interior colliders (spatially indexed)
      const nearby = this._queryCollidersXZ(
        position.x - radius,
        position.z - radius,
        position.x + radius,
        position.z + radius
      );
      for (let i = 0; i < nearby.length; i++) {
        const c = nearby[i];
        if (activeWaterZone && c.tag === 'water' && !c.steppable) continue;
        supportY = this._resolveCircleVsBox(position, radius, height, stepTolerance, prevY, c, supportY);
      }

      // Dynamic vehicles (can stand on car roofs or collide horizontally)
      for (let i = 0; i < this.vehicles.length; i++) {
        const v = this.vehicles[i];
        if (v.isOccupied || v.isDespawned) continue;
        const box = v.getWorldBox();
        supportY = this._resolveCircleVsBox(position, radius, height, stepTolerance, prevY, box, supportY);
      }

      // Soft personal-space separation against active pedestrians
      for (let i = 0; i < this.npcs.length; i++) {
        const npc = this.npcs[i];
        if (!npc.active || npc.state === 'sitting') continue;
        if (Math.abs(position.y - npc.position.y) > 1.45) continue;
        const dx = position.x - npc.position.x;
        const dz = position.z - npc.position.z;
        const minSep = radius + npc.radius;
        const distSq = dx * dx + dz * dz;
        if (distSq < minSep * minSep && distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          const push = (minSep - dist) * 0.55;
          position.x += (dx / dist) * push;
          position.z += (dz / dist) * push;
        }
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
    const nearby = this._queryCollidersXZ(x, z, x, z);
    for (let i = 0; i < nearby.length; i++) {
      const c = nearby[i];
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
    const isShip = vehicle.type === 'ship';
    const activeWaterZone = this.getWaterZoneAt(pos.x, pos.z);
    let collided = false;
    let groundY = isShip && activeWaterZone ? activeWaterZone.waterY : 0;

    for (let iter = 0; iter < 2; iter++) {
      const iterWaterZone = isShip ? this.getWaterZoneAt(pos.x, pos.z) : null;
      const waterLevel = iterWaterZone ? iterWaterZone.waterY : -0.35;

      const nearby = this._queryCollidersXZ(
        pos.x - radius,
        pos.z - radius,
        pos.x + radius,
        pos.z + radius
      );
      for (let i = 0; i < nearby.length; i++) {
        const c = nearby[i];

        if (
          pos.x + radius <= c.minX ||
          pos.x - radius >= c.maxX ||
          pos.z + radius <= c.minZ ||
          pos.z - radius >= c.maxZ
        ) {
          continue;
        }

        if (isShip) {
          // Deep seabed & water volumes beneath draft are navigable; shallow shores/docks/piers collide
          if (c.tag === 'water' || c.maxY <= waterLevel - 0.35) {
            continue;
          }
        } else {
          // Allow vehicles to drive smoothly up onto sidewalks/curbs (<= 0.22m), bridge decks, and steppable ramps
          if (
            c.tag === 'sidewalk' ||
            c.maxY <= 0.22 ||
            (c.steppable && pos.y >= c.maxY - 0.65)
          ) {
            if (c.maxY > groundY) groundY = c.maxY;
            continue;
          }
        }

        // Ignore high overhangs above the vehicle height
        if (c.minY > pos.y + vehicle.height + 0.2) {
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

      // Vehicle-vs-vehicle collisions (3-circle hull along vehicle length prevents false parallel side-swipes)
      const rA = vehicle.halfExtents?.x ?? Math.min(1.04, radius * 0.65);
      const spanA = Math.max(0, (vehicle.halfExtents?.z ?? radius) - rA);
      const fxA = Math.sin(vehicle.yaw);
      const fzA = Math.cos(vehicle.yaw);

      for (let i = 0; i < this.vehicles.length; i++) {
        const other = this.vehicles[i];
        if (other === vehicle || other.isDespawned) continue;
        if (Math.abs(pos.y - other.position.y) > 2.4) continue;

        const rB = other.halfExtents?.x ?? Math.min(1.04, other.collisionRadius * 0.65);
        const spanB = Math.max(0, (other.halfExtents?.z ?? other.collisionRadius) - rB);
        const fxB = Math.sin(other.yaw);
        const fzB = Math.cos(other.yaw);
        const minSep = rA + rB;
        const minSepSq = minSep * minSep;

        let bestOverlap = 0;
        let bestDx = 0;
        let bestDz = 0;
        let bestDist = 0;

        for (let sa = -1; sa <= 1; sa++) {
          const ax = pos.x + fxA * (sa * spanA);
          const az = pos.z + fzA * (sa * spanA);
          for (let sb = -1; sb <= 1; sb++) {
            const bx = other.position.x + fxB * (sb * spanB);
            const bz = other.position.z + fzB * (sb * spanB);
            const dx = ax - bx;
            const dz = az - bz;
            const distSq = dx * dx + dz * dz;
            if (distSq < minSepSq && distSq > 1e-6) {
              const dist = Math.sqrt(distSq);
              const overlap = minSep - dist;
              if (overlap > bestOverlap) {
                bestOverlap = overlap;
                bestDx = dx;
                bestDz = dz;
                bestDist = dist;
              }
            }
          }
        }

        if (bestOverlap > 0) {
          collided = true;
          pos.x += (bestDx / bestDist) * bestOverlap * 0.7;
          pos.z += (bestDz / bestDist) * bestOverlap * 0.7;
          other.position.x -= (bestDx / bestDist) * bestOverlap * 0.3;
          other.position.z -= (bestDz / bestDist) * bestOverlap * 0.3;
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
    if (this.occlusionMeshes.length === 0 && this.colliders.length === 0) return maxDistance;

    this._rayDir.subVectors(desiredPos, pivot);
    const fullDist = this._rayDir.length();
    if (fullDist < 0.001) return maxDistance;
    this._rayDir.divideScalar(fullDist);

    const whiskerOffset = 0.26;
    const minSegX = Math.min(pivot.x, desiredPos.x) - 0.5;
    const maxSegX = Math.max(pivot.x, desiredPos.x) + 0.5;
    const minSegZ = Math.min(pivot.z, desiredPos.z) - 0.5;
    const maxSegZ = Math.max(pivot.z, desiredPos.z) + 0.5;
    const minSegY = Math.min(pivot.y, desiredPos.y) - 0.5;
    const maxSegY = Math.max(pivot.y, desiredPos.y) + 0.5;

    // Collect only camera-blocking architectural colliders along the camera segment
    const nearby = this._queryCollidersXZ(minSegX, minSegZ, maxSegX, maxSegZ);
    const candidates = this._camCandidates;
    candidates.length = 0;
    for (let i = 0; i < nearby.length; i++) {
      const c = nearby[i];
      if (c.maxX < minSegX || c.minX > maxSegX || c.maxZ < minSegZ || c.minZ > maxSegZ) continue;
      if (c.maxY < minSegY || c.minY > maxSegY) continue;
      const t = c.tag;
      if (
        t === 'building' ||
        t === 'building-wall' ||
        t === 'interior-wall' ||
        t === 'floor2-slab' ||
        t === 'container' ||
        t === 'door-blocker' ||
        t === 'bus-stop' ||
        (t === 'solid' && c.maxY - c.minY >= 0.7)
      ) {
        candidates.push(c);
      }
    }

    if (candidates.length === 0) return maxDistance;

    // Multi-whisker analytical ray-AABB checks prevent frustum corners from clipping buildings
    this._camRight.crossVectors(this._rayDir, this._worldUp);
    if (this._camRight.lengthSq() < 1e-4) {
      this._camRight.set(1, 0, 0);
    } else {
      this._camRight.normalize();
    }
    this._camUp.crossVectors(this._camRight, this._rayDir).normalize();

    const offsets = [
      [0, 0],
      [-whiskerOffset, 0],
      [whiskerOffset, 0],
      [0, whiskerOffset],
      [0, -whiskerOffset * 0.65]
    ];

    let closestSafe = maxDistance;
    const camBox = this._camBox;
    const camRay = this._camRay;
    const camHit = this._camHit;

    for (let i = 0; i < offsets.length; i++) {
      const [ox, oy] = offsets[i];
      this._rayOrigin
        .copy(pivot)
        .addScaledVector(this._camRight, ox)
        .addScaledVector(this._camUp, oy);

      camRay.set(this._rayOrigin, this._rayDir);

      for (let j = 0; j < candidates.length; j++) {
        const c = candidates[j];
        camBox.min.set(c.minX, c.minY, c.minZ);
        camBox.max.set(c.maxX, c.maxY, c.maxZ);
        if (camBox.containsPoint(this._rayOrigin)) continue;
        if (camRay.intersectBox(camBox, camHit)) {
          const hitDist = this._rayOrigin.distanceTo(camHit);
          if (hitDist > 0.08 && hitDist < closestSafe + 0.35) {
            const candidate = Math.max(minDistance, hitDist - 0.35);
            if (candidate < closestSafe) {
              closestSafe = candidate;
            }
          }
        }
      }
    }

    return closestSafe;
  }

  getNearestInteractable(playerPosition, maxRange = 3.2) {
    let best = null;
    let bestScore = Infinity;
    const maxDistSq = maxRange * maxRange;

    for (let i = 0; i < this.interactables.length; i++) {
      const item = this.interactables[i];
      if (item.isEnabled && !item.isEnabled()) continue;
      const dx = item.position.x - playerPosition.x;
      const dz = item.position.z - playerPosition.z;
      const dy = (item.position.y || 0) - playerPosition.y;
      if (Math.abs(dy) > 2.8) continue;
      const distSq = dx * dx + dz * dz + dy * dy * 0.25;
      if (distSq >= maxDistSq) continue;

      const score = distSq - (item.priority || 0) * 2.2;
      if (score < bestScore) {
        bestScore = score;
        best = item;
      }
    }

    return best;
  }
}
