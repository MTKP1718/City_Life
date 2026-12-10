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
    this.clockBadge = document.getElementById('clock-badge');
    this.coordsRow = document.getElementById('player-coords');
    this.fpsBadge = document.getElementById('fps-badge');

    this.vehicleHud = document.getElementById('vehicle-hud');
    this.vehicleHint = this.vehicleHud?.querySelector('.vehicle-hint') || null;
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

    // Stage 8 Combat HUD, Vignette & Mobile Combat Buttons
    this.combatHud = document.getElementById('combat-hud');
    this.weaponCategory = document.getElementById('weapon-category');
    this.weaponName = document.getElementById('weapon-name');
    this.combatStateBadge = document.getElementById('combat-state-badge');
    this.ammoReadout = document.getElementById('ammo-readout');
    this.ammoClip = document.getElementById('ammo-clip');
    this.ammoReserve = document.getElementById('ammo-reserve');
    this.reloadBarGroup = document.getElementById('reload-bar-group');
    this.reloadFill = document.getElementById('reload-fill');
    this.reloadPct = document.getElementById('reload-pct');
    this.weaponSlotPills = Array.from(document.querySelectorAll('.weapon-slot-pill'));
    this.damageVignette = document.getElementById('damage-vignette');
    this.combatHitmarker = document.getElementById('combat-hitmarker');
    this.defeatBanner = document.getElementById('defeat-banner');

    this.touchAttackBtn = document.getElementById('touch-attack-btn');
    this.touchAimBtn = document.getElementById('touch-aim-btn');
    this.touchDodgeBtn = document.getElementById('touch-dodge-btn');
    this.touchReloadBtn = document.getElementById('touch-reload-btn');
    this.touchWeaponBtn = document.getElementById('touch-weapon-btn');
    this._hitmarkerTimer = null;

    // Stage 7 Mission HUD, Dialogue & Journal Elements
    this.missionActiveName = document.getElementById('mission-active-name');
    this.missionObjText = document.getElementById('mission-obj-text');
    this.missionProgressPill = document.getElementById('mission-progress-pill');
    this.missionDistBadge = document.getElementById('mission-dist-badge');
    this.missionWalletBadge = document.getElementById('mission-wallet-badge');
    this.missionJournalBtn = document.getElementById('mission-journal-btn');

    this.dialogueOverlay = document.getElementById('dialogue-overlay');
    this.dlgPortraitHair = document.getElementById('dlg-portrait-hair');
    this.dlgPortraitFace = document.getElementById('dlg-portrait-face');
    this.dlgPortraitShirt = document.getElementById('dlg-portrait-shirt');
    this.dlgSpeaker = document.getElementById('dlg-speaker');
    this.dlgRole = document.getElementById('dlg-role');
    this.dlgCounter = document.getElementById('dlg-counter');
    this.dlgText = document.getElementById('dlg-text');
    this.dlgContinueBtn = document.getElementById('dlg-continue-btn');
    this.dlgAcceptBtn = document.getElementById('dlg-accept-btn');
    this.dlgDeclineBtn = document.getElementById('dlg-decline-btn');

    this.journalOverlay = document.getElementById('journal-overlay');
    this.journalCloseBtn = document.getElementById('journal-close-btn');
    this.progLevel = document.getElementById('prog-level');
    this.progXp = document.getElementById('prog-xp');
    this.progMoney = document.getElementById('prog-money');
    this.progCompleted = document.getElementById('prog-completed');
    this.progItemsRow = document.getElementById('prog-items-row');
    this.journalTabButtons = Array.from(document.querySelectorAll('[data-jtab]'));
    this.journalList = document.getElementById('journal-list');
    this._activeJournalTab = 'active';
    this._lastJournalState = null;

    this._toastTimer = null;
    this._joyTouchId = null;
    this._sprintToggle = false;
    this._wasDriving = false;
    this._wasHeliHint = null;
    this._lastVehicleHintMode = null;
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

    // Stage 7 Mission Journal & Dialogue bindings
    this.missionJournalBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onToggleJournal?.();
    });
    this.journalCloseBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onToggleJournal?.(false);
    });
    for (const btn of this.journalTabButtons) {
      btn.addEventListener('click', () => {
        this._activeJournalTab = btn.dataset.jtab;
        for (const b of this.journalTabButtons) {
          b.classList.toggle('active', b === btn);
        }
        if (this._lastJournalState) {
          this.renderJournal(this._lastJournalState);
        }
      });
    }

    this.dlgContinueBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onDialogueContinue?.();
    });
    this.dlgAcceptBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onDialogueAccept?.();
    });
    this.dlgDeclineBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onDialogueDecline?.();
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

    // Stage 8 Touch Combat Bindings
    this.touchAttackBtn?.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.touchAttackBtn.classList.add('active');
        this.callbacks.onVirtualAttack?.(true);
      },
      { passive: false }
    );
    const endAttack = (e) => {
      if (e.cancelable) e.preventDefault();
      this.touchAttackBtn?.classList.remove('active');
      this.callbacks.onVirtualAttack?.(false);
    };
    this.touchAttackBtn?.addEventListener('touchend', endAttack, { passive: false });
    this.touchAttackBtn?.addEventListener('touchcancel', endAttack, { passive: false });

    this.touchAimBtn?.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        const active = this.callbacks.onVirtualAimToggle?.();
        this.touchAimBtn.classList.toggle('active', Boolean(active));
      },
      { passive: false }
    );

    this.touchDodgeBtn?.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.touchDodgeBtn.classList.add('active');
        this.callbacks.onVirtualDodge?.();
      },
      { passive: false }
    );
    const clearDodge = () => this.touchDodgeBtn?.classList.remove('active');
    this.touchDodgeBtn?.addEventListener('touchend', clearDodge);
    this.touchDodgeBtn?.addEventListener('touchcancel', clearDodge);

    this.touchReloadBtn?.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.callbacks.onVirtualReload?.();
      },
      { passive: false }
    );

    this.touchWeaponBtn?.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.callbacks.onVirtualCycleWeapon?.();
      },
      { passive: false }
    );
  }

  triggerHitmarker() {
    if (!this.combatHitmarker) return;
    this.combatHitmarker.classList.add('show');
    clearTimeout(this._hitmarkerTimer);
    this._hitmarkerTimer = setTimeout(() => {
      this.combatHitmarker?.classList.remove('show');
    }, 140);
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

  renderDialogue(dlg) {
    if (!this.dialogueOverlay) return;
    if (!dlg) {
      this.dialogueOverlay.classList.add('hidden');
      return;
    }
    this.dialogueOverlay.classList.remove('hidden');
    if (this.dlgSpeaker) this.dlgSpeaker.textContent = dlg.speakerName;
    if (this.dlgRole) this.dlgRole.textContent = dlg.speakerRole;
    if (this.dlgCounter) this.dlgCounter.textContent = `${dlg.lineIndex + 1} / ${dlg.totalLines}`;
    if (this.dlgText) this.dlgText.textContent = dlg.text;

    if (dlg.appearance) {
      if (this.dlgPortraitHair) this.dlgPortraitHair.style.background = dlg.appearance.hairColor || '#3d2b1f';
      if (this.dlgPortraitFace) this.dlgPortraitFace.style.background = dlg.appearance.skinColor || '#d69d78';
      if (this.dlgPortraitShirt) this.dlgPortraitShirt.style.background = dlg.appearance.shirtColor || '#3b6ea5';
    }

    const showOfferActions = dlg.mode === 'offer' && dlg.isLast;
    this.dlgAcceptBtn?.classList.toggle('hidden', !showOfferActions);
    this.dlgDeclineBtn?.classList.toggle('hidden', !showOfferActions);
    this.dlgContinueBtn?.classList.toggle('hidden', showOfferActions);
    if (!showOfferActions && this.dlgContinueBtn) {
      this.dlgContinueBtn.textContent = dlg.isLast ? 'DONE' : 'CONTINUE';
    }
  }

  setJournalVisible(visible, missionState = null) {
    if (!this.journalOverlay) return;
    this.journalOverlay.classList.toggle('hidden', !visible);
    if (visible && missionState) {
      this.renderJournal(missionState);
    }
  }

  renderJournal(missionState) {
    if (!missionState || !this.journalList) return;
    this._lastJournalState = missionState;
    const p = missionState.progression;

    if (this.progLevel) this.progLevel.textContent = `LVL ${p.level}`;
    if (this.progXp) this.progXp.textContent = `${p.xp} / ${p.nextLevelXp} XP`;
    if (this.progMoney) this.progMoney.textContent = `$${p.money}`;
    if (this.progCompleted) this.progCompleted.textContent = `${p.completedCount} / ${p.totalCount} Done`;
    if (this.progItemsRow) {
      const itemsText = p.specialItems.length > 0 ? p.specialItems.join(', ') : 'None yet';
      const locsText = p.unlockedLocations.length > 0 ? ` · Unlocks: ${p.unlockedLocations.join(', ')}` : '';
      this.progItemsRow.textContent = `Items: ${itemsText}${locsText}`;
    }

    const tab = this._activeJournalTab;
    const filtered = missionState.missions.filter((m) => {
      if (tab === 'active') return m.status === 'ACTIVE';
      if (tab === 'available') return m.status === 'AVAILABLE' || m.status === 'FAILED';
      return m.status === 'COMPLETED';
    });

    this.journalList.innerHTML = '';
    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'journal-item';
      empty.innerHTML = `<div class="journal-desc">${
        tab === 'active'
          ? 'No active mission right now. Check the Available tab or talk to a marked Oakwood neighbor!'
          : tab === 'available'
            ? 'All unlocked missions are complete or currently active.'
            : 'Complete neighborhood missions to build your Oakwood story!'
      }</div>`;
      this.journalList.appendChild(empty);
      return;
    }

    for (const m of filtered) {
      const card = document.createElement('div');
      card.className = 'journal-item';

      const objHtml = m.objectives
        .map((o) => `<li class="${o.completed ? 'done' : ''}">${o.label}</li>`)
        .join('');
      const rewardLine = `Reward: $${m.reward?.money || 0} · ${m.reward?.xp || 0} XP${
        m.reward?.specialItem ? ` · ${m.reward.specialItem}` : ''
      }`;

      let actionBtnHtml = '';
      if (m.status === 'ACTIVE') {
        actionBtnHtml = `<button class="journal-action-btn danger" data-cancel-id="${m.id}">Abandon</button>`;
      } else if ((m.status === 'AVAILABLE' || m.status === 'FAILED') && !missionState.activeMission) {
        actionBtnHtml = `<button class="journal-action-btn" data-accept-id="${m.id}">${
          m.status === 'FAILED' ? 'Retry' : 'Accept'
        }</button>`;
      }

      card.innerHTML = `
        <div class="journal-item-head">
          <span class="journal-item-name">${m.order}. ${m.name}</span>
          <span class="journal-status ${m.status}">${m.status}</span>
        </div>
        <div class="journal-desc">${m.description}</div>
        <ul class="journal-objs">${objHtml}</ul>
        <div class="journal-footer">
          <span>${rewardLine}</span>
          ${actionBtnHtml}
        </div>
      `;
      this.journalList.appendChild(card);
    }

    this.journalList.querySelectorAll('[data-accept-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.callbacks.onAcceptMission?.(btn.dataset.acceptId);
      });
    });
    this.journalList.querySelectorAll('[data-cancel-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.callbacks.onCancelMission?.();
      });
    });
  }

  _updateMissionHUD(missionState) {
    if (!missionState || !this.missionActiveName) return;
    const p = missionState.progression;
    if (this.missionWalletBadge) {
      this.missionWalletBadge.textContent = `$${p.money} · LVL ${p.level}`;
    }

    if (missionState.activeMission && missionState.currentObjective) {
      const m = missionState.activeMission;
      const obj = missionState.currentObjective;
      const stepLabel = `Step ${missionState.objectiveIndex + 1}/${missionState.objectiveCount}`;
      const timerText =
        missionState.timeRemaining !== null ? ` · ${Math.ceil(missionState.timeRemaining)}s` : '';

      this.missionActiveName.textContent = `${m.name}${timerText}`;
      this.missionObjText.textContent = obj.label;
      if (this.missionProgressPill) this.missionProgressPill.textContent = stepLabel;
      if (this.missionDistBadge) {
        this.missionDistBadge.textContent =
          missionState.distMeters !== null ? `${missionState.distMeters}m` : obj.destinationLabel || '--';
      }
    } else if (missionState.nextAvailable) {
      const next = missionState.nextAvailable;
      this.missionActiveName.textContent = `AVAILABLE: ${next.name}`;
      this.missionObjText.textContent = `Talk to ${next.giverName} (${next.giverAddress}) or open Missions [J]`;
      if (this.missionProgressPill) {
        this.missionProgressPill.textContent = `${p.completedCount} / ${p.totalCount} Done`;
      }
      if (this.missionDistBadge) {
        this.missionDistBadge.textContent =
          missionState.distMeters !== null ? `${missionState.distMeters}m` : next.giverAddress;
      }
    } else {
      this.missionActiveName.textContent = 'STORYLINE COMPLETE';
      this.missionObjText.textContent = 'You completed "A New Life in Oakwood"! Free roam unlocked.';
      if (this.missionProgressPill) {
        this.missionProgressPill.textContent = `${p.completedCount} / ${p.totalCount} Done`;
      }
      if (this.missionDistBadge) this.missionDistBadge.textContent = '★';
    }
  }

  update(
    player,
    input,
    collisionSystem,
    cameraYaw,
    graphicsManager = null,
    clockText = null,
    trafficSignals = null,
    missionManager = null
  ) {
    const hpPct = (player.health / player.maxHealth) * 100;
    const stamPct = (player.stamina / player.maxStamina) * 100;
    this.healthFill.style.width = `${hpPct}%`;
    this.healthValue.textContent = Math.round(player.health);
    this.staminaFill.style.width = `${stamPct}%`;
    this.staminaValue.textContent = Math.round(player.stamina);

    this.statusBadge.textContent = player.statusText;
    if (this.clockBadge && clockText) {
      this.clockBadge.textContent = clockText;
    }
    this.zoneLabel.textContent = player.currentZone;
    this.coordsRow.textContent = `X: ${player.position.x.toFixed(1)} · Y: ${player.position.y.toFixed(1)} · Z: ${player.position.z.toFixed(1)}`;
    if (graphicsManager) {
      this.updateGraphicsStats(graphicsManager);
    }

    const isDriving = Boolean(player.currentVehicle);
    this.hudRoot.classList.toggle('driving-mode', isDriving);
    this.hudRoot.classList.toggle('aiming-mode', !isDriving && Boolean(player.isAiming));

    // Combat damage vignette & defeat banner
    if (this.damageVignette) {
      const lowHpPulse = player.health > 0 && player.health < 30 ? 0.32 : 0;
      const flashAlpha = Math.min(0.85, (player.damageFlashTimer || 0) * 2.2);
      this.damageVignette.style.opacity = String(Math.max(lowHpPulse, flashAlpha));
    }
    this.defeatBanner?.classList.toggle('hidden', player.combatAction !== 'defeated');

    // Combat & Weapon HUD (shown only when armed, aiming, blocking, or actively in combat)
    const wState = player.weaponManager?.getHudState();
    const showCombatHud =
      !isDriving &&
      wState &&
      (wState.equippedId !== 'unarmed' ||
        player.isAiming ||
        player.isBlocking ||
        Boolean(player.combatAction) ||
        (player.combatEngagedTimer || 0) > 0);
    if (this.combatHud) {
      this.combatHud.classList.toggle('hidden', !showCombatHud);
      if (showCombatHud) {
        if (this.weaponCategory) this.weaponCategory.textContent = wState.category.toUpperCase();
        if (this.weaponName) this.weaponName.textContent = wState.name;
        if (this.combatStateBadge) {
          this.combatStateBadge.textContent = wState.isReloading
            ? 'RELOAD'
            : player.isAiming
              ? 'AIMING'
              : player.isBlocking
                ? 'GUARD'
                : player.combatAction === 'dodge'
                  ? 'DODGE'
                  : (player.combatEngagedTimer || 0) > 0
                    ? 'COMBAT'
                    : 'READY';
        }
        if (this.ammoReadout) {
          this.ammoReadout.classList.toggle('hidden', !wState.isRanged);
          if (wState.isRanged) {
            this.ammoClip.textContent = wState.clip;
            this.ammoReserve.textContent = wState.reserve;
          }
        }
        if (this.reloadBarGroup) {
          this.reloadBarGroup.classList.toggle('hidden', !wState.isReloading);
          if (wState.isReloading) {
            const pct = Math.round(wState.reloadProgress * 100);
            this.reloadFill.style.width = `${pct}%`;
            this.reloadPct.textContent = `${pct}%`;
          }
        }
        for (const pill of this.weaponSlotPills) {
          const slotNum = Number(pill.dataset.slot);
          const info = wState.unlockedSlots.find((u) => u.slot === slotNum);
          pill.classList.toggle('unlocked', Boolean(info?.unlocked));
          pill.classList.toggle('active', Boolean(info?.active));
        }
      }
    }

    if (this.touchReloadBtn && wState) {
      this.touchReloadBtn.classList.toggle('hidden', !wState.isRanged);
    }
    if (this.touchAimBtn && wState) {
      this.touchAimBtn.textContent = wState.isRanged ? 'AIM' : 'BLOCK';
      this.touchAimBtn.classList.toggle('active', Boolean(input.virtualCombat?.aim));
    }

    if (player.currentVehicle) {
      const stats = player.currentVehicle.getDriveHudState();
      const vType = player.currentVehicle.type;
      const isHeli = vType === 'helicopter';
      const isPlane = vType === 'airplane';
      const isShip = vType === 'ship';
      const isAir = isHeli || isPlane;
      this.vehicleHud.classList.remove('hidden');
      if (this.vehicleCategory) {
        this.vehicleCategory.textContent = isAir
          ? `${stats.categoryLabel} · ALT ${Math.round(Math.max(0, player.position.y))}m`
          : stats.categoryLabel;
      }
      this.vehicleName.textContent = stats.modelName;
      this.speedValue.textContent = stats.kmh;

      if (this.gearBadge) {
        this.gearBadge.textContent = stats.gear;
        this.gearBadge.className = 'gear-badge';
        if (stats.gear === 'R') this.gearBadge.classList.add('gear-reverse');
        else if (stats.gear === 'D' || stats.gear === 'AIR' || stats.gear === 'NAV') {
          this.gearBadge.classList.add('gear-drive');
        } else if (
          stats.gear === 'P' ||
          stats.gear === 'PAD' ||
          stats.gear === 'GEAR' ||
          stats.gear === 'IDLE' ||
          stats.gear === 'LAND'
        ) {
          this.gearBadge.classList.add('gear-park');
        }
      }

      const hintMode = isHeli ? 'heli' : isPlane ? 'plane' : isShip ? 'ship' : 'ground';
      if (this.vehicleHint && this._lastVehicleHintMode !== hintMode) {
        this._lastVehicleHintMode = hintMode;
        if (hintMode === 'heli') {
          this.vehicleHint.innerHTML =
            '<kbd>W/S</kbd> Fly · <kbd>A/D</kbd> Turn · <kbd>SPACE</kbd> Up · <kbd>SHIFT/C</kbd> Down · <kbd>L</kbd> Land · <kbd>E</kbd> Exit';
        } else if (hintMode === 'plane') {
          this.vehicleHint.innerHTML =
            '<kbd>W/S</kbd> Throttle · <kbd>A/D</kbd> Bank · <kbd>SPACE</kbd> Climb · <kbd>SHIFT/C</kbd> Down · <kbd>L</kbd> Land · <kbd>E</kbd> Exit';
        } else if (hintMode === 'ship') {
          this.vehicleHint.innerHTML =
            '<kbd>W/S</kbd> Thrust · <kbd>A/D</kbd> Rudder · <kbd>SPACE</kbd> Brake · <kbd>H</kbd> Horn · <kbd>E</kbd> Exit';
        } else {
          this.vehicleHint.innerHTML =
            '<kbd>W/S</kbd> Gas/Rev · <kbd>A/D</kbd> Steer · <kbd>SPACE</kbd> Brake · <kbd>H</kbd> Horn · <kbd>E</kbd> Exit';
        }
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

      this.touchSprintBtn.textContent = isAir ? 'DOWN' : 'BRAKE';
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
        const promptText =
          typeof player.nearbyInteractable.prompt === 'function'
            ? player.nearbyInteractable.prompt()
            : (player.nearbyInteractable.prompt || '');
        this.touchInteractBtn.textContent = promptText.startsWith('Fly ')
          ? 'FLY'
          : promptText.startsWith('Sail ')
            ? 'SAIL'
            : promptText.startsWith('Drive ')
              ? 'DRIVE'
              : promptText.includes('Door')
                ? 'DOOR'
                : promptText.startsWith('Greet ') ||
                    promptText.startsWith('Talk ') ||
                    promptText.startsWith('Deliver ') ||
                    promptText.startsWith('Help ') ||
                    promptText.startsWith('Mission:')
                  ? 'TALK'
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
      const promptText =
        typeof player.nearbyInteractable.prompt === 'function'
          ? player.nearbyInteractable.prompt()
          : (player.nearbyInteractable.prompt || '');
      this.interactionText.textContent = promptText;
      this.interactionPrompt.classList.remove('hidden');
    } else {
      this.interactionPrompt.classList.add('hidden');
    }

    if (missionManager) {
      const mState = missionManager.getHudState(player.position);
      this._updateMissionHUD(mState);
      if (this.journalOverlay && !this.journalOverlay.classList.contains('hidden')) {
        this.renderJournal(mState);
      }
    }

    this._renderMinimap(player, collisionSystem, cameraYaw, trafficSignals, missionManager);
  }

  _renderMinimap(player, collisionSystem, cameraYaw, trafficSignals = null, missionManager = null) {
    const ctx = this.minimapCtx;
    const w = this.minimapCanvas.width;
    const h = this.minimapCanvas.height;
    const scale = 0.9;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#202630';
    ctx.fillRect(0, 0, w, h);

    const cx = w / 2;
    const cy = h / 2;

    const toMapX = (wx) => cx + (wx - player.position.x) * scale;
    const toMapY = (wz) => cy + (wz - player.position.z) * scale;

    const footprints = collisionSystem.minimapFootprints;
    const drawLayer = (matchFn) => {
      for (let i = 0; i < footprints.length; i++) {
        const f = footprints[i];
        if (!matchFn(f.type)) continue;
        const rx = toMapX(f.x - f.width / 2);
        const ry = toMapY(f.z - f.depth / 2);
        const rw = f.width * scale;
        const rd = f.depth * scale;

        if (f.type === 'water') {
          ctx.fillStyle = '#0e7490';
          ctx.fillRect(rx, ry, rw, rd);
        } else if (f.type === 'sand') {
          ctx.fillStyle = '#d6bd84';
          ctx.fillRect(rx, ry, rw, rd);
        } else if (f.type === 'park') {
          ctx.fillStyle = '#2d7a47';
          ctx.fillRect(rx, ry, rw, rd);
          ctx.strokeStyle = '#1e5430';
          ctx.lineWidth = 1;
          ctx.strokeRect(rx, ry, rw, rd);
        } else if (f.type === 'sidewalk') {
          ctx.fillStyle = '#365234';
          ctx.fillRect(rx, ry, rw, rd);
        } else if (f.type === 'bridge') {
          ctx.fillStyle = '#64748b';
          ctx.fillRect(rx, ry, rw, rd);
          ctx.strokeStyle = '#cbd5e1';
          ctx.lineWidth = 1;
          ctx.strokeRect(rx, ry, rw, rd);
        } else {
          ctx.fillStyle = '#9c8f80';
          ctx.fillRect(rx, ry, rw, rd);
          ctx.strokeStyle = '#62594f';
          ctx.lineWidth = 1;
          ctx.strokeRect(rx, ry, rw, rd);
        }
      }
    };

    drawLayer((t) => t === 'water' || t === 'sand');
    drawLayer((t) => t === 'sidewalk' || t === 'park');
    drawLayer((t) => t === 'bridge');
    drawLayer((t) => t !== 'water' && t !== 'sand' && t !== 'sidewalk' && t !== 'park' && t !== 'bridge');

    for (const v of collisionSystem.vehicles) {
      const vx = toMapX(v.position.x);
      const vz = toMapY(v.position.z);
      ctx.save();
      ctx.translate(vx, vz);
      ctx.rotate(-v.yaw);
      if (v.type === 'helicopter') {
        ctx.fillStyle = '#38bdf8';
        const hs = 3.4 * scale;
        ctx.fillRect(-hs / 2, -hs / 2, hs, hs);
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-hs * 0.7, 0);
        ctx.lineTo(hs * 0.7, 0);
        ctx.moveTo(0, -hs * 0.7);
        ctx.lineTo(0, hs * 0.7);
        ctx.stroke();
      } else if (v.type === 'airplane') {
        ctx.fillStyle = '#f8fafc';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1;
        const pw = 10.5 * scale;
        const pl = 11.5 * scale;
        ctx.beginPath();
        ctx.moveTo(0, -pl * 0.55);
        ctx.lineTo(pw * 0.52, pl * 0.12);
        ctx.lineTo(0, pl * 0.02);
        ctx.lineTo(-pw * 0.52, pl * 0.12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (v.type === 'ship') {
        ctx.fillStyle = '#0ea5e9';
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 1;
        const sw = 5.4 * scale;
        const sl = 15.5 * scale;
        ctx.fillRect(-sw / 2, -sl / 2, sw, sl);
        ctx.strokeRect(-sw / 2, -sl / 2, sw, sl);
      } else {
        ctx.fillStyle = v.isTraffic
          ? '#fb923c'
          : v.variant === 'bus'
            ? '#0284c7'
            : v.type === 'bike'
              ? '#38bdf8'
              : '#f59e0b';
        const vw = (v.type === 'bike' ? 1.4 : v.variant === 'bus' ? 2.6 : 2.3) * scale;
        const vl = (v.type === 'bike' ? 2.6 : v.variant === 'bus' ? 8.2 : 4.4) * scale;
        ctx.fillRect(-vw / 2, -vl / 2, vw, vl);
      }
      ctx.restore();
    }

    // Signalized intersection indicator dots on minimap
    if (trafficSignals) {
      const colorFor = (st) => (st === 'green' ? '#22c55e' : st === 'yellow' ? '#f59e0b' : '#ef4444');
      const sigMarkers = [
        { x: -38, z: 0, st: trafficSignals.ewState },
        { x: 38, z: 0, st: trafficSignals.ewState },
        { x: 16.5, z: 0, st: trafficSignals.midVehicleState }
      ];
      for (const sm of sigMarkers) {
        ctx.fillStyle = colorFor(sm.st);
        ctx.beginPath();
        ctx.arc(toMapX(sm.x), toMapY(sm.z), 3.0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    for (const item of collisionSystem.interactables) {
      if (item.isEnabled && !item.isEnabled()) continue;
      const promptText = typeof item.prompt === 'function' ? item.prompt() : (item.prompt || '');
      if (
        promptText.startsWith('Drive ') ||
        promptText.startsWith('Greet ') ||
        promptText.includes('Door')
      ) {
        continue;
      }
      const ix = toMapX(item.position.x);
      const iy = toMapY(item.position.z);
      const isTransport = promptText.startsWith('Fly ') || promptText.startsWith('Sail ');
      ctx.fillStyle = isTransport ? '#38bdf8' : '#4ade80';
      ctx.beginPath();
      ctx.arc(ix, iy, isTransport ? 3.2 : 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Active neighborhood pedestrians
    if (collisionSystem.npcs) {
      ctx.fillStyle = '#c4b5fd';
      for (let i = 0; i < collisionSystem.npcs.length; i++) {
        const npc = collisionSystem.npcs[i];
        if (!npc.active) continue;
        const nx = toMapX(npc.position.x);
        const ny = toMapY(npc.position.z);
        ctx.beginPath();
        ctx.arc(nx, ny, 2.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Stage 7 Mission Markers on Minimap (Gold = Available Giver, Cyan = Active Objective)
    if (missionManager) {
      const markers = missionManager.getMinimapMarkers();
      for (const mk of markers) {
        const mx = Math.max(8, Math.min(w - 8, toMapX(mk.x)));
        const my = Math.max(8, Math.min(h - 8, toMapY(mk.z)));
        ctx.fillStyle = mk.type === 'active' ? '#38bdf8' : '#fbbf24';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(mx, my, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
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
