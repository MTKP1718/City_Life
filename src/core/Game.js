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
      onImpact: (intensity) => this.vehicleAudio.playImpact(intensity),
      onHorn: (vehicleType) => this.vehicleAudio.playHorn(vehicleType)
    });
  }

  init() {
    this.cityBuilder.build((progress, label) => {
      this.hud.setLoadingProgress(progress, label);
    });

    this.player = new PlayerController(this.scene, this.collisionSystem, (feedback) => {
      this.hud.showToast(feedback);
    });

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
    this.hud.showGameHUD();
    this.input.setEnabled(true);
    this.input.requestPointerLock();
    this.hud.showToast('Welcome to Oakwood Suburbs! Explore the streets, enter homes, or drive cars & bikes [E].', 4500);
  }

  pauseGame() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.vehicleAudio.updateDriving(null, false);
    this.input.setEnabled(false);
    this.hud.syncCameraDistance(this.cameraController.targetDistance);
    this.hud.syncGraphicsUI(this.graphicsManager);
    this.hud.setPaused(true);
  }

  resumeGame() {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    this.vehicleAudio.unlock();
    this.hud.setPaused(false);
    this.input.setEnabled(true);
    this.input.requestPointerLock();
  }

  resetPlayer() {
    if (!this.player) return;
    this.player.resetPosition();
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
      if (this.state === 'playing') {
        this.pauseGame();
      } else if (this.state === 'paused') {
        this.resumeGame();
      }
    }

    if (this.state === 'playing' && this.player) {
      this.elapsedTime += dt;
      this.cityBuilder.update(dt, this.elapsedTime, this.input);
      this.player.update(dt, this.input, this.cameraController.yaw);
      this.cameraController.update(
        dt,
        this.input,
        this.player.position,
        this.player.currentVehicle
      );
      this.vehicleAudio.updateDriving(this.player.currentVehicle, true);
      this.hud.update(
        this.player,
        this.input,
        this.collisionSystem,
        this.cameraController.yaw,
        this.graphicsManager
      );
    } else if (this.state === 'paused') {
      this.vehicleAudio.updateDriving(null, false);
      this.hud.updateGraphicsStats(this.graphicsManager);
    }

    this.renderer.render(this.scene, this.cameraController.camera);
  }

  dispose() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.vehicleAudio?.dispose();
    this.cityBuilder?.dispose();
    this.input.dispose();
    this.renderer.dispose();
  }
}
