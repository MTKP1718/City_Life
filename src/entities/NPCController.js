import * as THREE from 'three';
import { buildNPCCharacter, createNPCAppearance } from './NPCMeshBuilder.js';

const GREETING_LINES = [
  'Morning! Quiet day in Oakwood Suburbs.',
  'Hi neighbor! Great weather for a walk.',
  'Hello there! Just out with the family.',
  'Hey! Watch for traffic at the zebra crossings!',
  'Good to see you enjoying the neighborhood!'
];

/**
 * Pooled pedestrian controller supporting persistent household identities,
 * family walks & garden routines, zebra crossing + pedestrian signal compliance,
 * context-aware reactions (player sprint, vehicle horns, traffic, crowds),
 * velocity-coupled animations, and Stage 7 storyline hooks.
 */
export class NPCController {
  constructor(scene, collisionSystem, seedIndex = 0, fixedGender = null) {
    this.scene = scene;
    this.collisionSystem = collisionSystem;
    this.seedIndex = seedIndex;

    this.appearance = createNPCAppearance(
      seedIndex,
      fixedGender ? { gender: fixedGender } : {}
    );
    const rig = buildNPCCharacter(this.appearance);
    this.mesh = rig.root;
    this.visualPivot = rig.visualPivot;
    this.detailGroup = rig.detailGroup;
    this.proxyGroup = rig.proxyGroup;
    this.torsoGroup = rig.torsoGroup;
    this.torsoBaseY = rig.torsoBaseY;
    this.headGroup = rig.headGroup;
    this.leftArmPivot = rig.leftArmPivot;
    this.leftElbowPivot = rig.leftElbowPivot;
    this.rightArmPivot = rig.rightArmPivot;
    this.rightElbowPivot = rig.rightElbowPivot;
    this.leftLegPivot = rig.leftLegPivot;
    this.leftKneePivot = rig.leftKneePivot;
    this.rightLegPivot = rig.rightLegPivot;
    this.rightKneePivot = rig.rightKneePivot;
    this.materials = rig.materials;
    this._disposables = rig.disposables;

    this.mesh.visible = false;
    this.scene.add(this.mesh);

    // Stage 6/7 persistent household & AI metadata
    const personalities = ['friendly', 'cautious', 'busy'];
    this.profile = {
      npcId: `pool_${seedIndex}`,
      name: this.appearance.name,
      householdId: null,
      homeBuildingId: null,
      role: 'Resident',
      ageGroup: 'adult',
      personality: personalities[seedIndex % personalities.length],
      routineTag: 'neighborhood-stroll',
      alertness: 0.5 + (seedIndex % 4) * 0.12
    };
    this.resident = null;

    this.active = false;
    this.position = new THREE.Vector3();
    this.velocity = new THREE.Vector3();
    this.facingYaw = 0;
    this.radius = 0.34;
    this.height = 1.72 * this.appearance.heightScale;

    this.baseWalkSpeed = 1.32 + (seedIndex % 5) * 0.08;
    this.runSpeed = 3.35;
    this.moveSpeed = 0;
    this.animTime = (seedIndex * 1.7) % 10;
    this.idleTimer = 0;

    // Stage 8 NPC Health & Combat Reaction States
    // 'NORMAL' | 'ALERT' | 'DEFENSIVE' | 'FLEEING' | 'DEFEATED'
    this.maxHealth = 100;
    this.health = 100;
    this.combatState = 'NORMAL';
    this.allowCombatTarget = false;
    this._lastHitAttackId = -1;
    this.dangerTimer = 0;
    this.dangerSource = new THREE.Vector3();

    // Navigation & Activity State
    // 'walking' | 'standing' | 'looking' | 'waiting-crossing' | 'crossing' | 'running' |
    // 'approaching-bench' | 'sitting' | 'talking' | 'greeting' | 'evading' | 'garden' | 'returning-home' | 'follow-parent'
    this.state = 'walking';
    this.reactionState = 'calm'; // 'calm' | 'curious' | 'alert' | 'startled' | 'yielding'
    this.reactionTimer = 0;
    this.stateTimer = 0;
    this.currentNodeId = null;
    this.prevNodeId = null;
    this.targetNodeId = null;
    this.targetPos = new THREE.Vector3();
    this.crossingEndNodeId = null;
    this.crossingSignalType = 'ns-cross';
    this.assignedBench = null;
    this.talkPartner = null;
    this.activityCooldown = 0;

    this._steerDir = new THREE.Vector3();
    this._desiredDir = new THREE.Vector3();
    this._avoidVec = new THREE.Vector3();
    this._evadeVec = new THREE.Vector3();
    this._aiAccumulator = (seedIndex % 4) * 0.03;
    this._blockedTime = 0;
    this._lookHeadYaw = 0;
    this._lookHeadTarget = 0;
    this._gesturePhase = seedIndex * 0.9;
    this.isNearLod = true;
    this.missionManager = null;
    this.pinnedPostPos = null;

    this.interactable = {
      position: this.position,
      prompt: `Greet ${this.appearance.name}`,
      priority: -1,
      isEnabled: () => this.active && this.state !== 'crossing' && this.state !== 'running',
      onInteract: (player) => this.greetPlayer(player)
    };
    this.collisionSystem.registerInteractable(this.interactable);
  }

  setMissionContext(missionManager, pinnedPostPos = null) {
    this.missionManager = missionManager;
    this.pinnedPostPos = pinnedPostPos;
    const missionPrompt = missionManager?.getNpcPromptLabel(this);
    if (missionPrompt) {
      this.interactable.prompt = missionPrompt;
      this.interactable.priority = 2;
    } else {
      this.interactable.prompt = `Greet ${this.resident ? this.resident.fullName : this.appearance.name}`;
      this.interactable.priority = -1;
    }
  }

  /**
   * Binds a persistent household resident record to this pooled NPC instance,
   * updating visual materials, height scale, identity, and routine links.
   */
  bindResident(resident) {
    this.resident = resident;
    if (!resident) return;

    resident.spawnedNpc = this;
    const app = resident.appearance;
    this.appearance = app;
    this.profile.npcId = resident.npcId;
    this.profile.name = resident.fullName;
    this.profile.householdId = resident.householdId;
    this.profile.homeBuildingId = resident.homeBuildingId;
    this.profile.role = resident.role;
    this.profile.ageGroup = resident.ageGroup;
    this.profile.routineTag = resident.preferredActivity;

    this.interactable.prompt = `Greet ${resident.fullName}`;
    this.visualPivot.scale.setScalar(app.heightScale);
    this.height = 1.72 * app.heightScale;
    this.baseWalkSpeed = app.ageGroup === 'child' ? 1.48 : app.ageGroup === 'elder' ? 1.12 : 1.38 + (this.seedIndex % 4) * 0.06;

    if (this.materials) {
      this.materials.skinMat.color.set(app.skinColor);
      this.materials.headMat.color.set(app.skinColor);
      this.materials.hairMat.color.set(app.hairColor);
      this.materials.topMat.color.set(app.shirtColor);
      this.materials.bottomMat.color.set(app.pantsColor);
      this.materials.shoeMat.color.set(app.shoeColor);
    }
  }

  activate({ node, nextNode, position, yaw = 0, resident = null, initialState = 'walking' }) {
    this.active = true;
    this.health = this.maxHealth;
    this.combatState = 'NORMAL';
    this.dangerTimer = 0;
    this._lastHitAttackId = -1;
    if (resident) {
      this.bindResident(resident);
    }
    this.position.copy(position);
    this.velocity.set(0, 0, 0);
    this.moveSpeed = 0;
    this.facingYaw = yaw;
    this.state = initialState;
    this.reactionState = 'calm';
    this.reactionTimer = 0;
    this.stateTimer = initialState === 'garden' ? 8 + Math.random() * 6 : 0;
    this.currentNodeId = node.id;
    this.prevNodeId = node.id;
    this.targetNodeId = nextNode ? nextNode.id : node.id;
    this.targetPos.copy(nextNode ? nextNode.pos : node.pos);
    this.crossingEndNodeId = null;
    this.assignedBench = null;
    this.talkPartner = null;
    this.activityCooldown = 4 + (this.seedIndex % 5) * 1.4;
    this._blockedTime = 0;
    this._resetJoints();
    this.mesh.position.copy(this.position);
    this.visualPivot.rotation.y = this.facingYaw;
    this.mesh.visible = true;
  }

  deactivate() {
    if (this.resident) {
      this.resident.lastLocation.copy(this.position);
      this.resident.currentActivity = this.state;
      this.resident.destinationNodeId = this.targetNodeId || this.currentNodeId;
      this.resident.spawnedNpc = null;
      this.resident = null;
    }
    this.active = false;
    this.mesh.visible = false;
    this._releaseBench();
    this._endTalk();
    this.currentNodeId = null;
    this.targetNodeId = null;
    this.crossingEndNodeId = null;
  }

  _releaseBench() {
    if (this.assignedBench && this.assignedBench.occupiedBy === this) {
      this.assignedBench.occupiedBy = null;
    }
    this.assignedBench = null;
  }

  _endTalk() {
    if (this.talkPartner) {
      const partner = this.talkPartner;
      this.talkPartner = null;
      if (partner.talkPartner === this) {
        partner.talkPartner = null;
        if (partner.state === 'talking') {
          partner.state = 'walking';
          partner.stateTimer = 0;
        }
      }
    }
  }

  _resetJoints() {
    this.torsoGroup.position.set(0, this.torsoBaseY, 0);
    this.torsoGroup.rotation.set(0, 0, 0);
    this.visualPivot.position.set(0, 0, 0);
    this.headGroup.rotation.set(0, 0, 0);
    this.leftArmPivot.rotation.set(0, 0, 0);
    this.rightArmPivot.rotation.set(0, 0, 0);
    this.leftElbowPivot.rotation.set(0, 0, 0);
    this.rightElbowPivot.rotation.set(0, 0, 0);
    this.leftLegPivot.rotation.set(0, 0, 0);
    this.rightLegPivot.rotation.set(0, 0, 0);
    this.leftKneePivot.rotation.set(0, 0, 0);
    this.rightKneePivot.rotation.set(0, 0, 0);
  }

  greetPlayer(player) {
    if (!this.active) return null;
    this._releaseBench();
    this._endTalk();

    const dx = player.position.x - this.position.x;
    const dz = player.position.z - this.position.z;
    if (dx * dx + dz * dz > 0.01) {
      this.facingYaw = Math.atan2(dx, dz);
    }
    this.state = 'greeting';
    this.reactionState = 'curious';
    this.stateTimer = 2.6;
    this.velocity.set(0, 0, 0);
    this.moveSpeed = 0;

    if (this.missionManager?.tryHandleNpcInteraction(this, player)) {
      return null;
    }

    const who = this.resident ? `${this.resident.fullName} (${this.resident.addressLabel})` : this.appearance.name;
    const line = GREETING_LINES[(this.seedIndex + Math.floor(performance.now() * 0.001)) % GREETING_LINES.length];
    return `${who}: "${line}"`;
  }

  /**
   * Protects children, residential family members, and peaceful Oakwood civilians
   * from being targeted or damaged by player attacks.
   */
  isProtectedFromCombat() {
    if (this.profile.ageGroup === 'child' || this.profile.householdId) {
      return true;
    }
    return !this.allowCombatTarget;
  }

  receiveCombatDamage(amount, sourcePos, attackId = -1) {
    if (!this.active || this.combatState === 'DEFEATED') return { hit: false };
    if (this.isProtectedFromCombat()) {
      this.notifyDanger(sourcePos, 1.0);
      return { hit: false, protected: true };
    }
    if (attackId >= 0 && this._lastHitAttackId === attackId) {
      return { hit: false, duplicate: true };
    }
    if (attackId >= 0) this._lastHitAttackId = attackId;

    this.health = Math.max(0, this.health - Math.round(amount));
    if (this.health <= 0) {
      this.combatState = 'DEFEATED';
      return { hit: true, defeated: true };
    }
    this.combatState = this.health < 35 ? 'FLEEING' : 'DEFENSIVE';
    this.notifyDanger(sourcePos, 1.0);
    return { hit: true, defeated: false };
  }

  /**
   * Responds to nearby combat or weapon fire with varied, personality-based safety AI.
   * Children & family members prioritize moving toward safe home/park anchors.
   */
  notifyDanger(sourcePos, intensity = 0.75) {
    if (!this.active || this.combatState === 'DEFEATED' || !sourcePos) return;
    this._releaseBench();
    this._endTalk();
    this.dangerSource.copy(sourcePos);
    this.dangerTimer = 6.0 + (this.seedIndex % 4) * 0.85;

    const dx = this.position.x - sourcePos.x;
    const dz = this.position.z - sourcePos.z;
    const dist = Math.max(0.1, Math.hypot(dx, dz));
    const awayX = dx / dist;
    const awayZ = dz / dist;

    const isFamilyOrChild =
      this.profile.ageGroup === 'child' || Boolean(this.resident?.householdId);

    if (isFamilyOrChild) {
      this.combatState = 'FLEEING';
      this.reactionState = 'startled';
      this.reactionTimer = this.dangerTimer;

      // Steer toward safe home sidewalk if it lies away from danger, otherwise flee directly opposite
      const safeHome = this.resident?.homeSidewalkPos;
      if (safeHome) {
        const hx = safeHome.x - this.position.x;
        const hz = safeHome.z - this.position.z;
        const homeAwayDot = hx * awayX + hz * awayZ;
        if (homeAwayDot > 0.1 && safeHome.distanceTo(sourcePos) > 10.0) {
          this._evadeVec.set(hx, 0, hz).normalize();
        } else {
          this._evadeVec.set(awayX, 0, awayZ);
        }
      } else {
        this._evadeVec.set(awayX, 0, awayZ);
      }
      this.state = 'evading';
      this.stateTimer = Math.min(5.0, this.dangerTimer);
      return;
    }

    if (this.profile.personality === 'cautious' || dist < 9.0 || intensity >= 0.85) {
      this.combatState = 'FLEEING';
      this.reactionState = 'startled';
      this.reactionTimer = this.dangerTimer;
      this._evadeVec.set(awayX, 0, awayZ);
      this.state = 'evading';
      this.stateTimer = Math.min(4.2, this.dangerTimer);
    } else if (this.profile.personality === 'busy') {
      this.combatState = 'ALERT';
      this.reactionState = 'alert';
      this.reactionTimer = this.dangerTimer;
      const side = this.seedIndex % 2 === 0 ? 1 : -1;
      this._evadeVec.set(awayX * 0.7 - awayZ * 0.65 * side, 0, awayZ * 0.7 + awayX * 0.65 * side).normalize();
      this.state = 'evading';
      this.stateTimer = 3.2;
    } else {
      // Friendly civilians hold brief defensive / alert look before hurrying away
      this.combatState = dist < 13.0 ? 'DEFENSIVE' : 'ALERT';
      this.reactionState = 'alert';
      this.reactionTimer = 4.0;
      this.facingYaw = Math.atan2(-dx, -dz);
      this._evadeVec.set(awayX, 0, awayZ);
      this.state = 'looking';
      this.stateTimer = 1.25;
    }
  }

  /**
   * Triggers a context-aware reaction to horns, startled danger, or yielding.
   */
  setReaction(reactionType, sourcePos = null, duration = 2.4) {
    if (!this.active || this.state === 'sitting') return;
    this.reactionState = reactionType;
    this.reactionTimer = duration;

    if (sourcePos) {
      const dx = this.position.x - sourcePos.x;
      const dz = this.position.z - sourcePos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.05) {
        if (reactionType === 'startled') {
          this._evadeVec.set(dx / dist, 0, dz / dist);
          if (this.state === 'crossing') {
            this.state = 'running';
          } else {
            this.state = 'evading';
            this.stateTimer = Math.min(2.0, duration);
          }
        } else if (reactionType === 'alert') {
          this._lookHeadTarget = 0;
          const toSourceYaw = Math.atan2(-dx, -dz);
          this.facingYaw = THREE.MathUtils.lerp(this.facingYaw, toSourceYaw, 0.55);
          if (this.state === 'walking') {
            this.state = 'looking';
            this.stateTimer = Math.min(1.6, duration);
          } else if (this.state === 'crossing') {
            this.state = 'running';
          }
        }
      }
    }
  }

  startTalk(partner, duration = 6.5) {
    if (!this.active || !partner?.active) return;
    this._releaseBench();
    this.talkPartner = partner;
    this.state = 'talking';
    this.stateTimer = duration;
    this.activityCooldown = 14;
  }

  assignBench(bench) {
    if (!bench || bench.occupiedBy) return false;
    this._releaseBench();
    bench.occupiedBy = this;
    this.assignedBench = bench;
    this.state = 'approaching-bench';
    this.targetPos.set(bench.approachX, 0.12, bench.approachZ);
    this.activityCooldown = 18;
    return true;
  }

  update(dt, navSystem, playerPos, playerVel, distSqToPlayer, lodDistSq) {
    if (!this.active) return;

    const useDetail = distSqToPlayer <= lodDistSq;
    if (useDetail !== this.isNearLod) {
      this.isNearLod = useDetail;
      this.detailGroup.visible = useDetail;
      this.proxyGroup.visible = !useDetail;
    }

    if (this.reactionTimer > 0) {
      this.reactionTimer = Math.max(0, this.reactionTimer - dt);
      if (this.reactionTimer === 0) this.reactionState = 'calm';
    }
    if (this.dangerTimer > 0) {
      this.dangerTimer = Math.max(0, this.dangerTimer - dt);
      if (this.dangerTimer === 0 && this.combatState !== 'DEFEATED') {
        this.combatState = 'NORMAL';
      }
    }

    const aiInterval = distSqToPlayer > 34 * 34 ? 0.14 : 0.045;
    this._aiAccumulator += dt;
    this.activityCooldown = Math.max(0, this.activityCooldown - dt);

    if (this._aiAccumulator >= aiInterval) {
      const aiDt = this._aiAccumulator;
      this._aiAccumulator = 0;
      this._updateBehaviorAndSteering(aiDt, navSystem, playerPos, playerVel, distSqToPlayer);
    }

    this._advanceLocomotion(dt);
    this._updateAnimation(dt, distSqToPlayer);
  }

  _updateBehaviorAndSteering(dt, navSystem, playerPos, playerVel, distSqToPlayer) {
    // Keep pinned mission givers/targets stationed near their mission post
    if (
      this.pinnedPostPos &&
      this.state !== 'greeting' &&
      this.state !== 'talking' &&
      this.state !== 'evading'
    ) {
      const dxPost = this.pinnedPostPos.x - this.position.x;
      const dzPost = this.pinnedPostPos.z - this.position.z;
      const dPost = Math.hypot(dxPost, dzPost);
      if (dPost > 1.3) {
        this._desiredDir.set(dxPost / dPost, 0, dzPost / dPost);
        this._steerDir.copy(this._desiredDir);
        this.state = 'walking';
      } else {
        this._steerDir.set(0, 0, 0);
        this.state = 'standing';
        if (distSqToPlayer < 6.0 * 6.0) {
          this._desiredDir.set(playerPos.x - this.position.x, 0, playerPos.z - this.position.z).normalize();
          this._turnTowardDir(this._desiredDir, dt, 5.5);
        }
      }
      return;
    }

    // Check startling sprint approach from player
    if (distSqToPlayer < 5.2 * 5.2 && playerVel && this.state !== 'sitting' && this.state !== 'crossing') {
      const pSpeed = Math.hypot(playerVel.x, playerVel.z);
      if (pSpeed > 6.2) {
        const toNpcX = this.position.x - playerPos.x;
        const toNpcZ = this.position.z - playerPos.z;
        const dot = toNpcX * playerVel.x + toNpcZ * playerVel.z;
        if (dot > 1.5 && this.reactionState !== 'startled') {
          this.setReaction('startled', playerPos, 1.8);
        }
      }
    }

    if (this.state === 'evading') {
      this.stateTimer -= dt;
      this._computeAvoidance(playerPos, playerVel, navSystem, true);
      this._steerDir.copy(this._evadeVec).addScaledVector(this._avoidVec, 0.7);
      if (this._steerDir.lengthSq() > 1e-4) this._steerDir.normalize();
      if (this.stateTimer <= 0) {
        this.state = 'walking';
        this.targetPos.copy(navSystem.getNodePosition(this.targetNodeId, this.position));
      }
      return;
    }

    if (this.state === 'greeting') {
      this.stateTimer -= dt;
      const dx = playerPos.x - this.position.x;
      const dz = playerPos.z - this.position.z;
      this._desiredDir.set(dx, 0, dz);
      if (this._desiredDir.lengthSq() > 0.01) {
        this._desiredDir.normalize();
        this._turnTowardDir(this._desiredDir, dt, 8.0);
      }
      this._steerDir.set(0, 0, 0);
      if (this.stateTimer <= 0) {
        this.state = 'walking';
        this.targetPos.copy(navSystem.getNodePosition(this.targetNodeId, this.position));
      }
      return;
    }

    if (this.state === 'sitting') {
      this.stateTimer -= dt;
      this._steerDir.set(0, 0, 0);
      if (this.assignedBench) {
        this.position.x = THREE.MathUtils.lerp(this.position.x, this.assignedBench.x, 0.35);
        this.position.z = THREE.MathUtils.lerp(this.position.z, this.assignedBench.z, 0.35);
        this._turnTowardYaw(this.assignedBench.facingYaw, dt, 7.0);
      }
      if (Math.random() < 0.08) {
        this._lookHeadTarget = (Math.random() - 0.5) * 0.9;
      }
      if (this.stateTimer <= 0) {
        if (this.assignedBench) {
          this.position.set(this.assignedBench.approachX, 0.14, this.assignedBench.approachZ);
        }
        this._releaseBench();
        this.state = 'walking';
        this.activityCooldown = 14;
        this.targetPos.copy(navSystem.getNodePosition(this.targetNodeId, this.position));
      }
      return;
    }

    if (this.state === 'talking') {
      this.stateTimer -= dt;
      this._steerDir.set(0, 0, 0);
      if (this.talkPartner && this.talkPartner.active) {
        this._desiredDir.subVectors(this.talkPartner.position, this.position).setY(0);
        if (this._desiredDir.lengthSq() > 0.01) {
          this._desiredDir.normalize();
          this._turnTowardDir(this._desiredDir, dt, 6.5);
        }
      }
      if (this.stateTimer <= 0 || !this.talkPartner || !this.talkPartner.active) {
        this._endTalk();
        this.state = 'walking';
        this.targetPos.copy(navSystem.getNodePosition(this.targetNodeId, this.position));
      }
      return;
    }

    if (this.state === 'garden') {
      this.stateTimer -= dt;
      if (this.resident) {
        const gPos = this.resident.homeGardenPos;
        const distG = Math.hypot(gPos.x - this.position.x, gPos.z - this.position.z);
        if (distG > 0.8) {
          this._desiredDir.set(gPos.x - this.position.x, 0, gPos.z - this.position.z).normalize();
          this._computeAvoidance(playerPos, playerVel, navSystem, true);
          this._steerDir.copy(this._desiredDir).add(this._avoidVec).normalize();
        } else {
          this._steerDir.set(0, 0, 0);
          if (distSqToPlayer < 5.5 * 5.5) {
            this._desiredDir.set(playerPos.x - this.position.x, 0, playerPos.z - this.position.z).normalize();
            this._turnTowardDir(this._desiredDir, dt, 5.0);
          } else if (Math.random() < 0.06) {
            this._lookHeadTarget = (Math.random() - 0.5) * 1.0;
          }
        }
      }
      if (this.stateTimer <= 0) {
        const intent = navSystem.getResidentIntent(this.resident);
        if (intent !== 'garden') {
          this.state = 'walking';
          this.targetPos.copy(navSystem.getNodePosition(this.targetNodeId, this.position));
        } else {
          this.stateTimer = 8;
        }
      }
      return;
    }

    if (this.state === 'standing' || this.state === 'looking') {
      this.stateTimer -= dt;
      this._steerDir.set(0, 0, 0);
      // Glance toward nearby player (curious reaction)
      if (distSqToPlayer < 4.5 * 4.5) {
        this._desiredDir.set(playerPos.x - this.position.x, 0, playerPos.z - this.position.z).normalize();
        this._turnTowardDir(this._desiredDir, dt, 4.5);
        this.reactionState = 'curious';
        this._computeAvoidance(playerPos, playerVel, navSystem, true);
        if (this._avoidVec.lengthSq() > 0.12) {
          this.state = 'walking';
          this.stateTimer = 0;
        }
      } else if (this.state === 'looking' && Math.random() < 0.12) {
        this._lookHeadTarget = (Math.random() - 0.5) * 1.15;
      }
      if (this.stateTimer <= 0) {
        this._lookHeadTarget = 0;
        this.state = 'walking';
      }
      return;
    }

    // Waiting at zebra crossing for pedestrian signal + clear road
    if (this.state === 'waiting-crossing') {
      this.stateTimer -= dt;
      this._steerDir.set(0, 0, 0);
      const endPos = navSystem.getNodePosition(this.crossingEndNodeId, this.targetPos);
      this._desiredDir.subVectors(endPos, this.position).setY(0);
      if (this._desiredDir.lengthSq() > 0.01) {
        this._desiredDir.normalize();
        this._turnTowardDir(this._desiredDir, dt, 6.0);
      }
      this._lookHeadTarget = Math.sin(performance.now() * 0.0032 + this.seedIndex) * 0.65;

      const signalWalk = navSystem.isPedestrianSignalWalk(this.crossingSignalType);
      const roadClear = signalWalk && navSystem.isCrossingClear(this.position, endPos);

      if (roadClear) {
        this._lookHeadTarget = 0;
        this.state = 'crossing';
        this.targetNodeId = this.crossingEndNodeId;
        this.targetPos.copy(endPos);
      } else if (this.stateTimer <= 0) {
        // Re-route along sidewalk if waited full cycle without opportunity
        const alt = navSystem.pickNextWaypoint(this.currentNodeId, this.prevNodeId, false);
        this.crossingEndNodeId = null;
        this.state = 'walking';
        if (alt) {
          this.targetNodeId = alt.node.id;
          this.targetPos.copy(alt.node.pos);
        }
      }
      return;
    }

    if (this.state === 'approaching-bench' && this.assignedBench) {
      const distBench = Math.hypot(
        this.targetPos.x - this.position.x,
        this.targetPos.z - this.position.z
      );
      if (distBench < 0.45) {
        this.state = 'sitting';
        this.stateTimer = 7 + (this.seedIndex % 6) * 1.4;
        this.velocity.set(0, 0, 0);
        this.moveSpeed = 0;
        return;
      }
    }

    // Child staying accompanied by parent during family walks!
    if (
      this.state !== 'crossing' &&
      this.resident?.companionParentId &&
      navSystem.getResidentIntent(this.resident) === 'follow-parent'
    ) {
      const parentRes = navSystem.getParentResident(this.resident);
      const parentNpc = parentRes?.spawnedNpc;
      if (parentNpc && parentNpc.active && parentNpc.state !== 'crossing') {
        const pYaw = parentNpc.facingYaw;
        const sideX = Math.cos(pYaw) * 0.85;
        const sideZ = -Math.sin(pYaw) * 0.85;
        const followX = parentNpc.position.x + sideX;
        const followZ = parentNpc.position.z + sideZ;
        const distParent = Math.hypot(followX - this.position.x, followZ - this.position.z);
        if (distParent < 16.0) {
          if (distParent > 0.85) {
            this._desiredDir.set(followX - this.position.x, 0, followZ - this.position.z).normalize();
            this._computeAvoidance(playerPos, playerVel, navSystem, true);
            this._steerDir.copy(this._desiredDir).add(this._avoidVec).normalize();
            return;
          } else {
            this._steerDir.set(0, 0, 0);
            this._turnTowardYaw(parentNpc.facingYaw, dt, 6.0);
            return;
          }
        }
      }
    }

    // Active walking / returning-home / crossing / running navigation toward targetPos
    const dx = this.targetPos.x - this.position.x;
    const dz = this.targetPos.z - this.position.z;
    const distToTarget = Math.hypot(dx, dz);

    const arrivalRadius = this.state === 'crossing' ? 0.75 : 0.75;
    if (distToTarget < arrivalRadius && this.state !== 'approaching-bench') {
      const justArrivedId = this.targetNodeId;
      const oldPrev = this.currentNodeId;
      this.currentNodeId = justArrivedId;
      this.prevNodeId = oldPrev;

      if (this.state === 'crossing' || this.state === 'running') {
        this.crossingEndNodeId = null;
        this.state = 'walking';
      }

      // Check household schedule intent at node arrival
      const intent = navSystem.getResidentIntent(this.resident);
      if (
        this.resident &&
        (intent === 'return-home' || intent === 'stay-inside' || intent === 'garden') &&
        this.currentNodeId === this.resident.homeNodeId
      ) {
        if (intent === 'stay-inside') {
          this.resident.atHome = true;
          this.deactivate();
          return;
        }
        this.state = 'garden';
        this.stateTimer = 10 + Math.random() * 8;
        return;
      }

      if (this.activityCooldown <= 0 && Math.random() < 0.22) {
        const roll = Math.random();
        this.state = roll < 0.5 ? 'looking' : 'standing';
        this.stateTimer = 2.0 + Math.random() * 2.0;
        this.activityCooldown = 8 + Math.random() * 6;
      }

      // Bias waypoint selection toward home node when returning home in evening/night
      let preferredNodeId = null;
      if (
        this.resident &&
        (intent === 'return-home' || intent === 'stay-inside' || intent === 'garden')
      ) {
        preferredNodeId = this.resident.homeNodeId;
      }

      const choice = navSystem.pickNextWaypoint(
        this.currentNodeId,
        this.prevNodeId,
        true,
        preferredNodeId
      );
      if (choice) {
        if (choice.isCrossing) {
          this.state = 'waiting-crossing';
          this.stateTimer = 11.0;
          this.crossingEndNodeId = choice.node.id;
          this.crossingSignalType = choice.signalType || 'ns-cross';
          return;
        }
        this.targetNodeId = choice.node.id;
        this.targetPos.copy(choice.node.pos);
      }
    }

    this._desiredDir.set(dx, 0, dz);
    if (this._desiredDir.lengthSq() > 1e-4) {
      this._desiredDir.normalize();
    }

    const hazardUrgency = this._computeAvoidance(
      playerPos,
      playerVel,
      navSystem,
      this.state !== 'crossing'
    );

    if (this.state === 'crossing' && hazardUrgency > 0.65) {
      this.state = 'running';
    }

    this._steerDir.copy(this._desiredDir).add(this._avoidVec);
    if (this._steerDir.lengthSq() > 1e-4) {
      this._steerDir.normalize();
    } else {
      this._steerDir.copy(this._desiredDir);
    }

    // Subtle glance toward nearby approaching player
    if (distSqToPlayer < 4.5 * 4.5 && this.state === 'walking') {
      const toPlayerYaw = Math.atan2(playerPos.x - this.position.x, playerPos.z - this.position.z);
      let diff = toPlayerYaw - this.facingYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this._lookHeadTarget = THREE.MathUtils.clamp(diff, -0.75, 0.75);
    } else if (this.state === 'walking') {
      this._lookHeadTarget = 0;
    }

    if (this.moveSpeed < 0.22 && (this.state === 'walking' || this.state === 'approaching-bench')) {
      this._blockedTime += dt;
      if (this._blockedTime > 2.4) {
        this._blockedTime = 0;
        this._releaseBench();
        this.state = 'walking';
        const fallback = navSystem.pickNextWaypoint(this.currentNodeId, null, false);
        if (fallback) {
          this.targetNodeId = fallback.node.id;
          this.targetPos.copy(fallback.node.pos);
        }
      }
    } else {
      this._blockedTime = 0;
    }
  }

  _computeAvoidance(playerPos, playerVel, navSystem, avoidMovingCarStrongly) {
    this._avoidVec.set(0, 0, 0);
    let urgency = 0;

    // 1. Player personal space & path yield
    const pdx = this.position.x - playerPos.x;
    const pdz = this.position.z - playerPos.z;
    const pDistSq = pdx * pdx + pdz * pdz;
    const playerSafeR = 2.25;
    if (pDistSq < playerSafeR * playerSafeR && pDistSq > 1e-4) {
      const dist = Math.sqrt(pDistSq);
      const strength = ((playerSafeR - dist) / playerSafeR) * 1.75;
      const nx = pdx / dist;
      const nz = pdz / dist;
      const sideSign = this.seedIndex % 2 === 0 ? 1 : -1;
      const velDot = playerVel ? nx * playerVel.x + nz * playerVel.z : 0;
      const tangentBoost = velDot > 0.4 ? 1.0 : 0.45;
      this._avoidVec.x += (nx + -nz * sideSign * tangentBoost) * strength;
      this._avoidVec.z += (nz + nx * sideSign * tangentBoost) * strength;
      this.reactionState = 'yielding';
    }

    // 2. Peer pedestrian spacing (prevents sidewalk crowding overlap)
    const peers = navSystem.activeNPCs;
    for (let i = 0; i < peers.length; i++) {
      const other = peers[i];
      if (other === this || !other.active || other.state === 'sitting') continue;
      // Allow children walking beside their companion parent a closer comfort gap
      const isCompanion =
        this.resident?.companionParentId &&
        other.resident?.npcId === this.resident.companionParentId;
      const minGap = isCompanion ? 0.72 : 1.3;
      const odx = this.position.x - other.position.x;
      const odz = this.position.z - other.position.z;
      const dSq = odx * odx + odz * odz;
      if (dSq < minGap * minGap && dSq > 1e-4) {
        const d = Math.sqrt(dSq);
        const push = ((minGap - d) / minGap) * 1.15;
        this._avoidVec.x += (odx / d) * push;
        this._avoidVec.z += (odz / d) * push;
      }
    }

    // 3. Parked & moving vehicle avoidance
    const vehicles = this.collisionSystem.vehicles;
    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      const vdx = this.position.x - v.position.x;
      const vdz = this.position.z - v.position.z;
      const vDistSq = vdx * vdx + vdz * vdz;
      const isMoving = Math.abs(v.speed) > 0.45;
      const avoidRadius = isMoving ? 5.8 : v.collisionRadius + 1.15;

      if (vDistSq < avoidRadius * avoidRadius && vDistSq > 1e-4) {
        const d = Math.sqrt(vDistSq);
        const nx = vdx / d;
        const nz = vdz / d;
        if (isMoving) {
          urgency = Math.max(urgency, (avoidRadius - d) / avoidRadius);
          const carFwdX = Math.sin(v.yaw);
          const carFwdZ = Math.cos(v.yaw);
          const cross = nx * carFwdZ - nz * carFwdX;
          const sideSign = cross >= 0 ? 1 : -1;
          const weight = avoidMovingCarStrongly ? 2.7 : 1.35;
          this._avoidVec.x += (carFwdZ * sideSign + nx * 0.6) * weight;
          this._avoidVec.z += (-carFwdX * sideSign + nz * 0.6) * weight;
      } else {
        const push = ((avoidRadius - d) / avoidRadius) * 1.5;
        this._avoidVec.x += nx * push;
        this._avoidVec.z += nz * push;
      }
    }
  }

    // 4. Steer around active combat danger zones cleanly
    const dangerZones = navSystem.dangerZones || [];
    for (let i = 0; i < dangerZones.length; i++) {
      const dzZone = dangerZones[i];
      const ddx = this.position.x - dzZone.pos.x;
      const ddz = this.position.z - dzZone.pos.z;
      const dSq = ddx * ddx + ddz * ddz;
      const avoidR = dzZone.radius || 15.0;
      if (dSq < avoidR * avoidR && dSq > 1e-4) {
        const d = Math.sqrt(dSq);
        const push = ((avoidR - d) / avoidR) * 2.4;
        this._avoidVec.x += (ddx / d) * push;
        this._avoidVec.z += (ddz / d) * push;
        urgency = Math.max(urgency, 0.8);
      }
    }

    return urgency;
  }

  _turnTowardDir(dir, dt, rate = 7.5) {
    if (dir.lengthSq() < 1e-5) return;
    const targetYaw = Math.atan2(dir.x, dir.z);
    this._turnTowardYaw(targetYaw, dt, rate);
  }

  _turnTowardYaw(targetYaw, dt, rate = 7.5) {
    let delta = targetYaw - this.facingYaw;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    const blend = 1 - Math.exp(-rate * dt);
    this.facingYaw += delta * blend;
  }

  _advanceLocomotion(dt) {
    if (this.state === 'sitting') {
      this.velocity.set(0, 0, 0);
      this.moveSpeed = 0;
      const hipSitHeight = 0.815 * this.appearance.heightScale;
      const seatY = this.assignedBench ? this.assignedBench.seatY - hipSitHeight : 0.14;
      this.position.y = THREE.MathUtils.lerp(this.position.y, seatY, 1 - Math.exp(-14 * dt));
      this.mesh.position.copy(this.position);
      this.visualPivot.rotation.y = this.facingYaw;
      return;
    }

    const isMovingState =
      this.state === 'walking' ||
      this.state === 'crossing' ||
      this.state === 'running' ||
      this.state === 'evading' ||
      this.state === 'approaching-bench' ||
      (this.state === 'garden' && this._steerDir.lengthSq() > 0.01);

    const targetSpeed = isMovingState
      ? this.state === 'running' || this.state === 'evading'
        ? this.runSpeed
        : this.baseWalkSpeed
      : 0;

    const targetVx = this._steerDir.x * targetSpeed;
    const targetVz = this._steerDir.z * targetSpeed;
    const accelBlend = 1 - Math.exp(-(targetSpeed > 0 ? 9.5 : 12.0) * dt);

    this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, targetVx, accelBlend);
    this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, targetVz, accelBlend);

    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.z * dt;

    const prevY = this.position.y;
    const { supportY } = this.collisionSystem.resolvePlayer(
      this.position,
      this.radius,
      this.height,
      0.28,
      prevY
    );
    this.position.y = THREE.MathUtils.lerp(this.position.y, supportY, 1 - Math.exp(-18 * dt));
    if (this.position.y < 0) this.position.y = 0;

    this.moveSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (this.moveSpeed > 0.14) {
      this._turnTowardDir(
        new THREE.Vector3(this.velocity.x, 0, this.velocity.z),
        dt,
        this.state === 'running' || this.state === 'evading' ? 11.5 : 8.5
      );
    }

    this.mesh.position.copy(this.position);
    this.visualPivot.rotation.y = this.facingYaw;
  }

  _updateAnimation(dt, distSqToPlayer) {
    if (!this.isNearLod || distSqToPlayer > 44 * 44) {
      if (this.moveSpeed > 0.25) {
        this.animTime += dt * (this.moveSpeed / 1.4) * Math.PI * 2;
        this.visualPivot.position.y = Math.abs(Math.sin(this.animTime)) * 0.03;
      } else {
        this.visualPivot.position.y = 0;
      }
      return;
    }

    const smooth = 1 - Math.exp(-13 * dt);
    this._lookHeadYaw = THREE.MathUtils.lerp(this._lookHeadYaw, this._lookHeadTarget, 1 - Math.exp(-5 * dt));

    if (this.state === 'sitting') {
      this.idleTimer += dt * 1.8;
      const breath = Math.sin(this.idleTimer);
      this.leftLegPivot.rotation.x = THREE.MathUtils.lerp(this.leftLegPivot.rotation.x, -1.48, smooth);
      this.rightLegPivot.rotation.x = THREE.MathUtils.lerp(this.rightLegPivot.rotation.x, -1.48, smooth);
      this.leftKneePivot.rotation.x = THREE.MathUtils.lerp(this.leftKneePivot.rotation.x, 1.52, smooth);
      this.rightKneePivot.rotation.x = THREE.MathUtils.lerp(this.rightKneePivot.rotation.x, 1.52, smooth);

      this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, -0.42, smooth);
      this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, -0.42, smooth);
      this.leftElbowPivot.rotation.x = THREE.MathUtils.lerp(this.leftElbowPivot.rotation.x, -0.68, smooth);
      this.rightElbowPivot.rotation.x = THREE.MathUtils.lerp(this.rightElbowPivot.rotation.x, -0.68, smooth);
      this.leftArmPivot.rotation.z = THREE.MathUtils.lerp(this.leftArmPivot.rotation.z, -0.06, smooth);
      this.rightArmPivot.rotation.z = THREE.MathUtils.lerp(this.rightArmPivot.rotation.z, 0.06, smooth);

      this.torsoGroup.rotation.x = THREE.MathUtils.lerp(this.torsoGroup.rotation.x, -0.06 + breath * 0.015, smooth);
      this.torsoGroup.rotation.y = THREE.MathUtils.lerp(this.torsoGroup.rotation.y, 0, smooth);
      this.torsoGroup.position.y = THREE.MathUtils.lerp(this.torsoGroup.position.y, this.torsoBaseY, smooth);
      this.visualPivot.position.y = THREE.MathUtils.lerp(this.visualPivot.position.y, 0, smooth);
      this.headGroup.rotation.y = THREE.MathUtils.lerp(this.headGroup.rotation.y, this._lookHeadYaw, smooth);
      this.headGroup.rotation.x = THREE.MathUtils.lerp(this.headGroup.rotation.x, 0.04, smooth);
      return;
    }

    if (this.moveSpeed > 0.16) {
      const running = this.state === 'running' || this.state === 'evading' || this.moveSpeed > 2.3;
      const strideLength = (running ? 2.15 : 1.48) * this.appearance.heightScale;
      this.animTime += dt * (this.moveSpeed / strideLength) * Math.PI * 2;
      const phase = this.animTime;

      const speedRatio = THREE.MathUtils.clamp(
        this.moveSpeed / (running ? this.runSpeed : this.baseWalkSpeed),
        0.2,
        1.15
      );
      const hipAmp = (running ? 0.72 : 0.46) * speedRatio;
      const leftHip = Math.sin(phase) * hipAmp;
      const rightHip = Math.sin(phase + Math.PI) * hipAmp;
      const leftKnee = Math.max(0.05, Math.cos(phase - 0.35) * (running ? 0.88 : 0.48) * speedRatio);
      const rightKnee = Math.max(0.05, Math.cos(phase + Math.PI - 0.35) * (running ? 0.88 : 0.48) * speedRatio);

      const armAmp = (running ? 0.74 : 0.4) * speedRatio;
      const elbowBend = running ? -0.98 : -0.28;

      this.leftLegPivot.rotation.x = THREE.MathUtils.lerp(this.leftLegPivot.rotation.x, leftHip, smooth);
      this.rightLegPivot.rotation.x = THREE.MathUtils.lerp(this.rightLegPivot.rotation.x, rightHip, smooth);
      this.leftKneePivot.rotation.x = THREE.MathUtils.lerp(this.leftKneePivot.rotation.x, leftKnee, smooth);
      this.rightKneePivot.rotation.x = THREE.MathUtils.lerp(this.rightKneePivot.rotation.x, rightKnee, smooth);

      this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, -Math.sin(phase) * armAmp, smooth);
      this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, -Math.sin(phase + Math.PI) * armAmp, smooth);
      this.leftArmPivot.rotation.z = THREE.MathUtils.lerp(this.leftArmPivot.rotation.z, -0.07, smooth);
      this.rightArmPivot.rotation.z = THREE.MathUtils.lerp(this.rightArmPivot.rotation.z, 0.07, smooth);
      this.leftElbowPivot.rotation.x = THREE.MathUtils.lerp(this.leftElbowPivot.rotation.x, elbowBend, smooth);
      this.rightElbowPivot.rotation.x = THREE.MathUtils.lerp(this.rightElbowPivot.rotation.x, elbowBend, smooth);

      const lean = running ? 0.16 : 0.04;
      const bounce = Math.abs(Math.cos(phase)) * (running ? 0.055 : 0.022) * speedRatio;
      this.torsoGroup.rotation.x = THREE.MathUtils.lerp(this.torsoGroup.rotation.x, lean, smooth);
      this.torsoGroup.rotation.y = THREE.MathUtils.lerp(
        this.torsoGroup.rotation.y,
        Math.sin(phase) * (running ? 0.08 : 0.04),
        smooth
      );
      this.torsoGroup.position.y = THREE.MathUtils.lerp(this.torsoGroup.position.y, this.torsoBaseY, smooth);
      this.visualPivot.position.y = THREE.MathUtils.lerp(this.visualPivot.position.y, bounce, smooth);
      this.headGroup.rotation.y = THREE.MathUtils.lerp(this.headGroup.rotation.y, this._lookHeadYaw, smooth);
      this.headGroup.rotation.x = THREE.MathUtils.lerp(this.headGroup.rotation.x, -lean * 0.4, smooth);
      return;
    }

    this.idleTimer += dt * 2.1;
    this._gesturePhase += dt * 4.2;
    const breath = Math.sin(this.idleTimer);
    const relax = 1 - Math.exp(-9 * dt);

    this.leftLegPivot.rotation.x = THREE.MathUtils.lerp(this.leftLegPivot.rotation.x, 0, relax);
    this.rightLegPivot.rotation.x = THREE.MathUtils.lerp(this.rightLegPivot.rotation.x, 0, relax);
    this.leftKneePivot.rotation.x = THREE.MathUtils.lerp(this.leftKneePivot.rotation.x, 0, relax);
    this.rightKneePivot.rotation.x = THREE.MathUtils.lerp(this.rightKneePivot.rotation.x, 0, relax);
    this.visualPivot.position.y = THREE.MathUtils.lerp(this.visualPivot.position.y, 0, relax);
    this.torsoGroup.position.y = THREE.MathUtils.lerp(this.torsoGroup.position.y, this.torsoBaseY + breath * 0.006, relax);

    if (this.state === 'greeting') {
      const wave = Math.sin(this._gesturePhase * 1.9) * 0.25;
      this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, -1.65, relax);
      this.rightArmPivot.rotation.z = THREE.MathUtils.lerp(this.rightArmPivot.rotation.z, 0.35 + wave, relax);
      this.rightElbowPivot.rotation.x = THREE.MathUtils.lerp(this.rightElbowPivot.rotation.x, -0.75 + wave * 0.4, relax);
      this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, 0.04, relax);
      this.leftArmPivot.rotation.z = THREE.MathUtils.lerp(this.leftArmPivot.rotation.z, -0.07, relax);
      this.leftElbowPivot.rotation.x = THREE.MathUtils.lerp(this.leftElbowPivot.rotation.x, -0.15, relax);
      this.headGroup.rotation.x = THREE.MathUtils.lerp(this.headGroup.rotation.x, Math.sin(this._gesturePhase) * 0.08, relax);
      this.headGroup.rotation.y = THREE.MathUtils.lerp(this.headGroup.rotation.y, 0, relax);
    } else if (this.state === 'talking') {
      const g1 = Math.sin(this._gesturePhase);
      const g2 = Math.cos(this._gesturePhase * 0.75);
      this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, -0.45 + g1 * 0.18, relax);
      this.rightArmPivot.rotation.z = THREE.MathUtils.lerp(this.rightArmPivot.rotation.z, 0.14 + g2 * 0.08, relax);
      this.rightElbowPivot.rotation.x = THREE.MathUtils.lerp(this.rightElbowPivot.rotation.x, -0.95 + g1 * 0.25, relax);

      this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, -0.28 - g2 * 0.12, relax);
      this.leftArmPivot.rotation.z = THREE.MathUtils.lerp(this.leftArmPivot.rotation.z, -0.12, relax);
      this.leftElbowPivot.rotation.x = THREE.MathUtils.lerp(this.leftElbowPivot.rotation.x, -0.75 + g2 * 0.2, relax);

      this.torsoGroup.rotation.y = THREE.MathUtils.lerp(this.torsoGroup.rotation.y, g1 * 0.06, relax);
      this.headGroup.rotation.x = THREE.MathUtils.lerp(this.headGroup.rotation.x, Math.sin(this._gesturePhase * 0.8) * 0.09, relax);
      this.headGroup.rotation.y = THREE.MathUtils.lerp(this.headGroup.rotation.y, g2 * 0.14, relax);
    } else {
      this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, breath * 0.03, relax);
      this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, -breath * 0.03, relax);
      this.leftArmPivot.rotation.z = THREE.MathUtils.lerp(this.leftArmPivot.rotation.z, -0.07, relax);
      this.rightArmPivot.rotation.z = THREE.MathUtils.lerp(this.rightArmPivot.rotation.z, 0.07, relax);
      this.leftElbowPivot.rotation.x = THREE.MathUtils.lerp(this.leftElbowPivot.rotation.x, -0.14, relax);
      this.rightElbowPivot.rotation.x = THREE.MathUtils.lerp(this.rightElbowPivot.rotation.x, -0.14, relax);
      this.torsoGroup.rotation.x = THREE.MathUtils.lerp(this.torsoGroup.rotation.x, breath * 0.015, relax);
      this.torsoGroup.rotation.y = THREE.MathUtils.lerp(this.torsoGroup.rotation.y, 0, relax);
      this.headGroup.rotation.y = THREE.MathUtils.lerp(this.headGroup.rotation.y, this._lookHeadYaw, relax);
      this.headGroup.rotation.x = THREE.MathUtils.lerp(this.headGroup.rotation.x, 0, relax);
    }
  }

  dispose() {
    this.collisionSystem.interactables = this.collisionSystem.interactables.filter(
      (i) => i !== this.interactable
    );
    for (const d of this._disposables) {
      d?.dispose?.();
    }
    this._disposables.length = 0;
  }
}
