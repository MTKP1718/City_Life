import * as THREE from 'three';
import { buildMissionCatalog } from './MissionCatalog.js';
import { MissionWorldVisuals } from '../entities/MissionWorldVisuals.js';

/**
 * Central Stage 7 Mission, Objective, Dialogue & Progression Manager.
 * Manages mission states (LOCKED / AVAILABLE / ACTIVE / COMPLETED / FAILED),
 * multi-step objectives, NPC givers, interactive dialogue sessions, rewards,
 * world beacons, and minimap markers.
 */
export class MissionManager {
  constructor({ scene, collisionSystem, householdSystem, missionAudio, onToast, onDialogueChange, onMissionChange }) {
    this.scene = scene;
    this.collisionSystem = collisionSystem;
    this.householdSystem = householdSystem;
    this.missionAudio = missionAudio;
    this.onToast = onToast || (() => {});
    this.onDialogueChange = onDialogueChange || (() => {});
    this.onMissionChange = onMissionChange || (() => {});

    this.visuals = new MissionWorldVisuals(scene);
    this.missions = [];
    this.missionMap = new Map();
    this.activeMissionId = null;
    this.activeObjectiveIndex = 0;
    this.timeRemaining = null;
    this.carriedItem = null;

    // Basic Player Progression (Stage 8 wallet / XP / unlocks foundation)
    this.progression = {
      money: 0,
      xp: 0,
      level: 1,
      nextLevelXp: 250,
      unlockedLocations: [],
      specialItems: [],
      completedIds: new Set()
    };

    // Active Interactive Dialogue State
    this.dialogue = null;
    this.anchors = null;
    this._marketKeeperResident = null;
    this.combatManager = null;
  }

  attachCombatManager(combatManager) {
    this.combatManager = combatManager;
    if (!combatManager || this.missionMap.has('m9_oakwood_training')) return;
    const h1 = this.anchors?.houses?.[1];
    const giverRes = this._resolveResidentRef(h1?.buildingId, 0, null);
    const parkCenter = this.anchors?.parkCenter || new THREE.Vector3(-14, 0.14, 24);
    const marketFront = this.anchors?.marketFront || new THREE.Vector3(-24, 0.14, -44);

    const stage8Missions = [
      {
        id: 'm9_oakwood_training',
        order: 9,
        name: 'OAKWOOD TRAINING DRILL',
        storyline: 'OAKWOOD SAFETY & COMBAT',
        description:
          'Pick up a Shock Baton or Pulse Pistol and test your combat skills against the Oakwood Park Sparring Bots.',
        status: 'AVAILABLE',
        failOnDefeat: true,
        giverNpcId: giverRes?.npcId || null,
        giverName: giverRes ? giverRes.fullName : 'Daniel Carter',
        giverAddress: giverRes ? giverRes.addressLabel : '104 MAPLE AVE',
        introLines: [
          'Oakwood Community Safety installed training bots in the south park to help residents practice defense.',
          'Grab a Shock Baton near Maple Ave or a Pulse Pistol by the park and neutralize the training bots!'
        ],
        completeLines: ['Clean strikes and crisp dodging! You are ready for park patrol drills.'],
        objectives: [
          {
            id: 'm9_obj1',
            type: 'reach',
            label: 'Report to the Oakwood Park Training Pad',
            destinationLabel: 'OAKWOOD PARK TRAINING',
            targetPos: parkCenter.clone(),
            radius: 5.5
          },
          {
            id: 'm9_obj2',
            type: 'defeat-targets',
            label: 'Defeat the 2 Training Drones at Oakwood Park',
            destinationLabel: 'OAKWOOD PARK',
            targetPos: parkCenter.clone(),
            targetIds: ['bot_mission_1', 'bot_mission_2'],
            radius: 14
          },
          {
            id: 'm9_obj3',
            type: 'reach-safe',
            label: 'Return to the safe Oakwood Gazebo plaza',
            destinationLabel: 'OAKWOOD GAZEBO',
            targetPos: parkCenter.clone(),
            radius: 4.5
          }
        ],
        reward: {
          money: 500,
          xp: 400,
          unlocksLocation: 'Oakwood Training Pad',
          specialItem: 'Safety Responder Badge'
        },
        unlocksMission: 'm10_park_defense'
      },
      {
        id: 'm10_park_defense',
        order: 10,
        name: 'DEFEND OAKWOOD PARK',
        storyline: 'OAKWOOD SAFETY & COMBAT',
        description:
          'Protect Nora Vance near Oakwood Market, hold the designated defense perimeter, and reach safety.',
        status: 'LOCKED',
        failOnDefeat: true,
        timeLimitSeconds: 180,
        giverNpcId: this._marketKeeperResident?.npcId || null,
        giverName: this._marketKeeperResident?.fullName || 'Nora Vance',
        giverAddress: 'OAKWOOD MARKET',
        introLines: [
          'One of the automated security bots near the market corner is malfunctioning!',
          'Defeat the rogue bots, hold the perimeter for 8 seconds, and clear the plaza!'
        ],
        completeLines: ['Oakwood Corner Market is safe again! Great work out there.'],
        objectives: [
          {
            id: 'm10_obj1',
            type: 'protect-npc',
            label: 'Protect Nora Vance & clear the Rogue Market Bot',
            destinationLabel: 'OAKWOOD MARKET',
            targetPos: marketFront.clone(),
            targetNpcId: this._marketKeeperResident?.npcId || null,
            targetIds: ['bot_market_guard'],
            radius: 14
          },
          {
            id: 'm10_obj2',
            type: 'defend-location',
            label: 'Hold the designated perimeter at Oakwood Park (8s)',
            destinationLabel: 'OAKWOOD PARK PERIMETER',
            targetPos: parkCenter.clone(),
            holdSeconds: 8,
            holdProgress: 0,
            radius: 6.5
          },
          {
            id: 'm10_obj3',
            type: 'reach-safe',
            label: 'Reach the safe zone at 104 Maple Ave',
            destinationLabel: '104 MAPLE AVE',
            targetPos: h1?.sidewalkPos?.clone() || new THREE.Vector3(0, 0.14, 7.1),
            radius: 4.5
          }
        ],
        reward: {
          money: 800,
          xp: 650,
          unlocksLocation: null,
          specialItem: 'Oakwood Defender Commendation'
        },
        unlocksMission: null
      }
    ];

    for (const m of stage8Missions) {
      this.missions.push(m);
      this.missionMap.set(m.id, m);
    }
    this.onMissionChange(this.getHudState());
  }

  /**
   * Initializes storyline catalog against actual world homes, shopkeeper & landmarks.
   */
  initCatalog(anchors) {
    this.anchors = anchors;
    this._marketKeeperResident = anchors.marketKeeperResident || null;
    const rawMissions = buildMissionCatalog(anchors);

    this.missions = rawMissions.map((def, idx) => {
      const giverRes = this._resolveResidentRef(def.giverHouseId, def.giverResidentIndex, def.giverNpcId);
      const resolvedObjectives = def.objectives.map((obj) => ({
        ...obj,
        targetNpcId:
          obj.targetNpcId ||
          this._resolveResidentRef(obj.targetHouseId, obj.targetResidentIndex, null)?.npcId ||
          null,
        completed: false
      }));

      return {
        ...def,
        status: idx === 0 ? 'AVAILABLE' : 'LOCKED',
        giverNpcId: giverRes ? giverRes.npcId : null,
        giverName: giverRes ? giverRes.fullName : 'Oakwood Resident',
        giverAddress: giverRes ? giverRes.addressLabel : 'OAKWOOD',
        objectives: resolvedObjectives
      };
    });

    this.missionMap.clear();
    for (const m of this.missions) {
      this.missionMap.set(m.id, m);
    }
  }

  _resolveResidentRef(houseId, memberIndex = 0, explicitNpcId = null) {
    if (explicitNpcId) {
      if (this._marketKeeperResident && this._marketKeeperResident.npcId === explicitNpcId) {
        return this._marketKeeperResident;
      }
      const exact = this.householdSystem.residentMap.get(explicitNpcId);
      if (exact) return exact;
    }
    if (!houseId) return null;
    const hh = this.householdSystem.households.find((h) => h.homeBuildingId === houseId);
    if (!hh || hh.members.length === 0) return null;
    return hh.members[Math.min(memberIndex, hh.members.length - 1)];
  }

  getActiveMission() {
    return this.activeMissionId ? this.missionMap.get(this.activeMissionId) || null : null;
  }

  getCurrentObjective() {
    const active = this.getActiveMission();
    if (!active) return null;
    return active.objectives[this.activeObjectiveIndex] || null;
  }

  getAvailableMissions() {
    return this.missions.filter((m) => m.status === 'AVAILABLE' || m.status === 'FAILED');
  }

  getCompletedMissions() {
    return this.missions.filter((m) => m.status === 'COMPLETED');
  }

  /**
   * Returns resident IDs that must remain visibly stationed near their mission post
   * so players never miss an active giver or recipient NPC.
   */
  getPinnedMissionRoles() {
    const pinned = new Map();
    if (this._marketKeeperResident) {
      pinned.set(this._marketKeeperResident.npcId, {
        npcId: this._marketKeeperResident.npcId,
        pos: this.anchors.keeperPos,
        role: 'keeper'
      });
    }

    const active = this.getActiveMission();
    if (active) {
      const obj = this.getCurrentObjective();
      if (obj?.targetNpcId) {
        const res = this._resolveResidentRef(null, 0, obj.targetNpcId);
        if (res) {
          pinned.set(res.npcId, {
            npcId: res.npcId,
            pos: obj.targetPos || res.homeSidewalkPos,
            role: 'objective'
          });
        }
      }
    } else {
      for (const m of this.getAvailableMissions()) {
        if (m.giverNpcId) {
          const res = this._resolveResidentRef(null, 0, m.giverNpcId);
          if (res) {
            pinned.set(res.npcId, {
              npcId: res.npcId,
              pos: res.homeSidewalkPos,
              role: 'giver'
            });
          }
        }
      }
    }
    return pinned;
  }

  /**
   * Starts a mission by ID, guarding against duplicate activation or invalid states.
   */
  acceptMission(missionId) {
    if (this.activeMissionId) return false;
    const mission = this.missionMap.get(missionId);
    if (!mission) return false;
    if (mission.status !== 'AVAILABLE' && mission.status !== 'FAILED') return false;

    for (const o of mission.objectives) {
      o.completed = false;
      if (o.holdProgress !== undefined) o.holdProgress = 0;
    }
    mission.status = 'ACTIVE';
    this.activeMissionId = mission.id;
    this.activeObjectiveIndex = 0;
    this.carriedItem = null;
    this.timeRemaining = mission.timeLimitSeconds || null;
    this._activateCombatTargetsForObjective(mission.objectives[0]);

    this.missionAudio?.playAccept();
    this.onToast(`Mission Started: ${mission.name}`, 3600);
    this.onMissionChange(this.getHudState());
    return true;
  }

  cancelMission() {
    const active = this.getActiveMission();
    if (!active) return false;
    active.status = 'AVAILABLE';
    for (const o of active.objectives) o.completed = false;
    this.activeMissionId = null;
    this.activeObjectiveIndex = 0;
    this.timeRemaining = null;
    this.carriedItem = null;
    this.onToast(`Mission Cancelled: ${active.name}`, 3000);
    this.onMissionChange(this.getHudState());
    return true;
  }

  failMission(reason = 'Time ran out!') {
    const active = this.getActiveMission();
    if (!active) return false;
    active.status = 'FAILED';
    this.activeMissionId = null;
    this.activeObjectiveIndex = 0;
    this.timeRemaining = null;
    this.carriedItem = null;
    this.missionAudio?.playFail();
    this.onToast(`Mission Failed: ${active.name} — ${reason}`, 4200);
    this.onMissionChange(this.getHudState());
    return true;
  }

  _advanceObjective() {
    const active = this.getActiveMission();
    if (!active) return;

    const current = active.objectives[this.activeObjectiveIndex];
    if (current) current.completed = true;

    if (this.activeObjectiveIndex + 1 < active.objectives.length) {
      this.activeObjectiveIndex += 1;
      const nextObj = active.objectives[this.activeObjectiveIndex];
      this._activateCombatTargetsForObjective(nextObj);
      this.missionAudio?.playObjectiveUpdate();
      this.onToast(`Objective Updated: ${nextObj.label}`, 3400);
      this.onMissionChange(this.getHudState());
    } else {
      this._completeActiveMission();
    }
  }

  _activateCombatTargetsForObjective(obj) {
    if (obj?.targetIds && this.combatManager) {
      this.combatManager.activateMissionTargets(obj.targetIds);
    }
  }

  _completeActiveMission() {
    const active = this.getActiveMission();
    if (!active) return;

    active.status = 'COMPLETED';
    this.activeMissionId = null;
    this.activeObjectiveIndex = 0;
    this.timeRemaining = null;
    this.carriedItem = null;

    // Prevent duplicate rewards if already recorded
    let rewardText = '';
    if (!this.progression.completedIds.has(active.id)) {
      this.progression.completedIds.add(active.id);
      const rw = active.reward || {};
      if (rw.money) this.progression.money += rw.money;
      if (rw.xp) {
        this.progression.xp += rw.xp;
        while (this.progression.xp >= this.progression.nextLevelXp) {
          this.progression.level += 1;
          this.progression.nextLevelXp += 250 * this.progression.level;
        }
      }
      if (rw.unlocksLocation && !this.progression.unlockedLocations.includes(rw.unlocksLocation)) {
        this.progression.unlockedLocations.push(rw.unlocksLocation);
      }
      if (rw.specialItem && !this.progression.specialItems.includes(rw.specialItem)) {
        this.progression.specialItems.push(rw.specialItem);
      }
      rewardText = `+$${rw.money || 0} · +${rw.xp || 0} XP${rw.specialItem ? ` · Item: ${rw.specialItem}` : ''}`;
    }

    if (active.unlocksMission) {
      const unlocked = this.missionMap.get(active.unlocksMission);
      if (unlocked && unlocked.status === 'LOCKED') {
        unlocked.status = 'AVAILABLE';
      }
    }

    this.missionAudio?.playComplete();
    this.onToast(`Mission Complete: ${active.name}! (${rewardText})`, 5200);
    this.onMissionChange(this.getHudState());
  }

  /**
   * Handles NPC interaction prompt/dialogue when player presses [E] near an NPC.
   * Returns true if interactive mission dialogue handled the interaction.
   */
  tryHandleNpcInteraction(npcController) {
    const npcId = npcController?.profile?.npcId;
    if (!npcId) return false;

    const active = this.getActiveMission();
    const obj = this.getCurrentObjective();

    // 1. Active mission objective targeting this NPC (talk / deliver / help-resident)
    if (
      active &&
      obj &&
      (obj.type === 'talk' || obj.type === 'deliver' || obj.type === 'help-resident') &&
      obj.targetNpcId === npcId
    ) {
      const isFinalStep = this.activeObjectiveIndex + 1 >= active.objectives.length;
      const lines = obj.dialogueReply?.length
        ? obj.dialogueReply
        : isFinalStep
          ? active.completeLines
          : ['Thank you!'];

      this._openDialogue({
        speakerName: npcController.profile.name,
        speakerRole: `${npcController.profile.role} · ${npcController.resident?.addressLabel || 'OAKWOOD'}`,
        appearance: npcController.appearance,
        lines,
        mode: isFinalStep ? 'complete' : 'progress',
        missionId: active.id,
        npc: npcController
      });
      return true;
    }

    // 2. Available / Failed mission offered by this NPC (only when no mission is currently active)
    if (!active) {
      const offer = this.missions.find(
        (m) => (m.status === 'AVAILABLE' || m.status === 'FAILED') && m.giverNpcId === npcId
      );
      if (offer) {
        this.missionAudio?.playIntro();
        this._openDialogue({
          speakerName: npcController.profile.name,
          speakerRole: `Mission: ${offer.name}`,
          appearance: npcController.appearance,
          lines: offer.introLines,
          mode: 'offer',
          missionId: offer.id,
          npc: npcController
        });
        return true;
      }
    }

    // 3. Completed-mission recognition dialogue
    const pastCompleted = this.missions.find(
      (m) =>
        m.status === 'COMPLETED' &&
        (m.giverNpcId === npcId || m.objectives.some((o) => o.targetNpcId === npcId))
    );
    if (pastCompleted) {
      this._openDialogue({
        speakerName: npcController.profile.name,
        speakerRole: `${npcController.resident?.addressLabel || 'OAKWOOD NEIGHBOR'}`,
        appearance: npcController.appearance,
        lines: [
          `Thanks again for helping with "${pastCompleted.name}"! Oakwood feels brighter already.`
        ],
        mode: 'chat',
        missionId: pastCompleted.id,
        npc: npcController
      });
      return true;
    }

    return false;
  }

  /**
   * Returns contextual interaction prompt override for NPCs (e.g. "[!] Talk", "Deliver").
   */
  getNpcPromptLabel(npcController) {
    const npcId = npcController?.profile?.npcId;
    if (!npcId) return null;
    const active = this.getActiveMission();
    const obj = this.getCurrentObjective();

    if (active && obj && obj.targetNpcId === npcId) {
      if (obj.type === 'deliver') return `Deliver to ${npcController.profile.name}`;
      if (obj.type === 'help-resident') return `Help ${npcController.profile.name}`;
      if (obj.type === 'talk') return `Talk to ${npcController.profile.name}`;
    }
    if (!active) {
      const offer = this.missions.find(
        (m) => (m.status === 'AVAILABLE' || m.status === 'FAILED') && m.giverNpcId === npcId
      );
      if (offer) {
        return `Mission: ${offer.name} (${npcController.profile.name})`;
      }
    }
    return null;
  }

  _openDialogue(session) {
    this.dialogue = {
      ...session,
      lineIndex: 0
    };
    this.onDialogueChange(this.getDialogueState());
  }

  getDialogueState() {
    if (!this.dialogue) return null;
    const d = this.dialogue;
    const isLast = d.lineIndex >= d.lines.length - 1;
    return {
      speakerName: d.speakerName,
      speakerRole: d.speakerRole,
      appearance: d.appearance,
      text: d.lines[d.lineIndex],
      lineIndex: d.lineIndex,
      totalLines: d.lines.length,
      isLast,
      mode: d.mode,
      missionId: d.missionId
    };
  }

  advanceDialogue() {
    if (!this.dialogue) return;
    if (this.dialogue.lineIndex < this.dialogue.lines.length - 1) {
      this.dialogue.lineIndex += 1;
      this.missionAudio?.playDialogueBlip();
      this.onDialogueChange(this.getDialogueState());
      return;
    }

    const mode = this.dialogue.mode;
    const missionId = this.dialogue.missionId;
    if (mode === 'offer') {
      // Offer prompt stays open on last line until player clicks Accept or Decline
      return;
    }

    this.dialogue = null;
    this.onDialogueChange(null);

    if (mode === 'progress' || mode === 'complete') {
      if (this.activeMissionId === missionId) {
        this._advanceObjective();
      }
    }
  }

  acceptDialogueMission() {
    if (!this.dialogue || this.dialogue.mode !== 'offer') return false;
    const missionId = this.dialogue.missionId;
    this.dialogue = null;
    this.onDialogueChange(null);
    return this.acceptMission(missionId);
  }

  declineDialogueMission() {
    if (!this.dialogue) return;
    this.dialogue = null;
    this.onDialogueChange(null);
  }

  update(dt, elapsedSec, player) {
    const active = this.getActiveMission();
    const obj = this.getCurrentObjective();

    // Update optional timed failure condition
    if (active && this.timeRemaining !== null) {
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);
      if (this.timeRemaining <= 0) {
        this.failMission('Delivery deadline expired!');
      }
    }

    // Fail combat mission if player is defeated
    if (active?.failOnDefeat && player?.combatAction === 'defeated') {
      this.failMission('You were knocked out during the drill!');
      return;
    }

    // Automatic objective completion checks based on real player/world state
    if (active && obj && player) {
      if (obj.type === 'enter-vehicle') {
        if (player.currentVehicle) {
          this._advanceObjective();
        }
      } else if (obj.type === 'defeat-targets') {
        if (this.combatManager?.areTargetsDefeated(obj.targetIds)) {
          this._advanceObjective();
        }
      } else if (obj.type === 'protect-npc') {
        const res = obj.targetNpcId ? this._resolveResidentRef(null, 0, obj.targetNpcId) : null;
        if (res?.spawnedNpc && res.spawnedNpc.combatState === 'DEFEATED') {
          this.failMission('Protected resident was harmed!');
        } else if (this.combatManager?.areTargetsDefeated(obj.targetIds)) {
          this._advanceObjective();
        }
      } else if (obj.type === 'defend-location') {
        const dZone = obj.targetPos
          ? Math.hypot(player.position.x - obj.targetPos.x, player.position.z - obj.targetPos.z)
          : 0;
        if (dZone <= (obj.radius || 6.5)) {
          obj.holdProgress = (obj.holdProgress || 0) + dt;
          if (obj.holdProgress >= (obj.holdSeconds || 8)) {
            this._advanceObjective();
          }
        }
      } else if (obj.type === 'visit-building') {
        const zoneMatch = obj.targetZone && player.currentZone === obj.targetZone;
        const posMatch =
          obj.targetPos &&
          Math.hypot(player.position.x - obj.targetPos.x, player.position.z - obj.targetPos.z) <=
            (obj.radius || 3.2);
        if (zoneMatch || posMatch) {
          this._advanceObjective();
        }
      } else if (obj.type === 'reach' || obj.type === 'travel' || obj.type === 'reach-safe') {
        const zoneMatch = obj.targetZone && player.currentZone === obj.targetZone;
        const posMatch =
          obj.targetPos &&
          Math.hypot(player.position.x - obj.targetPos.x, player.position.z - obj.targetPos.z) <=
            (obj.radius || 4.0);
        if (zoneMatch || posMatch) {
          this._advanceObjective();
        }
      } else if (obj.type === 'pickup' || obj.type === 'find-item') {
        if (
          obj.targetPos &&
          Math.hypot(player.position.x - obj.targetPos.x, player.position.z - obj.targetPos.z) <=
            (obj.radius || 3.0)
        ) {
          this.carriedItem = obj.itemLabel || 'Mission Item';
          this.onToast(`Picked up: ${this.carriedItem}`, 2800);
          this._advanceObjective();
        }
      } else if (obj.type === 'deliver' && !obj.targetNpcId && obj.targetPos) {
        if (
          Math.hypot(player.position.x - obj.targetPos.x, player.position.z - obj.targetPos.z) <=
          (obj.radius || 4.2)
        ) {
          this._advanceObjective();
        }
      }
    }

    // Update 3D world markers & pickup parcel mesh
    let availablePos = null;
    let activePos = null;
    let pickupPos = null;
    let activeOverNpc = false;

    const currentActive = this.getActiveMission();
    const currentObj = this.getCurrentObjective();

    if (currentActive && currentObj) {
      if (currentObj.targetNpcId) {
        const res = this._resolveResidentRef(null, 0, currentObj.targetNpcId);
        activePos = res?.spawnedNpc?.active ? res.spawnedNpc.position : currentObj.targetPos || res?.homeSidewalkPos;
        activeOverNpc = true;
      } else if (currentObj.targetPos) {
        activePos = currentObj.targetPos;
      }
      if (currentObj.type === 'pickup' || currentObj.type === 'find-item') {
        pickupPos = currentObj.targetPos;
      }
    } else {
      const nextAvailable = this.getAvailableMissions()[0];
      if (nextAvailable?.giverNpcId) {
        const res = this._resolveResidentRef(null, 0, nextAvailable.giverNpcId);
        availablePos = res?.spawnedNpc?.active ? res.spawnedNpc.position : res?.homeSidewalkPos || null;
      }
    }

    this.visuals.update(elapsedSec, {
      availablePos,
      activePos,
      pickupPos,
      activeOverNpc
    });
  }

  getMinimapMarkers() {
    const markers = [];
    const active = this.getActiveMission();
    const obj = this.getCurrentObjective();

    if (active && obj) {
      let pos = obj.targetPos;
      if (obj.targetNpcId) {
        const res = this._resolveResidentRef(null, 0, obj.targetNpcId);
        if (res?.spawnedNpc?.active) pos = res.spawnedNpc.position;
        else if (res?.homeSidewalkPos) pos = res.homeSidewalkPos;
      }
      if (pos) {
        markers.push({ type: 'active', x: pos.x, z: pos.z });
      }
    } else {
      for (const m of this.getAvailableMissions()) {
        const res = this._resolveResidentRef(null, 0, m.giverNpcId);
        const pos = res?.spawnedNpc?.active ? res.spawnedNpc.position : res?.homeSidewalkPos;
        if (pos) {
          markers.push({ type: 'available', x: pos.x, z: pos.z });
        }
      }
    }
    return markers;
  }

  getHudState(playerPos = null) {
    const active = this.getActiveMission();
    const obj = this.getCurrentObjective();
    const available = this.getAvailableMissions();
    const completed = this.getCompletedMissions();

    let distMeters = null;
    if (playerPos) {
      let target = obj?.targetPos;
      if (!active && available[0]?.giverNpcId) {
        const res = this._resolveResidentRef(null, 0, available[0].giverNpcId);
        target = res?.spawnedNpc?.active ? res.spawnedNpc.position : res?.homeSidewalkPos;
      }
      if (target) {
        distMeters = Math.round(Math.hypot(target.x - playerPos.x, target.z - playerPos.z));
      }
    }

    return {
      storyline: 'A NEW LIFE IN OAKWOOD',
      activeMission: active,
      currentObjective: obj,
      objectiveIndex: this.activeObjectiveIndex,
      objectiveCount: active ? active.objectives.length : 0,
      timeRemaining: this.timeRemaining,
      carriedItem: this.carriedItem,
      distMeters,
      nextAvailable: available[0] || null,
      missions: this.missions,
      progression: {
        money: this.progression.money,
        xp: this.progression.xp,
        level: this.progression.level,
        nextLevelXp: this.progression.nextLevelXp,
        specialItems: [...this.progression.specialItems],
        unlockedLocations: [...this.progression.unlockedLocations],
        completedCount: completed.length,
        totalCount: this.missions.length
      }
    };
  }

  dispose() {
    this.visuals.dispose();
  }
}
