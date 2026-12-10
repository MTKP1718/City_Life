/**
 * Unified PC & Mobile Input Manager.
 * Combines keyboard/mouse (WASD, Shift, Space, E, Escape, Pointer Lock, Mouse Wheel)
 * with mobile touch controls (virtual joystick, right-side camera drag & pinch zoom,
 * Jump/Sprint/Interact buttons) into one shared input API without duplicating movement logic.
 */
export class InputManager {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.justPressed = new Set();

    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    this.zoomDelta = 0;

    // Device & active input mode detection
    this.isTouchDevice =
      window.matchMedia('(pointer: coarse)').matches ||
      ('ontouchstart' in window && navigator.maxTouchPoints > 0);
    this.inputMode = this.isTouchDevice ? 'touch' : 'pc';
    this.onInputModeChange = null;
    this._lastTouchTime = 0;

    // Virtual touch state (on-foot + dedicated driving controls)
    this.virtualMoveX = 0;
    this.virtualMoveY = 0;
    this.virtualSprint = false;
    this.virtualDrive = {
      steerLeft: false,
      steerRight: false,
      gas: false,
      reverse: false,
      handbrake: false
    };
    this.virtualCombat = {
      attack: false,
      aim: false
    };
    this._cameraTouches = new Map();
    this._lastPinchDist = null;
    this._cameraZoneEl = null;

    this.isPointerLocked = false;
    this.isDragging = false;
    this.leftMouseDown = false;
    this.rightMouseDown = false;
    this._downX = 0;
    this._downY = 0;
    this.enabled = false;
    this.inVehicleMode = false;
    this.onPointerUnlock = null;

    this._onKeyDown = this._onKeyDown.bind(this);
    this._onKeyUp = this._onKeyUp.bind(this);
    this._onMouseMove = this._onMouseMove.bind(this);
    this._onMouseDown = this._onMouseDown.bind(this);
    this._onMouseUp = this._onMouseUp.bind(this);
    this._onContextMenu = this._onContextMenu.bind(this);
    this._onWheel = this._onWheel.bind(this);
    this._onPointerLockChange = this._onPointerLockChange.bind(this);
    this._onBlur = this._onBlur.bind(this);
    this._onWindowTouchStart = this._onWindowTouchStart.bind(this);
    this._onTouchCamStart = this._onTouchCamStart.bind(this);
    this._onTouchCamMove = this._onTouchCamMove.bind(this);
    this._onTouchCamEnd = this._onTouchCamEnd.bind(this);

    this._bindEvents();
  }

  _bindEvents() {
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('mousemove', this._onMouseMove);
    window.addEventListener('mouseup', this._onMouseUp);
    window.addEventListener('blur', this._onBlur);
    window.addEventListener('wheel', this._onWheel, { passive: false });
    window.addEventListener('touchstart', this._onWindowTouchStart, { passive: true });
    this.canvas.addEventListener('mousedown', this._onMouseDown);
    this.canvas.addEventListener('contextmenu', this._onContextMenu);
    document.addEventListener('pointerlockchange', this._onPointerLockChange);
  }

  /**
   * Attaches the dedicated right-side mobile camera drag element so camera touches
   * remain completely isolated from the left-side movement joystick.
   */
  attachTouchCameraElement(el) {
    if (this._cameraZoneEl === el || !el) return;
    this._detachTouchCameraElement();
    this._cameraZoneEl = el;
    el.addEventListener('touchstart', this._onTouchCamStart, { passive: false });
    el.addEventListener('touchmove', this._onTouchCamMove, { passive: false });
    el.addEventListener('touchend', this._onTouchCamEnd);
    el.addEventListener('touchcancel', this._onTouchCamEnd);
  }

  _detachTouchCameraElement() {
    if (!this._cameraZoneEl) return;
    this._cameraZoneEl.removeEventListener('touchstart', this._onTouchCamStart);
    this._cameraZoneEl.removeEventListener('touchmove', this._onTouchCamMove);
    this._cameraZoneEl.removeEventListener('touchend', this._onTouchCamEnd);
    this._cameraZoneEl.removeEventListener('touchcancel', this._onTouchCamEnd);
    this._cameraZoneEl = null;
  }

  _setInputMode(mode) {
    if (this.inputMode === mode) return;
    this.inputMode = mode;
    if (mode === 'touch') {
      this.releasePointerLock();
    }
    this.onInputModeChange?.(mode);
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    if (!enabled) {
      this.keys.clear();
      this.justPressed.clear();
      this.lookDeltaX = 0;
      this.lookDeltaY = 0;
      this.zoomDelta = 0;
      this.virtualMoveX = 0;
      this.virtualMoveY = 0;
      this.virtualSprint = false;
      this.resetVirtualDrive();
      this.virtualCombat.attack = false;
      this.virtualCombat.aim = false;
      this._cameraTouches.clear();
      this._lastPinchDist = null;
      this.isDragging = false;
      this.leftMouseDown = false;
      this.rightMouseDown = false;
      this.releasePointerLock();
    }
  }

  setVirtualMove(x, y) {
    this.virtualMoveX = x;
    this.virtualMoveY = y;
  }

  setVirtualSprint(active) {
    this.virtualSprint = active;
  }

  setVirtualDrive(key, active) {
    if (key in this.virtualDrive) {
      this.virtualDrive[key] = Boolean(active);
    }
  }

  resetVirtualDrive() {
    this.virtualDrive.steerLeft = false;
    this.virtualDrive.steerRight = false;
    this.virtualDrive.gas = false;
    this.virtualDrive.reverse = false;
    this.virtualDrive.handbrake = false;
  }

  setVirtualAttack(active) {
    const down = Boolean(active);
    if (down && !this.virtualCombat.attack && this.enabled) {
      this.justPressed.add('PrimaryAttack');
    }
    this.virtualCombat.attack = down;
  }

  setVirtualAim(active) {
    this.virtualCombat.aim = Boolean(active);
  }

  setInVehicleMode(active) {
    const next = Boolean(active);
    if (next) {
      this.virtualCombat.aim = false;
    }
    this.inVehicleMode = next;
  }

  toggleVirtualAim() {
    if (this.inVehicleMode) {
      this.virtualCombat.aim = false;
      return false;
    }
    this.virtualCombat.aim = !this.virtualCombat.aim;
    return this.virtualCombat.aim;
  }

  triggerAction(code) {
    if (!this.enabled && code !== 'Escape') return;
    this.justPressed.add(code);
  }

  requestPointerLock() {
    if (!this.enabled || this.inputMode === 'touch') return;
    if (document.pointerLockElement !== this.canvas && this.canvas.requestPointerLock) {
      try {
        const result = this.canvas.requestPointerLock();
        if (result && typeof result.catch === 'function') {
          result.catch(() => {});
        }
      } catch {
        // Fallback drag look still works if pointer lock is unavailable
      }
    }
  }

  releasePointerLock() {
    if (document.pointerLockElement === this.canvas && document.exitPointerLock) {
      document.exitPointerLock();
    }
  }

  // --- Unified Input Query API ---

  /**
   * Returns normalized movement axis { x, y, magnitude } combining keyboard
   * and virtual joystick inputs without duplicating movement logic in consumers.
   */
  getMovementAxis() {
    if (!this.enabled) {
      return { x: 0, y: 0, magnitude: 0 };
    }

    let kbX = 0;
    let kbY = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) kbY += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) kbY -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kbX += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kbX -= 1;

    // Remap joystick radial deadzone [0.12, 1.0] -> [0, 1] for smooth control
    let jx = this.virtualMoveX;
    let jy = this.virtualMoveY;
    const rawJoyMag = Math.hypot(jx, jy);
    const deadzone = 0.12;
    if (rawJoyMag <= deadzone) {
      jx = 0;
      jy = 0;
    } else {
      const scaled = Math.min(1, (rawJoyMag - deadzone) / (1 - deadzone));
      jx = (jx / rawJoyMag) * scaled;
      jy = (jy / rawJoyMag) * scaled;
    }

    let x = kbX + jx;
    let y = kbY + jy;
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }

    return {
      x,
      y,
      magnitude: Math.min(1, len)
    };
  }

  isSprinting() {
    return (
      this.enabled &&
      (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.virtualSprint)
    );
  }

  /**
   * Returns unified steering and throttle commands for vehicles, combining
   * keyboard (WASD/Arrows), virtual joystick, and mobile driving buttons.
   */
  getDriveAxis() {
    if (!this.enabled) {
      return { steer: 0, throttle: 0 };
    }
    const base = this.getMovementAxis();
    let throttle = base.y;
    let steer = -base.x;

    if (this.virtualDrive.gas) throttle += 1;
    if (this.virtualDrive.reverse) throttle -= 1;
    if (this.virtualDrive.steerLeft) steer += 1;
    if (this.virtualDrive.steerRight) steer -= 1;

    return {
      steer: Math.max(-1, Math.min(1, steer)),
      throttle: Math.max(-1, Math.min(1, throttle))
    };
  }

  isBraking() {
    return (
      this.enabled &&
      (this.keys.has('Space') || this.virtualSprint || this.virtualDrive.handbrake)
    );
  }

  isHeliAscend() {
    return (
      this.enabled &&
      (this.keys.has('Space') || this.virtualDrive.handbrake)
    );
  }

  isHeliDescend() {
    return (
      this.enabled &&
      (this.keys.has('ShiftLeft') ||
        this.keys.has('ShiftRight') ||
        this.keys.has('KeyC') ||
        this.keys.has('ControlLeft') ||
        this.keys.has('ControlRight') ||
        this.virtualSprint)
    );
  }

  consumeAutoLand() {
    return this.consumeJustPressed('KeyL') || this.consumeJustPressed('AutoLand');
  }

  consumeHorn() {
    return this.consumeJustPressed('KeyH');
  }

  consumeJump() {
    return this.consumeJustPressed('Space');
  }

  consumeInteract() {
    return this.consumeJustPressed('KeyE');
  }

  consumePause() {
    return this.consumeJustPressed('Escape');
  }

  consumeJournal() {
    return this.consumeJustPressed('KeyJ');
  }

  consumeDialogueNext() {
    return this.consumeJustPressed('Enter');
  }

  consumePrimaryAttack() {
    return this.consumeJustPressed('PrimaryAttack') || this.consumeJustPressed('KeyG');
  }

  isPrimaryAttackHeld() {
    return (
      this.enabled &&
      (this.leftMouseDown || this.keys.has('KeyG') || this.virtualCombat.attack)
    );
  }

  isAimOrBlockHeld() {
    return this.enabled && (this.rightMouseDown || this.virtualCombat.aim);
  }

  consumeMeleeStrike() {
    return this.consumeJustPressed('KeyF') || this.consumeJustPressed('MeleeStrike');
  }

  consumeReload() {
    return this.consumeJustPressed('KeyR') || this.consumeJustPressed('Reload');
  }

  consumeDodge() {
    return this.consumeJustPressed('Dodge');
  }

  consumeCycleWeapon() {
    return this.consumeJustPressed('CycleWeapon');
  }

  consumeHolster() {
    return this.consumeJustPressed('KeyQ');
  }

  consumeWeaponSlot() {
    const slots = [
      ['Digit1', 1],
      ['Digit2', 2],
      ['Digit3', 3],
      ['Digit4', 4],
      ['Digit0', 0],
      ['Backquote', 0]
    ];
    for (const [code, slot] of slots) {
      if (this.consumeJustPressed(code)) return slot;
    }
    return null;
  }

  isKeyDown(code) {
    return this.enabled && this.keys.has(code);
  }

  consumeJustPressed(code) {
    if (this.justPressed.has(code)) {
      this.justPressed.delete(code);
      return true;
    }
    return false;
  }

  consumeMouseDelta() {
    const dx = this.lookDeltaX;
    const dy = this.lookDeltaY;
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    return { dx, dy };
  }

  consumeWheelDelta() {
    const delta = this.zoomDelta;
    this.zoomDelta = 0;
    return delta;
  }

  // --- Event Handlers ---

  _onWindowTouchStart() {
    this._lastTouchTime = performance.now();
    this._setInputMode('touch');
  }

  _onKeyDown(event) {
    this._setInputMode('pc');

    if (event.code === 'Escape' || event.code === 'KeyJ' || event.code === 'Enter') {
      if (!event.repeat) {
        this.justPressed.add(event.code);
      }
      if (event.code === 'Escape' || event.code === 'KeyJ') return;
    }

    if (!this.enabled) return;

    if (
      event.code === 'Space' ||
      event.code === 'ArrowUp' ||
      event.code === 'ArrowDown' ||
      event.code === 'ArrowLeft' ||
      event.code === 'ArrowRight'
    ) {
      event.preventDefault();
    }

    if (!event.repeat) {
      this.justPressed.add(event.code);
      if (event.code === 'KeyC' && !this.inVehicleMode) {
        this.toggleVirtualAim();
      }
    }
    this.keys.add(event.code);
  }

  _onKeyUp(event) {
    this.keys.delete(event.code);
  }

  _onContextMenu(event) {
    if (this.enabled) {
      event.preventDefault();
    }
  }

  _onMouseDown(event) {
    if (performance.now() - this._lastTouchTime < 650) return;
    this._setInputMode('pc');

    if (!this.enabled) return;
    if (event.button === 0) {
      this.isDragging = true;
      this.leftMouseDown = true;
      this._downX = event.clientX;
      this._downY = event.clientY;
      this.justPressed.add('PrimaryAttack');
      if (!this.isPointerLocked) {
        this.requestPointerLock();
      }
    } else if (event.button === 2) {
      this.rightMouseDown = true;
    }
  }

  _onMouseUp(event) {
    if (event.button === 0) {
      this.isDragging = false;
      this.leftMouseDown = false;
    } else if (event.button === 2) {
      this.rightMouseDown = false;
    }
  }

  _onMouseMove(event) {
    if (!this.enabled) return;
    if (this.isPointerLocked || this.isDragging) {
      const dx = Math.max(-120, Math.min(120, event.movementX || 0));
      const dy = Math.max(-120, Math.min(120, event.movementY || 0));
      this.lookDeltaX += dx;
      this.lookDeltaY += dy;
    }
  }

  _onWheel(event) {
    if (!this.enabled) return;
    event.preventDefault();
    this.zoomDelta += Math.sign(event.deltaY);
  }

  _onTouchCamStart(event) {
    if (!this.enabled) return;
    event.preventDefault();
    for (let i = 0; i < event.changedTouches.length; i++) {
      const t = event.changedTouches[i];
      this._cameraTouches.set(t.identifier, { x: t.clientX, y: t.clientY });
    }
    if (this._cameraTouches.size === 2) {
      this._lastPinchDist = this._getPinchDistance();
    }
  }

  _onTouchCamMove(event) {
    if (!this.enabled) return;
    event.preventDefault();

    if (this._cameraTouches.size === 1) {
      const t = event.changedTouches[0];
      if (!t || !this._cameraTouches.has(t.identifier)) return;
      const prev = this._cameraTouches.get(t.identifier);
      const dx = Math.max(-80, Math.min(80, (t.clientX - prev.x) * 1.55));
      const dy = Math.max(-80, Math.min(80, (t.clientY - prev.y) * 1.55));
      this.lookDeltaX += dx;
      this.lookDeltaY += dy;
      prev.x = t.clientX;
      prev.y = t.clientY;
    } else if (this._cameraTouches.size >= 2) {
      for (let i = 0; i < event.changedTouches.length; i++) {
        const t = event.changedTouches[i];
        const entry = this._cameraTouches.get(t.identifier);
        if (entry) {
          entry.x = t.clientX;
          entry.y = t.clientY;
        }
      }
      const dist = this._getPinchDistance();
      if (this._lastPinchDist !== null && dist !== null) {
        const diff = this._lastPinchDist - dist;
        if (Math.abs(diff) > 2) {
          this.zoomDelta += diff * 0.04;
          this._lastPinchDist = dist;
        }
      }
    }
  }

  _onTouchCamEnd(event) {
    for (let i = 0; i < event.changedTouches.length; i++) {
      this._cameraTouches.delete(event.changedTouches[i].identifier);
    }
    if (this._cameraTouches.size < 2) {
      this._lastPinchDist = null;
    }
  }

  _getPinchDistance() {
    const pts = Array.from(this._cameraTouches.values());
    if (pts.length < 2) return null;
    return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  }

  _onPointerLockChange() {
    const wasLocked = this.isPointerLocked;
    this.isPointerLocked = document.pointerLockElement === this.canvas;
    if (wasLocked && !this.isPointerLocked && this.enabled) {
      this.onPointerUnlock?.();
    }
  }

  _onBlur() {
    this.keys.clear();
    this.isDragging = false;
    this.leftMouseDown = false;
    this.rightMouseDown = false;
    this._cameraTouches.clear();
    this._lastPinchDist = null;
    this.virtualMoveX = 0;
    this.virtualMoveY = 0;
    this.virtualCombat.attack = false;
    this.virtualCombat.aim = false;
    this.resetVirtualDrive();
  }

  dispose() {
    this._detachTouchCameraElement();
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('mousemove', this._onMouseMove);
    window.removeEventListener('mouseup', this._onMouseUp);
    window.removeEventListener('blur', this._onBlur);
    window.removeEventListener('wheel', this._onWheel);
    window.removeEventListener('touchstart', this._onWindowTouchStart);
    this.canvas.removeEventListener('mousedown', this._onMouseDown);
    this.canvas.removeEventListener('contextmenu', this._onContextMenu);
    document.removeEventListener('pointerlockchange', this._onPointerLockChange);
  }
}
