import * as THREE from 'three';
import { NPCController } from '../entities/NPCController.js';

/**
 * Manages Oakwood Suburbs pedestrian sidewalk & zebra crossing routes,
 * traffic-signal-compliant crossing waits, gender-matched object pooling,
 * persistent household resident spawning/despawning, family activities,
 * horn/danger reactions, and graphics-preset LOD scaling.
 */
export class PedestrianSystem {
  constructor(
    scene,
    collisionSystem,
    benches = [],
    isMobile = false,
    trafficSignals = null,
    householdSystem = null,
    gameClock = null
  ) {
    this.scene = scene;
    this.collisionSystem = collisionSystem;
    this.benches = benches;
    this.isMobile = isMobile;
    this.trafficSignals = trafficSignals;
    this.householdSystem = householdSystem;
    this.gameClock = gameClock;
    this.missionManager = null;

    this.poolSize = 26;
    this.maxPopulation = isMobile ? 12 : 24;
    this.lodDistance = isMobile ? 28 : 38;
    this.spawnMinDist = 11.0;
    this.spawnMaxDist = 74.0;
    this.despawnDist = 88.0;

    this.nodes = [];
    this.nodeMap = new Map();
    this.pool = [];
    this.activeNPCs = [];

    this._spawnTimer = 0;
    this._activityTimer = 0;
    this.dangerZones = [];
    this._buildSidewalkGraph();
    this._initPool();
  }

  _buildSidewalkGraph() {
    const y = 0.14;
    const addNode = (id, x, z, isCorner = false) => {
      const node = {
        id,
        pos: new THREE.Vector3(x, y, z),
        neighbors: [], // { id, isCrossing, signalType }
        isCorner
      };
      this.nodes.push(node);
      this.nodeMap.set(id, node);
      return node;
    };

    const connect = (idA, idB, isCrossing = false, signalType = 'ns-cross') => {
      const a = this.nodeMap.get(idA);
      const b = this.nodeMap.get(idB);
      if (!a || !b) return;
      if (!a.neighbors.some((n) => n.id === idB)) {
        a.neighbors.push({ id: idB, isCrossing, signalType });
      }
      if (!b.neighbors.some((n) => n.id === idA)) {
        b.neighbors.push({ id: idA, isCrossing, signalType });
      }
    };

    // --- Center Block & Maple Ave Sidewalk Network ---
    addNode('mn-w-out', -62, -7.1);
    addNode('mn-w-corner', -44.9, -7.1, true);
    addNode('mn-e-corner', -31.1, -7.1, true);
    addNode('mn-mid-w', -14.5, -7.1);
    addNode('mn-mid-c', 1.5, -7.1);
    addNode('mn-cross', 16.5, -7.1, true);
    addNode('mn-birch-w', 31.1, -7.1, true);
    addNode('mn-birch-e', 44.9, -7.1, true);
    addNode('mn-e-out', 62, -7.1);

    addNode('ms-w-out', -62, 7.1);
    addNode('ms-w-corner', -44.9, 7.1, true);
    addNode('ms-e-corner', -31.1, 7.1, true);
    addNode('ms-mid-w', -14.5, 7.1);
    addNode('ms-mid-c', 1.5, 7.1);
    addNode('ms-cross', 16.5, 7.1, true);
    addNode('ms-birch-w', 31.1, 7.1, true);
    addNode('ms-birch-e', 44.9, 7.1, true);
    addNode('ms-e-out', 62, 7.1);

    connect('mn-w-out', 'mn-w-corner');
    connect('mn-e-corner', 'mn-mid-w');
    connect('mn-mid-w', 'mn-mid-c');
    connect('mn-mid-c', 'mn-cross');
    connect('mn-cross', 'mn-birch-w');
    connect('mn-birch-e', 'mn-e-out');

    connect('ms-w-out', 'ms-w-corner');
    connect('ms-e-corner', 'ms-mid-w');
    connect('ms-mid-w', 'ms-mid-c');
    connect('ms-mid-c', 'ms-cross');
    connect('ms-cross', 'ms-birch-w');
    connect('ms-birch-e', 'ms-e-out');

    // Designated Zebra Crossings ONLY (mapped to exact pedestrian signal controllers!)
    connect('mn-w-corner', 'mn-e-corner', true, 'ew-cross');
    connect('ms-w-corner', 'ms-e-corner', true, 'ew-cross');
    connect('mn-birch-w', 'mn-birch-e', true, 'ew-cross');
    connect('ms-birch-w', 'ms-birch-e', true, 'ew-cross');

    connect('mn-w-corner', 'ms-w-corner', true, 'ns-cross');
    connect('mn-e-corner', 'ms-e-corner', true, 'ns-cross');
    connect('mn-cross', 'ms-cross', true, 'mid-maple');
    connect('mn-birch-w', 'ms-birch-w', true, 'ns-cross');
    connect('mn-birch-e', 'ms-birch-e', true, 'ns-cross');

    // --- Cedar St (z = -44.9 & -59.1) ---
    addNode('cs-elm-w', -44.9, -44.9, true);
    addNode('cs-elm-e', -31.1, -44.9, true);
    addNode('cs-mid-w', -14.5, -44.9);
    addNode('cs-mid-e', 14.5, -44.9);
    addNode('cs-birch-w', 31.1, -44.9, true);
    addNode('cs-birch-e', 44.9, -44.9, true);

    addNode('cn-elm-e', -31.1, -59.1, true);
    addNode('cn-mid-w', -21, -59.1);
    addNode('cn-mid', 0, -59.1);
    addNode('cn-mid-e', 21, -59.1);
    addNode('cn-birch-w', 31.1, -59.1, true);

    connect('cs-elm-e', 'cs-mid-w');
    connect('cs-mid-w', 'cs-mid-e');
    connect('cs-mid-e', 'cs-birch-w');
    connect('cs-elm-w', 'cs-elm-e', true, 'ew-cross');
    connect('cs-birch-w', 'cs-birch-e', true, 'ew-cross');
    connect('cn-elm-e', 'cn-mid-w');
    connect('cn-mid-w', 'cn-mid');
    connect('cn-mid', 'cn-mid-e');
    connect('cn-mid-e', 'cn-birch-w');
    connect('cs-elm-e', 'cn-elm-e', true, 'ns-cross');
    connect('cs-birch-w', 'cn-birch-w', true, 'ns-cross');

    // --- Willow Ln (z = +44.9 & +59.1) ---
    addNode('wn-elm-w', -44.9, 44.9, true);
    addNode('wn-elm-e', -31.1, 44.9, true);
    addNode('wn-mid-w', -14.5, 44.9);
    addNode('wn-mid-e', 14.5, 44.9);
    addNode('wn-birch-w', 31.1, 44.9, true);
    addNode('wn-birch-e', 44.9, 44.9, true);

    addNode('ws-elm-e', -31.1, 59.1, true);
    addNode('ws-mid-w', -21, 59.1);
    addNode('ws-mid', 0, 59.1);
    addNode('ws-mid-e', 21, 59.1);
    addNode('ws-birch-w', 31.1, 59.1, true);

    connect('wn-elm-e', 'wn-mid-w');
    connect('wn-mid-w', 'wn-mid-e');
    connect('wn-mid-e', 'wn-birch-w');
    connect('wn-elm-w', 'wn-elm-e', true, 'ew-cross');
    connect('wn-birch-w', 'wn-birch-e', true, 'ew-cross');
    connect('ws-elm-e', 'ws-mid-w');
    connect('ws-mid-w', 'ws-mid');
    connect('ws-mid', 'ws-mid-e');
    connect('ws-mid-e', 'ws-birch-w');
    connect('wn-elm-e', 'ws-elm-e', true, 'ns-cross');
    connect('wn-birch-w', 'ws-birch-w', true, 'ns-cross');

    // --- North-South Elm St & Birch Dr Sidewalks ---
    addNode('elm-w-mid-n', -44.9, -26);
    addNode('elm-w-n2', -44.9, -36.5);
    addNode('elm-e-mid-n', -31.1, -26);
    addNode('elm-w-mid-s', -44.9, 26);
    addNode('elm-w-s2', -44.9, 36.5);
    addNode('elm-e-mid-s', -31.1, 26);

    addNode('birch-w-mid-n', 31.1, -26);
    addNode('birch-e-mid-n', 44.9, -26);
    addNode('birch-w-mid-s', 31.1, 26);
    addNode('birch-e-mid-s', 44.9, 26);

    connect('mn-w-corner', 'elm-w-mid-n');
    connect('elm-w-mid-n', 'elm-w-n2');
    connect('elm-w-n2', 'cs-elm-w');
    connect('mn-e-corner', 'elm-e-mid-n');
    connect('elm-e-mid-n', 'cs-elm-e');

    connect('ms-w-corner', 'elm-w-mid-s');
    connect('elm-w-mid-s', 'elm-w-s2');
    connect('elm-w-s2', 'wn-elm-w');
    connect('ms-e-corner', 'elm-e-mid-s');
    connect('elm-e-mid-s', 'wn-elm-e');

    connect('mn-birch-w', 'birch-w-mid-n');
    connect('birch-w-mid-n', 'cs-birch-w');
    connect('mn-birch-e', 'birch-e-mid-n');
    connect('birch-e-mid-n', 'cs-birch-e');

    connect('ms-birch-w', 'birch-w-mid-s');
    connect('birch-w-mid-s', 'wn-birch-w');
    connect('ms-birch-e', 'birch-e-mid-s');
    connect('birch-e-mid-s', 'wn-birch-e');
  }

  _initPool() {
    // Alternating male & female pooled base skeletons (zero runtime geometry allocations)
    for (let i = 0; i < this.poolSize; i++) {
      const gender = i % 2 === 0 ? 'male' : 'female';
      const npc = new NPCController(this.scene, this.collisionSystem, i, gender);
      this.pool.push(npc);
    }
    this.collisionSystem.npcs = this.activeNPCs;
  }

  populateInitial(playerPosition) {
    this._syncPopulation(playerPosition, true);
  }

  setPopulationLimit(limit) {
    this.maxPopulation = Math.max(0, Math.min(this.poolSize, Math.round(limit)));
    while (this.activeNPCs.length > this.maxPopulation) {
      const removed = this.activeNPCs.pop();
      removed.deactivate();
    }
  }

  applyGraphicsSettings(settings) {
    if (settings.lodLevel === 'low') {
      this.setPopulationLimit(12);
      this.lodDistance = 22;
    } else if (settings.lodLevel === 'medium') {
      this.setPopulationLimit(18);
      this.lodDistance = 32;
    } else {
      this.setPopulationLimit(24);
      this.lodDistance = 42;
    }
  }

  getNodePosition(nodeId, fallbackPos) {
    const n = this.nodeMap.get(nodeId);
    return n ? n.pos : fallbackPos;
  }

  findNearestNode(pos) {
    let best = this.nodes[0];
    let bestD = Infinity;
    for (let i = 0; i < this.nodes.length; i++) {
      const n = this.nodes[i];
      const d = (n.pos.x - pos.x) ** 2 + (n.pos.z - pos.z) ** 2;
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
    return best;
  }

  getResidentIntent(resident) {
    if (!resident || !this.householdSystem || !this.gameClock) return 'walk-neighborhood';
    return this.householdSystem.getScheduledIntent(resident, this.gameClock);
  }

  getParentResident(childResident) {
    if (!childResident?.companionParentId || !this.householdSystem) return null;
    return this.householdSystem.residentMap.get(childResident.companionParentId) || null;
  }

  isPedestrianSignalWalk(signalType = 'ns-cross') {
    if (!this.trafficSignals) return true;
    return this.trafficSignals.getPedestrianSignal(signalType) === 'walk';
  }

  /**
   * Picks next sidewalk or zebra crossing edge, optionally biasing toward a resident's
   * home node when returning in evening/night.
   */
  pickNextWaypoint(currentNodeId, prevNodeId, allowCrossings = true, preferredNodeId = null) {
    const node = this.nodeMap.get(currentNodeId);
    if (!node || node.neighbors.length === 0) return null;

    let candidates = node.neighbors.filter((e) => allowCrossings || !e.isCrossing);
    if (candidates.length === 0) candidates = node.neighbors;

    const nonBacktrack = candidates.filter((e) => e.id !== prevNodeId);
    const pool = nonBacktrack.length > 0 ? nonBacktrack : candidates;

    let picked = null;
    if (preferredNodeId && this.nodeMap.has(preferredNodeId)) {
      const targetPos = this.nodeMap.get(preferredNodeId).pos;
      let bestDist = Infinity;
      for (const edge of pool) {
        const candidateNode = this.nodeMap.get(edge.id);
        if (!candidateNode) continue;
        const d = candidateNode.pos.distanceToSquared(targetPos);
        if (d < bestDist) {
          bestDist = d;
          picked = edge;
        }
      }
    }

    if (!picked) {
      picked = pool[Math.floor(Math.random() * pool.length)];
    }

    const targetNode = this.nodeMap.get(picked.id);
    if (!targetNode) return null;
    return {
      node: targetNode,
      isCrossing: picked.isCrossing,
      signalType: picked.signalType || 'ns-cross'
    };
  }

  /**
   * Ensures zebra crossing segment is clear of vehicles or approaching cars.
   */
  isCrossingClear(fromPos, toPos) {
    const midX = (fromPos.x + toPos.x) * 0.5;
    const midZ = (fromPos.z + toPos.z) * 0.5;
    const segDx = toPos.x - fromPos.x;
    const segDz = toPos.z - fromPos.z;
    const segLenSq = Math.max(0.01, segDx * segDx + segDz * segDz);

    const vehicles = this.collisionSystem.vehicles;
    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      const t = THREE.MathUtils.clamp(
        ((v.position.x - fromPos.x) * segDx + (v.position.z - fromPos.z) * segDz) / segLenSq,
        0,
        1
      );
      const closestX = fromPos.x + segDx * t;
      const closestZ = fromPos.z + segDz * t;
      const distToSeg = Math.hypot(v.position.x - closestX, v.position.z - closestZ);

      if (distToSeg < 3.5) {
        return false;
      }

      if (Math.abs(v.speed) > 0.4) {
        const toMidX = midX - v.position.x;
        const toMidZ = midZ - v.position.z;
        const distToMid = Math.hypot(toMidX, toMidZ);
        if (distToMid < 18.0) {
          const moveDirX = Math.sin(v.yaw) * Math.sign(v.speed);
          const moveDirZ = Math.cos(v.yaw) * Math.sign(v.speed);
          const dot = (toMidX * moveDirX + toMidZ * moveDirZ) / Math.max(0.01, distToMid);
          if (dot > 0.25) {
            return false;
          }
        }
      }
    }
    return true;
  }

  /**
   * Broadcasts vehicle horn events to pedestrians within earshot so they react naturally.
   */
  notifyHorn(sourcePos) {
    if (!sourcePos) return;
    for (let i = 0; i < this.activeNPCs.length; i++) {
      const npc = this.activeNPCs[i];
      if (!npc.active) continue;
      const dSq =
        (npc.position.x - sourcePos.x) ** 2 + (npc.position.z - sourcePos.z) ** 2;
      if (dSq < 15.0 * 15.0) {
        npc.setReaction(dSq < 7.5 * 7.5 ? 'startled' : 'alert', sourcePos, 2.2);
      }
    }
  }

  /**
   * Broadcasts Stage 8 combat/weapon danger zones so civilians flee/avoid hazards
   * and family members prioritize moving toward safe home/park areas.
   */
  notifyCombatDanger(sourcePos, intensity = 0.8) {
    if (!sourcePos) return;
    const existing = this.dangerZones.find(
      (z) => z.pos.distanceToSquared(sourcePos) < 8 * 8
    );
    if (existing) {
      existing.pos.copy(sourcePos);
      existing.ttl = 7.5;
    } else {
      if (this.dangerZones.length >= 6) this.dangerZones.shift();
      this.dangerZones.push({
        pos: sourcePos.clone(),
        radius: 16.0,
        ttl: 7.5
      });
    }

    const alertRadiusSq = 24 * 24;
    for (let i = 0; i < this.activeNPCs.length; i++) {
      const npc = this.activeNPCs[i];
      if (!npc.active) continue;
      const dSq =
        (npc.position.x - sourcePos.x) ** 2 + (npc.position.z - sourcePos.z) ** 2;
      if (dSq <= alertRadiusSq) {
        npc.notifyDanger(sourcePos, intensity);
      }
    }
  }

  _isSpawnPositionSafe(pos, playerPos, minPlayerDist) {
    const pDist = Math.hypot(pos.x - playerPos.x, pos.z - playerPos.z);
    if (pDist < minPlayerDist || pDist > this.spawnMaxDist) {
      return false;
    }

    const vehicles = this.collisionSystem.vehicles;
    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      const safeR = v.collisionRadius + 1.65;
      const dx = pos.x - v.position.x;
      const dz = pos.z - v.position.z;
      if (dx * dx + dz * dz < safeR * safeR) {
        return false;
      }
    }

    for (let i = 0; i < this.activeNPCs.length; i++) {
      const other = this.activeNPCs[i];
      const dx = pos.x - other.position.x;
      const dz = pos.z - other.position.z;
      if (dx * dx + dz * dz < 3.2 * 3.2) {
        return false;
      }
    }

    const colliders = this.collisionSystem.colliders;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (c.tag === 'sidewalk' || c.maxY <= 0.25) continue;
      if (
        pos.x + 0.5 > c.minX &&
        pos.x - 0.5 < c.maxX &&
        pos.z + 0.5 > c.minZ &&
        pos.z - 0.5 < c.maxZ
      ) {
        return false;
      }
    }

    return true;
  }

  setMissionManager(missionManager) {
    this.missionManager = missionManager;
  }

  refreshMissionRoles(playerPos) {
    if (playerPos) {
      this._syncPopulation(playerPos, true);
    }
  }

  _syncPopulation(playerPos, immediate = false) {
    const pinnedRoles = this.missionManager ? this.missionManager.getPinnedMissionRoles() : new Map();

    // 1. Despawn distant unpinned NPCs cleanly into pool (retaining persistent resident state!)
    for (let i = this.activeNPCs.length - 1; i >= 0; i--) {
      const npc = this.activeNPCs[i];
      const npcId = npc.profile?.npcId;
      const isPinned = npcId && pinnedRoles.has(npcId);
      const d = Math.hypot(npc.position.x - playerPos.x, npc.position.z - playerPos.z);
      if (!isPinned && d > this.despawnDist) {
        npc.setMissionContext(this.missionManager, null);
        npc.deactivate();
        this.activeNPCs.splice(i, 1);
      }
    }

    // Ensure every pinned mission NPC / Shopkeeper is actively spawned at its post
    for (const [npcId, pin] of pinnedRoles.entries()) {
      const existing = this.activeNPCs.find((n) => n.active && n.profile?.npcId === npcId);
      if (existing) {
        existing.setMissionContext(this.missionManager, pin.pos);
        continue;
      }

      const resident =
        this.missionManager?._marketKeeperResident?.npcId === npcId
          ? this.missionManager._marketKeeperResident
          : this.householdSystem?.residentMap.get(npcId);
      if (!resident) continue;

      const freeNPC =
        this.pool.find((n) => !n.active && n.appearance.gender === resident.appearance.gender) ||
        this.pool.find((n) => !n.active);
      if (!freeNPC) continue;

      const startPos = (pin.pos || resident.homeSidewalkPos).clone();
      const startNode = this.findNearestNode(startPos);
      freeNPC.activate({
        node: startNode,
        nextNode: startNode,
        position: startPos,
        yaw: 0,
        resident,
        initialState: 'standing'
      });
      freeNPC.setMissionContext(this.missionManager, pin.pos);
      this.activeNPCs.push(freeNPC);
    }

    // Refresh mission prompt context on all active NPCs
    for (let i = 0; i < this.activeNPCs.length; i++) {
      const npc = this.activeNPCs[i];
      const pin = pinnedRoles.get(npc.profile?.npcId);
      npc.setMissionContext(this.missionManager, pin ? pin.pos : null);
    }

    const isNight = this.gameClock?.getPhase() === 'night';
    const effectiveTarget = isNight
      ? Math.max(2, Math.round(this.maxPopulation * 0.3))
      : this.maxPopulation;

    // 2. Spawn persistent residents into gender-matched pooled NPC slots
    let spawnedCount = 0;
    let attempts = 0;
    const maxPerStep = immediate ? effectiveTarget : 2;
    const maxAttempts = maxPerStep * 4;
    const minDist = immediate ? 10.5 : this.spawnMinDist;

    while (
      this.activeNPCs.length < effectiveTarget &&
      spawnedCount < maxPerStep &&
      attempts < maxAttempts
    ) {
      attempts += 1;
      let placed = false;
      let hasCandidate = false;

      if (this.householdSystem && this.gameClock) {
        const pick = this.householdSystem.pickSpawnableResident(
          playerPos,
          this.spawnMaxDist,
          this.gameClock
        );
        if (pick) {
          hasCandidate = true;
          const { resident, intent } = pick;
          const freeNPC = this.pool.find(
            (n) => !n.active && n.appearance.gender === resident.appearance.gender
          ) || this.pool.find((n) => !n.active);

          if (freeNPC) {
            const startPos =
              intent === 'garden'
                ? resident.homeGardenPos.clone()
                : (resident.lastLocation || resident.homeSidewalkPos).clone();
            const startNode =
              this.nodeMap.get(resident.destinationNodeId) || this.findNearestNode(startPos);
            const nextChoice = this.pickNextWaypoint(startNode.id, null, false);

            if (this._isSpawnPositionSafe(startPos, playerPos, minDist)) {
              const targetNode = nextChoice ? nextChoice.node : startNode;
              const yaw = Math.atan2(targetNode.pos.x - startPos.x, targetNode.pos.z - startPos.z);
              resident.atHome = false;
              freeNPC.activate({
                node: startNode,
                nextNode: targetNode,
                position: startPos,
                yaw,
                resident,
                initialState: intent === 'garden' ? 'garden' : 'walking'
              });
              freeNPC.setMissionContext(this.missionManager, null);
              this.activeNPCs.push(freeNPC);
              spawnedCount += 1;
              placed = true;
            }
          }
        }
      }

      if (!placed && !hasCandidate) break;
    }
  }

  _scheduleAmbientActivities() {
    // 1. Direct an unengaged strolling adult near a free bench to sit calmly
    for (let i = 0; i < this.benches.length; i++) {
      const bench = this.benches[i];
      if (bench.occupiedBy || Math.random() > 0.45) continue;

      let bestNpc = null;
      let bestDistSq = 15 * 15;
      for (let j = 0; j < this.activeNPCs.length; j++) {
        const npc = this.activeNPCs[j];
        if (
          !npc.active ||
          npc.state !== 'walking' ||
          npc.activityCooldown > 0 ||
          npc.profile.ageGroup === 'child'
        ) {
          continue;
        }
        const dSq =
          (npc.position.x - bench.approachX) ** 2 + (npc.position.z - bench.approachZ) ** 2;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestNpc = npc;
        }
      }
      if (bestNpc) {
        bestNpc.assignBench(bench);
      }
    }

    // 2. Pair close passing neighbors OR family members for a sidewalk chat/greeting
    for (let i = 0; i < this.activeNPCs.length; i++) {
      const a = this.activeNPCs[i];
      if (!a.active || a.state !== 'walking' || a.activityCooldown > 0) continue;

      for (let j = i + 1; j < this.activeNPCs.length; j++) {
        const b = this.activeNPCs[j];
        if (!b.active || b.state !== 'walking' || b.activityCooldown > 0) continue;
        const dSq = (a.position.x - b.position.x) ** 2 + (a.position.z - b.position.z) ** 2;
        const sameFamily =
          a.profile.householdId && a.profile.householdId === b.profile.householdId;
        const chatChance = sameFamily ? 0.65 : 0.3;

        if (dSq > 1.0 && dSq < 2.25 * 2.25 && Math.random() < chatChance) {
          const dur = sameFamily ? 6.0 + Math.random() * 4.0 : 4.5 + Math.random() * 3.5;
          a.startTalk(b, dur);
          b.startTalk(a, dur);
          break;
        }
      }
    }
  }

  update(dt, playerPosition, playerVelocity = null) {
    for (let i = this.dangerZones.length - 1; i >= 0; i--) {
      this.dangerZones[i].ttl -= dt;
      if (this.dangerZones[i].ttl <= 0) {
        this.dangerZones.splice(i, 1);
      }
    }

    this._spawnTimer += dt;
    if (this._spawnTimer >= 1.0) {
      this._spawnTimer = 0;
      this._syncPopulation(playerPosition, false);
    }

    this._activityTimer += dt;
    if (this._activityTimer >= 1.8) {
      this._activityTimer = 0;
      this._scheduleAmbientActivities();
    }

    const lodDistSq = this.lodDistance * this.lodDistance;
    for (let i = 0; i < this.activeNPCs.length; i++) {
      const npc = this.activeNPCs[i];
      const dx = npc.position.x - playerPosition.x;
      const dz = npc.position.z - playerPosition.z;
      const distSq = dx * dx + dz * dz;
      npc.update(dt, this, playerPosition, playerVelocity, distSq, lodDistSq);
    }
  }

  getStats() {
    const stateCounts = {};
    for (let i = 0; i < this.activeNPCs.length; i++) {
      const st = this.activeNPCs[i].state;
      stateCounts[st] = (stateCounts[st] || 0) + 1;
    }
    return {
      activeCount: this.activeNPCs.length,
      maxPopulation: this.maxPopulation,
      poolSize: this.pool.length,
      stateCounts
    };
  }

  dispose() {
    for (const npc of this.pool) {
      npc.dispose();
    }
    this.pool.length = 0;
    this.activeNPCs.length = 0;
  }
}
