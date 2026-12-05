/**
 * Manages the loading screen, in-game HUD (health, stamina, status, zone label,
 * live suburban minimap, vehicle speedometer, interaction prompts, responsive
 * PC/mobile input switching, and pause menu bindings).
 */
export class HUD {
  constructor(callbacks = {}, initialInputMode = 'pc') {
    this.callbacks = callbacks;
    this.inputMode = initialInputMode;

    this.loadingScreen = document.getElementById('loading-screen');
    this.loadingStatus = document.getElementById('loading-status');
    this.loadingProgress = document.getElementById('loading-progress');
    this.startBtn = document.getElementById('start-btn');

    this.hudRoot = document.getElementById('hud');
    this.zoneLabel = document.getElementById('zone-label');
    this.healthFill = document.getElementById('health-fill');
    this.healthValue = document.getElementById('health-value');
    this.staminaFill = document.getElementById('stamina-fill');
    this.staminaValue = document.getElementById('stamina-value');
    this.statusBadge = document.getElementById('player-status-badge');
    this.coordsRow = document.getElementById('player-coords');
    this.fpsBadge = document.getElementById('fps-badge');

    this.vehicleHud = document.getElementById('vehicle-hud');
    this.vehicleCategory = document.getElementById('vehicle-category');
    this.vehicleName = document.getElementById('vehicle-name');
    this.gearBadge = document.getElementById('gear-badge');
    this.speedValue = document.getElementById('speed-value');
    this.fuelValue = document.getElementById('fuel-value');
    this.fuelFill = document.getElementById('fuel-fill');
    this.conditionValue = document.getElementById('condition-value');
    this.conditionFill = document.getElementById('condition-fill');

    this.pointerHint = document.getElementById('pointer-hint');
    this.interactionPrompt = document.getElementById('interaction-prompt');
    this.interactionText = document.getElementById('interaction-text');
    this.toastMessage = document.getElementById('toast-message');

    this.minimapCanvas = document.getElementById('minimap-canvas');
    this.minimapCtx = this.minimapCanvas.getContext('2d');

    this.pauseMenu = document.getElementById('pause-menu');
    this.resumeBtn = document.getElementById('resume-btn');
    this.respawnBtn = document.getElementById('respawn-btn');
    this.sensitivitySlider = document.getElementById('sensitivity-slider');
    this.sensitivityValue = document.getElementById('sensitivity-value');
    this.distanceSlider = document.getElementById('distance-slider');
    this.distanceValue = document.getElementById('distance-value');

    // Graphics Menu Elements
    this.tabGameplayBtn = document.getElementById('tab-gameplay-btn');
    this.tabGraphicsBtn = document.getElementById('tab-graphics-btn');
    this.panelGameplay = document.getElementById('panel-gameplay');
    this.panelGraphics = document.getElementById('panel-graphics');
    this.gfxRecommendedNote = document.getElementById('gfx-recommended-note');
    this.presetButtons = Array.from(document.querySelectorAll('.preset-btn'));
    this.gfxResolution = document.getElementById('gfx-resolution');
    this.gfxResolutionVal = document.getElementById('gfx-resolution-val');
    this.gfxShadows = document.getElementById('gfx-shadows');
    this.gfxFoliage = document.getElementById('gfx-foliage');
    this.gfxFoliageVal = document.getElementById('gfx-foliage-val');
    this.gfxDistance = document.getElementById('gfx-distance');
    this.gfxDistanceVal = document.getElementById('gfx-distance-val');
    this.gfxTextures = document.getElementById('gfx-textures');
    this.gfxAA = document.getElementById('gfx-aa');
    this.gfxLod = document.getElementById('gfx-lod');
    this.gfxPerfStats = document.getElementById('gfx-perf-stats');

    this.mobileControls = document.getElementById('mobile-controls');
    this.touchCameraZone = document.getElementById('touch-camera-zone');
    this.touchJoystick = document.getElementById('touch-joystick');
    this.touchKnob = document.getElementById('touch-knob');
    this.touchSprintBtn = document.getElementById('touch-sprint-btn');
    this.touchJumpBtn = document.getElementById('touch-jump-btn');
    this.touchInteractBtn = document.getElementById('touch-interact-btn');
    this.mobilePauseBtn = document.getElementById('mobile-pause-btn');

    // Dedicated mobile driving controls
    this.driveSteerLeftBtn = document.getElementById('drive-steer-left');
    this.driveSteerRightBtn = document.getElementById('drive-steer-right');
    this.driveGasBtn = document.getElementById('drive-gas-btn');
    this.driveRevBtn = document.getElementById('drive-rev-btn');
    this.driveHandbrakeBtn = document.getElementById('drive-handbrake-btn');
    this.driveHornBtn = document.getElementById('drive-horn-btn');
    this.driveExitBtn = document.getElementById('drive-exit-btn');

    this._toastTimer = null;
    this._joyTouchId = null;
    this._sprintToggle = false;
    this._wasDriving = false;
    this._bindUI();
    this._bindTouchControls();
    this.setInputMode(initialInputMode);
  }

  _bindUI() {
    this.startBtn.addEventListener('click', () => {
      this.callbacks.onStartGame?.();
    });

    this.resumeBtn.addEventListener('click', () => {
      this.callbacks.onResumeGame?.();
    });

    this.respawnBtn.addEventListener('click', () => {
      this.callbacks.onResetPlayer?.();
    });

    this.sensitivitySlider.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      this.sensitivityValue.textContent = `${val.toFixed(1)}x`;
      this.callbacks.onSensitivityChange?.(val);
    });

    this.distanceSlider.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      this.distanceValue.textContent = `${val.toFixed(1)}m`;
      this.callbacks.onDistanceChange?.(val);
    });

    // Pause tabs
    const switchTab = (tab) => {
      const isGfx = tab === 'graphics';
      this.tabGameplayBtn?.classList.toggle('active', !isGfx);
      this.tabGraphicsBtn?.classList.toggle('active', isGfx);
      this.panelGameplay?.classList.toggle('hidden', isGfx);
      this.panelGraphics?.classList.toggle('hidden', !isGfx);
    };
    this.tabGameplayBtn?.addEventListener('click', () => switchTab('gameplay'));
    this.tabGraphicsBtn?.addEventListener('click', () => switchTab('graphics'));

    // Graphics preset buttons
    for (const btn of this.presetButtons) {
      btn.addEventListener('click', () => {
        this.callbacks.onGraphicsPreset?.(btn.dataset.preset);
      });
    }

    this.gfxResolution?.addEventListener('input', (e) => {
      const pct = parseInt(e.target.value, 10);
      this.gfxResolutionVal.textContent = `${pct}%`;
      this.callbacks.onGraphicsSetting?.('renderScale', pct / 100);
    });

    this.gfxShadows?.addEventListener('change', (e) => {
      this.callbacks.onGraphicsSetting?.('shadowQuality', e.target.value);
    });

    this.gfxFoliage?.addEventListener('input', (e) => {
      const pct = parseInt(e.target.value, 10);
      this.gfxFoliageVal.textContent = `${pct}%`;
      this.callbacks.onGraphicsSetting?.('foliageDensity', pct / 100);
    });

    this.gfxDistance?.addEventListener('input', (e) => {
      const dist = parseInt(e.target.value, 10);
      this.gfxDistanceVal.textContent = `${dist}m`;
      this.callbacks.onGraphicsSetting?.('viewDistance', dist);
    });

    this.gfxTextures?.addEventListener('change', (e) => {
      this.callbacks.onGraphicsSetting?.('textureQuality', e.target.value);
    });

    this.gfxAA?.addEventListener('change', (e) => {
      this.callbacks.onGraphicsSetting?.('antialiasing', e.target.value);
    });

    this.gfxLod?.addEventListener('change', (e) => {
      this.callbacks.onGraphicsSetting?.('lodLevel', e.target.value);
    });
  }

  _bindTouchControls() {
    if (!this.mobileControls) return;

    const getMaxRadius = () => {
      const rect = this.touchJoystick.getBoundingClientRect();
      return Math.max(28, rect.width * 0.34);
    };

    const updateJoystick = (clientX, clientY) => {
      const rect = this.touchJoystick.getBoundingClientRect();
      const maxR = getMaxRadius();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
      this.touchKnob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.callbacks.onVirtualMove?.(dx / maxR, -dy / maxR);
    };

    this.touchJoystick.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (this._joyTouchId !== null) return;
        const t = e.changedTouches[0];
        if (!t) return;
        this._joyTouchId = t.identifier;
        updateJoystick(t.clientX, t.clientY);
      },
      { passive: false }
    );

    this.touchJoystick.addEventListener(
      'touchmove',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t.identifier === this._joyTouchId) {
            updateJoystick(t.clientX, t.clientY);
            break;
          }
        }
      },
      { passive: false }
    );

    const resetJoy = (e) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === this._joyTouchId) {
          this._joyTouchId = null;
          this.touchKnob.style.transform = 'translate(0px, 0px)';
          this.callbacks.onVirtualMove?.(0, 0);
          break;
        }
      }
    };
    this.touchJoystick.addEventListener('touchend', resetJoy);
    this.touchJoystick.addEventListener('touchcancel', resetJoy);

    this.touchSprintBtn.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        this._sprintToggle = !this._sprintToggle;
        this.touchSprintBtn.classList.toggle('active', this._sprintToggle);
        this.callbacks.onVirtualSprint?.(this._sprintToggle);
      },
      { passive: false }
    );

    this.touchJumpBtn.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.touchJumpBtn.classList.add('active');
        this.callbacks.onVirtualJump?.();
      },
      { passive: false }
    );
    this.touchJumpBtn.addEventListener('touchend', () => {
      this.touchJumpBtn.classList.remove('active');
    });
    this.touchJumpBtn.addEventListener('touchcancel', () => {
      this.touchJumpBtn.classList.remove('active');
    });

    this.touchInteractBtn.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.callbacks.onVirtualInteract?.();
      },
      { passive: false }
    );

    this.mobilePauseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onPauseGame?.();
    });

    const bindHoldDriveBtn = (btn, driveKey) => {
      if (!btn) return;
      const start = (e) => {
        e.preventDefault();
        e.stopPropagation();
        btn.classList.add('active');
        this.callbacks.onVirtualDrive?.(driveKey, true);
      };
      const end = (e) => {
        if (e.cancelable) e.preventDefault();
        e.stopPropagation();
        btn.classList.remove('active');
        this.callbacks.onVirtualDrive?.(driveKey, false);
      };
      btn.addEventListener('touchstart', start, { passive: false });
      btn.addEventListener('touchend', end, { passive: false });
      btn.addEventListener('touchcancel', end, { passive: false });
    };

    bindHoldDriveBtn(this.driveSteerLeftBtn, 'steerLeft');
    bindHoldDriveBtn(this.driveSteerRightBtn, 'steerRight');
    bindHoldDriveBtn(this.driveGasBtn, 'gas');
    bindHoldDriveBtn(this.driveRevBtn, 'reverse');
    bindHoldDriveBtn(this.driveHandbrakeBtn, 'handbrake');

    this.driveHornBtn?.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.driveHornBtn.classList.add('active');
        this.callbacks.onVirtualHorn?.();
      },
      { passive: false }
    );
    const clearHorn = () => this.driveHornBtn?.classList.remove('active');
    this.driveHornBtn?.addEventListener('touchend', clearHorn);
    this.driveHornBtn?.addEventListener('touchcancel', clearHorn);

    this.driveExitBtn?.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.callbacks.onVirtualInteract?.();
      },
      { passive: false }
    );
  }

  _clearDriveBtnHighlights() {
    this.driveSteerLeftBtn?.classList.remove('active');
    this.driveSteerRightBtn?.classList.remove('active');
    this.driveGasBtn?.classList.remove('active');
    this.driveRevBtn?.classList.remove('active');
    this.driveHandbrakeBtn?.classList.remove('active');
    this.driveHornBtn?.classList.remove('active');
    this.callbacks.onResetVirtualDrive?.();
  }

  setInputMode(mode) {
    this.inputMode = mode;
    const isTouch = mode === 'touch';
    if (!isTouch) {
      this._joyTouchId = null;
      this.touchKnob.style.transform = 'translate(0px, 0px)';
      this._sprintToggle = false;
      this.touchSprintBtn.classList.remove('active');
      this._clearDriveBtnHighlights();
      this.callbacks.onVirtualMove?.(0, 0);
      this.callbacks.onVirtualSprint?.(false);
    }
    this.hudRoot.classList.toggle('touch-mode', isTouch);
    this.hudRoot.classList.toggle('pc-mode', !isTouch);
    this.mobileControls?.classList.toggle('hidden', !isTouch);
  }

  setLoadingProgress(fraction, text) {
    this.loadingProgress.style.width = `${Math.round(fraction * 100)}%`;
    if (text) this.loadingStatus.textContent = text;
  }

  showStartReady() {
    this.startBtn.classList.remove('hidden');
  }

  showGameHUD() {
    this.loadingScreen.classList.add('hidden');
    this.pauseMenu.classList.add('hidden');
    this.hudRoot.classList.remove('hidden');
  }

  setPaused(paused) {
    if (paused) {
      this._joyTouchId = null;
      this.touchKnob.style.transform = 'translate(0px, 0px)';
      this._sprintToggle = false;
      this.touchSprintBtn.classList.remove('active');
      this.touchJumpBtn.classList.remove('active');
      this._clearDriveBtnHighlights();
      this.pauseMenu.classList.remove('hidden');
    } else {
      this.pauseMenu.classList.add('hidden');
    }
  }

  syncCameraDistance(distance) {
    const clamped = Math.max(3.5, Math.min(12, distance));
    this.distanceSlider.value = clamped.toFixed(1);
    this.distanceValue.textContent = `${clamped.toFixed(1)}m`;
  }

  syncGraphicsUI(graphicsManager) {
    if (!graphicsManager) return;
    const { capabilities, recommendedPreset, activePreset, settings } = graphicsManager;
    const devLabel = capabilities.isMobile ? 'Mobile' : 'Desktop';
    this.gfxRecommendedNote.textContent = `Detected: ${devLabel} (${capabilities.cores} cores) · Recommended: ${recommendedPreset.toUpperCase()}`;

    for (const btn of this.presetButtons) {
      btn.classList.toggle('active', btn.dataset.preset === activePreset);
    }

    const resPct = Math.round(settings.renderScale * 100);
    this.gfxResolution.value = resPct;
    this.gfxResolutionVal.textContent = `${resPct}%`;

    this.gfxShadows.value = settings.shadowQuality;

    const folPct = Math.round(settings.foliageDensity * 100);
    this.gfxFoliage.value = folPct;
    this.gfxFoliageVal.textContent = `${folPct}%`;

    this.gfxDistance.value = settings.viewDistance;
    this.gfxDistanceVal.textContent = `${settings.viewDistance}m`;

    this.gfxTextures.value = settings.textureQuality;
    this.gfxAA.value = settings.antialiasing;
    this.gfxLod.value = settings.lodLevel;

    this.updateGraphicsStats(graphicsManager);
  }

  updateGraphicsStats(graphicsManager) {
    if (!graphicsManager) return;
    const { fps, drawCalls, triangles } = graphicsManager.getPerformanceStats();
    const presetText = graphicsManager.activePreset.toUpperCase();
    if (this.fpsBadge) {
      this.fpsBadge.textContent = `${fps} FPS · ${presetText}`;
    }
    if (this.gfxPerfStats) {
      this.gfxPerfStats.textContent = `FPS: ${fps} · Draws: ${drawCalls} · Tris: ${(triangles / 1000).toFixed(1)}k`;
    }
  }

  showToast(text, durationMs = 3400) {
    this.toastMessage.textContent = text;
    this.toastMessage.classList.remove('hidden');

    if (this._toastTimer) {
      clearTimeout(this._toastTimer);
    }
    this._toastTimer = setTimeout(() => {
      this.toastMessage.classList.add('hidden');
    }, durationMs);
  }

  update(player, input, collisionSystem, cameraYaw, graphicsManager = null) {
    const hpPct = (player.health / player.maxHealth) * 100;
    const stamPct = (player.stamina / player.maxStamina) * 100;
    this.healthFill.style.width = `${hpPct}%`;
    this.healthValue.textContent = Math.round(player.health);
    this.staminaFill.style.width = `${stamPct}%`;
    this.staminaValue.textContent = Math.round(player.stamina);

    this.statusBadge.textContent = player.statusText;
    this.zoneLabel.textContent = player.currentZone;
    this.coordsRow.textContent = `X: ${player.position.x.toFixed(1)} · Y: ${player.position.y.toFixed(1)} · Z: ${player.position.z.toFixed(1)}`;
    if (graphicsManager) {
      this.updateGraphicsStats(graphicsManager);
    }

    const isDriving = Boolean(player.currentVehicle);
    this.hudRoot.classList.toggle('driving-mode', isDriving);

    if (player.currentVehicle) {
      const stats = player.currentVehicle.getDriveHudState();
      this.vehicleHud.classList.remove('hidden');
      if (this.vehicleCategory) this.vehicleCategory.textContent = stats.categoryLabel;
      this.vehicleName.textContent = stats.modelName;
      this.speedValue.textContent = stats.kmh;

      if (this.gearBadge) {
        this.gearBadge.textContent = stats.gear;
        this.gearBadge.className = 'gear-badge';
        if (stats.gear === 'R') this.gearBadge.classList.add('gear-reverse');
        else if (stats.gear === 'D') this.gearBadge.classList.add('gear-drive');
        else if (stats.gear === 'P') this.gearBadge.classList.add('gear-park');
      }

      if (this.fuelValue && this.fuelFill) {
        this.fuelValue.textContent = `${stats.fuel}%`;
        this.fuelFill.style.width = `${stats.fuel}%`;
      }
      if (this.conditionValue && this.conditionFill) {
        this.conditionValue.textContent = `${stats.condition}%`;
        this.conditionFill.style.width = `${stats.condition}%`;
        this.conditionFill.style.background =
          stats.condition > 55
            ? 'linear-gradient(90deg, #16a34a, #4ade80)'
            : 'linear-gradient(90deg, #dc2626, #f59e0b)';
      }

      this.touchSprintBtn.textContent = 'BRAKE';
      this.touchInteractBtn.textContent = 'EXIT';
      this.touchInteractBtn.classList.add('ready');
      this._wasDriving = true;
    } else {
      if (this._wasDriving) {
        this._clearDriveBtnHighlights();
        this._wasDriving = false;
      }
      this.vehicleHud.classList.add('hidden');
      this.touchSprintBtn.textContent = 'SPRINT';
      if (player.nearbyInteractable) {
        this.touchInteractBtn.textContent = player.nearbyInteractable.prompt?.startsWith('Drive ')
          ? 'DRIVE'
          : 'USE';
        this.touchInteractBtn.classList.add('ready');
      } else {
        this.touchInteractBtn.textContent = 'USE';
        this.touchInteractBtn.classList.remove('ready');
      }
    }

    this.pointerHint.classList.toggle(
      'hidden',
      input.isPointerLocked || this.inputMode === 'touch'
    );

    if (player.nearbyInteractable && !player.currentVehicle) {
      this.interactionText.textContent = player.nearbyInteractable.prompt;
      this.interactionPrompt.classList.remove('hidden');
    } else {
      this.interactionPrompt.classList.add('hidden');
    }

    this._renderMinimap(player, collisionSystem, cameraYaw);
  }

  _renderMinimap(player, collisionSystem, cameraYaw) {
    const ctx = this.minimapCtx;
    const w = this.minimapCanvas.width;
    const h = this.minimapCanvas.height;
    const scale = 1.15;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#202630';
    ctx.fillRect(0, 0, w, h);

    const cx = w / 2;
    const cy = h / 2;

    const toMapX = (wx) => cx + (wx - player.position.x) * scale;
    const toMapY = (wz) => cy + (wz - player.position.z) * scale;

    const footprints = collisionSystem.minimapFootprints;
    for (let i = 0; i < footprints.length; i++) {
      const f = footprints[i];
      const rx = toMapX(f.x - f.width / 2);
      const ry = toMapY(f.z - f.depth / 2);
      const rw = f.width * scale;
      const rd = f.depth * scale;

      if (f.type === 'sidewalk') {
        ctx.fillStyle = '#365234';
        ctx.fillRect(rx, ry, rw, rd);
      } else {
        ctx.fillStyle = '#9c8f80';
        ctx.fillRect(rx, ry, rw, rd);
        ctx.strokeStyle = '#62594f';
        ctx.lineWidth = 1;
        ctx.strokeRect(rx, ry, rw, rd);
      }
    }

    for (const v of collisionSystem.vehicles) {
      const vx = toMapX(v.position.x);
      const vz = toMapY(v.position.z);
      ctx.save();
      ctx.translate(vx, vz);
      ctx.rotate(-v.yaw);
      ctx.fillStyle = v.type === 'bike' ? '#38bdf8' : '#f59e0b';
      const vw = (v.type === 'bike' ? 1.4 : 2.3) * scale;
      const vl = (v.type === 'bike' ? 2.6 : 4.4) * scale;
      ctx.fillRect(-vw / 2, -vl / 2, vw, vl);
      ctx.restore();
    }

    ctx.fillStyle = '#4ade80';
    for (const item of collisionSystem.interactables) {
      if (item.isEnabled && !item.isEnabled()) continue;
      if (item.prompt?.startsWith('Drive ')) continue;
      const ix = toMapX(item.position.x);
      const iy = toMapY(item.position.z);
      ctx.beginPath();
      ctx.arc(ix, iy, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-cameraYaw);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 26, -Math.PI / 2 - 0.45, -Math.PI / 2 + 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.PI - player.facingYaw);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
