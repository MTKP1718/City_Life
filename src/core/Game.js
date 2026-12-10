import * as THREE from 'three';
import { Renderer } from './Renderer.js';
import { InputManager } from './InputManager.js';
import { CollisionSystem } from './CollisionSystem.js';
import { GraphicsManager } from './GraphicsManager.js';
import { CityBuilder } from '../world/CityBuilder.js';
import { PlayerController } from '../entities/PlayerController.js';
import { CameraController } from '../entities/CameraController.js';
import { HUD } from '../ui/HUD.js';
import { VehicleAudio } from '../audio/VehicleAudio.js';
import { MissionAudio } from '../audio/MissionAudio.js';
import { CombatAudio } from '../audio/CombatAudio.js';
import { MissionManager } from '../missions/MissionManager.js';
import { CombatManager } from '../combat/CombatManager.js';

/**
 * Coordinates initialization, game state (loading/playing/paused),
 * and the main animation loop with vehicles and building interiors.
 */
export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.state = 'loading';
    this.lastTime = performance.now();
    this.elapsedTime = 0;
    this.rafId = null;

    this.scene = new THREE.Scene();
    this.renderer = new Renderer(canvas);
    this.renderer.attachScene(this.scene);
    this.graphicsManager = new GraphicsManager(this.renderer);

    this.input = new InputManager(canvas);
    this.input.onPointerUnlock = () => this.pauseGame();
    this.collisionSystem = new CollisionSystem();

    this.cameraController = new CameraController(this.collisionSystem);
    this.renderer.attachCamera(this.cameraController.camera);
    this.vehicleAudio = new VehicleAudio();
    this.missionAudio = new MissionAudio();
    this.combatAudio = new CombatAudio();
    this.missionManager = null;
    this.combatManager = null;
    this.uiOverlay = 'none'; // 'none' | 'dialogue' | 'journal'

    this.hud = new HUD({
      onStartGame: () => this.startPlaying(),
      onResumeGame: () => this.resumeGame(),
      onPauseGame: () => this.pauseGame(),
      onResetPlayer: () => this.resetPlayer(),
      onSensitivityChange: (val) => this.cameraController.setSensitivity(val),
      onDistanceChange: (val) => this.cameraController.setTargetDistance(val),
      onVirtualMove: (x, y) => this.input.setVirtualMove(x, y),
      onVirtualSprint: (active) => this.input.setVirtualSprint(active),
      onVirtualJump: () => this.input.triggerAction('Space'),
      onVirtualInteract: () => this.input.triggerAction('KeyE'),
      onVirtualDrive: (key, active) => this.input.setVirtualDrive(key, active),
      onResetVirtualDrive: () => this.input.resetVirtualDrive(),
      onVirtualHorn: () => this.input.triggerAction('KeyH'),
      onVirtualAttack: (active) => this.input.setVirtualAttack(active),
      onVirtualAimToggle: () => this.input.toggleVirtualAim(),
      onVirtualDodge: () => this.input.triggerAction('Dodge'),
      onVirtualReload: () => this.input.triggerAction('Reload'),
      onVirtualCycleWeapon: () => this.input.triggerAction('CycleWeapon'),
      onToggleJournal: (force) => this.toggleJournal(force),
      onAcceptMission: (id) => {
        if (this.missionManager?.acceptMission(id)) {
          this.toggleJournal(false);
        }
      },
      onCancelMission: () => {
        this.missionManager?.cancelMission();
        if (this.uiOverlay === 'journal') {
          this.hud.renderJournal(this.missionManager.getHudState(this.player?.position));
        }
      },
      onDialogueContinue: () => this.missionManager?.advanceDialogue(),
      onDialogueAccept: () => this.missionManager?.acceptDialogueMission(),
      onDialogueDecline: () => this.missionManager?.declineDialogueMission(),
      onGraphicsPreset: (presetId) => {
        this.graphicsManager.applyPreset(presetId);
        this.hud.syncGraphicsUI(this.graphicsManager);
        this.hud.showToast(`Graphics preset set to ${presetId.toUpperCase()}`);
      },
      onGraphicsSetting: (key, value) => {
        this.graphicsManager.updateSetting(key, value);
        this.hud.syncGraphicsUI(this.graphicsManager);
      }
    }, this.input.inputMode);

    this.input.onInputModeChange = (mode) => this.hud.setInputMode(mode);
    this.input.attachTouchCameraElement(this.hud.touchCameraZone);

    this.player = null;
    this.cityBuilder = new CityBuilder(this.scene, this.collisionSystem, this.renderer.isMobile, {
      vehicleAudio: this.vehicleAudio,
      onImpact: (intensity) => this.vehicleAudio.playImpact(intensity),
      onHorn: (vehicleType, sourcePos) => {
        this.vehicleAudio.playHorn(vehicleType);
        this.cityBuilder.notifyHorn(sourcePos || this.player?.position);
      },
      onVehicleClearToast: (text) => this.hud.showToast(text)
    });
  }

  init() {
    this.cityBuilder.build((progress, label) => {
      this.hud.setLoadingProgress(progress, label);
    });

    this.player = new PlayerController(this.scene, this.collisionSystem, (feedback) => {
      this.hud.showToast(feedback);
    });

    this.combatManager = new CombatManager({
      scene: this.scene,
      collisionSystem: this.collisionSystem,
      combatAudio: this.combatAudio,
      onToast: (text, dur) => this.hud.showToast(text, dur),
      onHitFeedback: () => this.hud.triggerHitmarker()
    });
    this.player.attachCombatSystem(this.combatManager, this.cameraController);

    this.missionManager = new MissionManager({
      scene: this.scene,
      collisionSystem: this.collisionSystem,
      householdSystem: this.cityBuilder.householdSystem,
      missionAudio: this.missionAudio,
      onToast: (text, dur) => this.hud.showToast(text, dur),
      onDialogueChange: (dlgState) => {
        this.hud.renderDialogue(dlgState);
        if (dlgState) {
          this.uiOverlay = 'dialogue';
          this.input.setEnabled(false);
        } else if (this.uiOverlay === 'dialogue') {
          this.uiOverlay = 'none';
          if (this.state === 'playing') {
            this.input.setEnabled(true);
            this.input.requestPointerLock();
          }
        }
      },
      onMissionChange: () => {
        this.cityBuilder.pedestrianSystem?.refreshMissionRoles(this.player?.position);
        if (this.uiOverlay === 'journal') {
          this.hud.renderJournal(this.missionManager.getHudState(this.player?.position));
        }
      }
    });
    this.missionManager.initCatalog(this.cityBuilder.getMissionAnchors());
    this.cityBuilder.attachMissionManager(this.missionManager);
    this.combatManager.attachWorldSystems({
      pedestrianSystem: this.cityBuilder.pedestrianSystem,
      missionManager: this.missionManager
    });
    this.missionManager.attachCombatManager(this.combatManager);

    this.graphicsManager.attachTargets({
      scene: this.scene,
      camera: this.cameraController.camera,
      cityBuilder: this.cityBuilder
    });
    this.hud.syncGraphicsUI(this.graphicsManager);

    this.cameraController.snapToTarget(this.player.position);
    this.renderer.render(this.scene, this.cameraController.camera);
    this.hud.showStartReady();

    this.lastTime = performance.now();
    this._loop = this._loop.bind(this);
    this.rafId = requestAnimationFrame(this._loop);
  }

  startPlaying() {
    this.state = 'playing';
    this.vehicleAudio.unlock();
    this.vehicleAudio.setMuted(false);
    this.missionAudio.unlock();
    this.missionAudio.setMuted(false);
    this.combatAudio.unlock();
    this.combatAudio.setMuted(false);
    this.hud.showGameHUD();
    this.input.setEnabled(true);
    this.input.requestPointerLock();
    this.hud.showToast(
      'Storyline: "A NEW LIFE IN OAKWOOD" — Approach your neighbor at 104 Maple Ave [E] or press [J] for Missions!',
      5000
    );
  }

  toggleJournal(force) {
    if (this.state !== 'playing') return;
    if (this.uiOverlay === 'dialogue') return;
    const open = force !== undefined ? Boolean(force) : this.uiOverlay !== 'journal';
    if (open) {
      this.uiOverlay = 'journal';
      this.input.setEnabled(false);
      this.hud.setJournalVisible(true, this.missionManager?.getHudState(this.player?.position));
    } else {
      this.uiOverlay = 'none';
      this.hud.setJournalVisible(false);
      this.input.setEnabled(true);
      this.input.requestPointerLock();
    }
  }

  pauseGame() {
    if (this.state !== 'playing') return;
    if (this.uiOverlay === 'dialogue' || this.uiOverlay === 'journal') return;
    this.state = 'paused';
    this.vehicleAudio.updateDriving(null, false);
    this.missionAudio.setMuted(true);
    this.combatAudio.setMuted(true);
    this.input.setEnabled(false);
    this.hud.syncCameraDistance(this.cameraController.targetDistance);
    this.hud.syncGraphicsUI(this.graphicsManager);
    this.hud.setPaused(true);
  }

  resumeGame() {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    this.vehicleAudio.unlock();
    this.missionAudio.unlock();
    this.missionAudio.setMuted(false);
    this.combatAudio.unlock();
    this.combatAudio.setMuted(false);
    this.hud.setPaused(false);
    this.input.setEnabled(true);
    this.input.requestPointerLock();
  }

  resetPlayer() {
    if (!this.player) return;
    this.player.resetPosition();
    this.input.setInVehicleMode?.(Boolean(this.player.currentVehicle));
    this.input.setVirtualAim?.(false);
    this.cameraController.snapToTarget(this.player.position, 0, 0.28);
    this.resumeGame();
    this.hud.showToast('Player position reset to Maple Avenue.');
  }

  _loop(now) {
    this.rafId = requestAnimationFrame(this._loop);

    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;
    this.graphicsManager.sampleFrame(dt);

    if (this.input.consumePause()) {
      if (this.uiOverlay === 'dialogue') {
        this.missionManager?.declineDialogueMission();
      } else if (this.uiOverlay === 'journal') {
        this.toggleJournal(false);
      } else if (this.state === 'playing') {
        this.pauseGame();
      } else if (this.state === 'paused') {
        this.resumeGame();
      }
    }

    if (this.state === 'playing' && this.input.consumeJournal()) {
      this.toggleJournal();
    }

    if (this.uiOverlay === 'dialogue' && this.input.consumeDialogueNext()) {
      this.missionManager?.advanceDialogue();
    }

    if (this.state === 'playing' && this.player) {
      this.elapsedTime += dt;
      const wasInVehicle = Boolean(this.player.currentVehicle);
      this.input.setInVehicleMode?.(wasInVehicle);
      this.cityBuilder.update(dt, this.elapsedTime, this.input, this.player);
      this.player.update(dt, this.input, this.cameraController.yaw);
      const isInVehicle = Boolean(this.player.currentVehicle);
      this.input.setInVehicleMode?.(isInVehicle);
      if (wasInVehicle && !isInVehicle) {
        this.input.setVirtualAim?.(false);
      }
      this.combatManager?.update(
        dt,
        this.elapsedTime,
        this.player,
        this.cameraController.camera.position
      );
      this.missionManager?.update(dt, this.elapsedTime, this.player);
      this.cameraController.update(
        dt,
        this.input,
        this.player.position,
        this.player.currentVehicle,
        this.player.getCameraCombatState()
      );
      this.vehicleAudio.updateDriving(this.player.currentVehicle, true);
      this.hud.update(
        this.player,
        this.input,
        this.collisionSystem,
        this.cameraController.yaw,
        this.graphicsManager,
        this.cityBuilder.gameClock.formatTime(),
        this.cityBuilder.trafficSignals,
        this.missionManager
      );
    } else if (this.state === 'paused') {
      this.vehicleAudio.updateDriving(null, false);
      this.hud.updateGraphicsStats(this.graphicsManager);
    }

    this.renderer.render(this.scene, this.cameraController.camera);
  }

  dispose() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.combatAudio?.dispose();
    this.missionAudio?.dispose();
    this.missionManager?.dispose();
    this.vehicleAudio?.dispose();
    this.cityBuilder?.dispose();
    this.input.dispose();
    this.renderer.dispose();
  }
}
