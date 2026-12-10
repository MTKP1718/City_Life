import * as THREE from 'three';

export const GRAPHICS_PRESETS = {
  low: {
    id: 'low',
    label: 'LOW',
    renderScale: 0.75,
    shadowQuality: 'low',
    foliageDensity: 0.35,
    viewDistance: 200,
    textureQuality: 'low',
    antialiasing: 'off',
    lodLevel: 'low'
  },
  medium: {
    id: 'medium',
    label: 'MEDIUM',
    renderScale: 0.85,
    shadowQuality: 'medium',
    foliageDensity: 0.7,
    viewDistance: 320,
    textureQuality: 'medium',
    antialiasing: 'auto',
    lodLevel: 'medium'
  },
  high: {
    id: 'high',
    label: 'HIGH',
    renderScale: 0.95,
    shadowQuality: 'high',
    foliageDensity: 1.0,
    viewDistance: 460,
    textureQuality: 'high',
    antialiasing: 'auto',
    lodLevel: 'high'
  }
};

/**
 * Evaluates PC/mobile hardware capabilities, recommends an initial preset,
 * stores active graphics settings (persisted to localStorage), and applies
 * changes across Renderer, Camera, Scene, Lighting, Textures, Foliage, and LODs.
 */
export class GraphicsManager {
  constructor(renderer) {
    this.renderer = renderer;
    this.scene = null;
    this.camera = null;
    this.cityBuilder = null;

    this.capabilities = this._detectCapabilities();
    this.recommendedPreset = this._computeRecommendedPreset(this.capabilities);

    const saved = this._loadSavedSettings();
    this.activePreset = saved?.preset || this.recommendedPreset;
    this.settings = saved?.settings
      ? { ...GRAPHICS_PRESETS[this.recommendedPreset], ...saved.settings }
      : { ...GRAPHICS_PRESETS[this.recommendedPreset] };

    this.fps = 60;
    this._frameCount = 0;
    this._fpsTimer = 0;
  }

  _detectCapabilities() {
    const isMobile = this.renderer.isMobile;
    const cores = navigator.hardwareConcurrency || (isMobile ? 4 : 6);
    const memoryGB = navigator.deviceMemory || (isMobile ? 4 : 8);
    const maxTexSize = this.renderer.instance.capabilities.maxTextureSize || 4096;
    const maxAnisotropy = this.renderer.instance.capabilities.getMaxAnisotropy();
    const hardwareMSAA = Boolean(this.renderer.instance.getContext().getContextAttributes()?.antialias);

    let gpuVendor = 'Standard WebGL GPU';
    try {
      const gl = this.renderer.instance.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) {
        gpuVendor = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || gpuVendor;
      }
    } catch {
      // Ignore restricted renderer info
    }

    return {
      isMobile,
      cores,
      memoryGB,
      maxTexSize,
      maxAnisotropy,
      hardwareMSAA,
      gpuVendor
    };
  }

  _computeRecommendedPreset(cap) {
    const isSoftwareGPU = /swiftshader|llvmpipe|software/i.test(cap.gpuVendor);
    if (isSoftwareGPU || cap.maxTexSize < 4096) {
      return 'low';
    }
    if (cap.isMobile) {
      return cap.cores >= 6 && cap.memoryGB >= 4 ? 'medium' : 'low';
    }
    if (cap.cores <= 4 || cap.memoryGB <= 4 || /intel.*(uhd|iris|hd graphics)/i.test(cap.gpuVendor)) {
      return 'medium';
    }
    return 'high';
  }

  attachTargets({ scene, camera, cityBuilder }) {
    this.scene = scene;
    this.camera = camera;
    this.cityBuilder = cityBuilder;
    this.applyAll();
  }

  applyPreset(presetId) {
    const preset = GRAPHICS_PRESETS[presetId];
    if (!preset) return;
    this.activePreset = presetId;
    this.settings = { ...preset };
    this._saveSettings();
    this.applyAll();
  }

  updateSetting(key, value) {
    this.settings[key] = value;
    this.activePreset = this._findMatchingPreset() || 'custom';
    this._saveSettings();
    this.applyAll();
  }

  _findMatchingPreset() {
    for (const [id, preset] of Object.entries(GRAPHICS_PRESETS)) {
      const matches =
        Math.abs(this.settings.renderScale - preset.renderScale) < 0.02 &&
        this.settings.shadowQuality === preset.shadowQuality &&
        Math.abs(this.settings.foliageDensity - preset.foliageDensity) < 0.02 &&
        Math.abs(this.settings.viewDistance - preset.viewDistance) < 5 &&
        this.settings.textureQuality === preset.textureQuality &&
        this.settings.antialiasing === preset.antialiasing &&
        this.settings.lodLevel === preset.lodLevel;
      if (matches) return id;
    }
    return null;
  }

  applyAll() {
    const s = this.settings;

    // 1. Render resolution & Antialiasing
    this.renderer.applyGraphicsSettings({
      renderScale: s.renderScale,
      shadowQuality: s.shadowQuality,
      antialiasing: s.antialiasing
    });

    // 2. View distance & atmospheric fog scaling
    if (this.camera) {
      this.camera.far = s.viewDistance >= 560 ? Math.max(760, s.viewDistance) : Math.max(260, Math.round(s.viewDistance * 1.36));
      this.camera.updateProjectionMatrix();
    }
    if (this.scene && this.scene.fog && this.scene.fog.isFogExp2) {
      // Scale fog smoothly with view distance so distant horizon & ocean stay clear
      const t = THREE.MathUtils.clamp((s.viewDistance - 200) / (560 - 200), 0, 1);
      this.scene.fog.density = THREE.MathUtils.lerp(0.0036, 0.0014, t);
    }

    // 3. Texture quality (anisotropy & mipmap filtering across all scene textures)
    this._applyTextureQuality(s.textureQuality);

    // 4. World subsystems: Shadow map, Foliage density, LOD distances
    if (this.cityBuilder) {
      this.cityBuilder.applyGraphicsSettings(s);
    }
  }

  _applyTextureQuality(quality) {
    if (!this.scene) return;
    const maxAniso = this.capabilities.maxAnisotropy || 1;
    const targetAniso =
      quality === 'high' ? Math.min(8, maxAniso) : quality === 'medium' ? Math.min(4, maxAniso) : 1;
    const minFilter =
      quality === 'low' ? THREE.LinearMipmapNearestFilter : THREE.LinearMipmapLinearFilter;

    const visited = new Set();
    this.scene.traverse((obj) => {
      if (!obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        for (const prop of ['map', 'roughnessMap', 'bumpMap', 'normalMap']) {
          const tex = mat[prop];
          if (tex && !visited.has(tex)) {
            visited.add(tex);
            if (tex.anisotropy !== targetAniso || tex.minFilter !== minFilter) {
              tex.anisotropy = targetAniso;
              tex.minFilter = minFilter;
              tex.needsUpdate = true;
            }
          }
        }
      }
    });
  }

  sampleFrame(dt) {
    this._frameCount += 1;
    this._fpsTimer += dt;
    if (this._fpsTimer >= 0.5) {
      this.fps = Math.round(this._frameCount / this._fpsTimer);
      this._frameCount = 0;
      this._fpsTimer = 0;
    }
  }

  getPerformanceStats() {
    const info = this.renderer.instance.info.render;
    return {
      fps: this.fps,
      drawCalls: info.calls,
      triangles: info.triangles
    };
  }

  _loadSavedSettings() {
    try {
      const raw = localStorage.getItem('pcl_graphics_v1');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  _saveSettings() {
    try {
      localStorage.setItem(
        'pcl_graphics_v1',
        JSON.stringify({ preset: this.activePreset, settings: this.settings })
      );
    } catch {
      // Ignore storage quota errors
    }
  }
}
