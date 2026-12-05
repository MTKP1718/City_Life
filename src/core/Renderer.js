import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { FXAAShader } from 'three/examples/jsm/shaders/FXAAShader.js';

/**
 * Configures and manages the Three.js WebGLRenderer, balanced PBR environment
 * reflections, dynamic resolution scaling, shadow modes, and optional FXAA/MSAA.
 */
export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.isMobile =
      window.matchMedia('(pointer: coarse)').matches ||
      ('ontouchstart' in window && navigator.maxTouchPoints > 0);

    this.maxPixelRatio = this.isMobile ? 1.35 : 1.75;
    this.renderScale = 1.0;
    this.antialiasingMode = 'auto';

    this.instance = new THREE.WebGLRenderer({
      canvas,
      antialias: !this.isMobile,
      powerPreference: 'high-performance'
    });

    this.hardwareMSAA = Boolean(this.instance.getContext().getContextAttributes()?.antialias);

    this.instance.setPixelRatio(this._computePixelRatio());
    this.instance.setSize(window.innerWidth, window.innerHeight, false);
    this.instance.shadowMap.enabled = true;
    this.instance.shadowMap.type = THREE.PCFSoftShadowMap;
    this.instance.toneMapping = THREE.ACESFilmicToneMapping;
    this.instance.toneMappingExposure = 0.96;
    this.instance.outputColorSpace = THREE.SRGBColorSpace;

    this.pmremGenerator = new THREE.PMREMGenerator(this.instance);
    this.envRenderTarget = this.pmremGenerator.fromScene(new RoomEnvironment(), 0.04);

    this.scene = null;
    this.camera = null;
    this.composer = null;
    this.fxaaPass = null;
    this.useFxaaComposer = false;

    this._onResize = this._onResize.bind(this);
    window.addEventListener('resize', this._onResize);
  }

  _computePixelRatio() {
    const base = Math.min(window.devicePixelRatio || 1, this.maxPixelRatio);
    return Math.max(0.6, base * this.renderScale);
  }

  attachScene(scene) {
    this.scene = scene;
    scene.environment = this.envRenderTarget.texture;
    scene.environmentIntensity = 0.52;
    this._syncComposer();
  }

  attachCamera(camera) {
    this.camera = camera;
    this._syncComposer();
    this._onResize();
  }

  applyGraphicsSettings({ renderScale, shadowQuality, antialiasing }) {
    if (renderScale !== undefined) {
      this.renderScale = THREE.MathUtils.clamp(renderScale, 0.6, 1.0);
    }

    if (shadowQuality !== undefined) {
      if (shadowQuality === 'off') {
        this.instance.shadowMap.enabled = false;
      } else {
        this.instance.shadowMap.enabled = true;
        this.instance.shadowMap.type =
          shadowQuality === 'low'
            ? THREE.BasicShadowMap
            : shadowQuality === 'medium'
              ? THREE.PCFShadowMap
              : THREE.PCFSoftShadowMap;
      }
      this.instance.shadowMap.needsUpdate = true;
    }

    if (antialiasing !== undefined) {
      this.antialiasingMode = antialiasing;
      // Use FXAA pass when explicitly requested, or in 'auto' mode if hardware MSAA isn't active
      this.useFxaaComposer =
        antialiasing === 'fxaa' || (antialiasing === 'auto' && !this.hardwareMSAA);
    }

    if (this.scene) {
      this.scene.environmentIntensity =
        shadowQuality === 'low' ? 0.38 : shadowQuality === 'medium' ? 0.48 : 0.54;
    }

    this._syncComposer();
    this._onResize();
  }

  _syncComposer() {
    if (!this.useFxaaComposer || !this.scene || !this.camera) {
      if (this.composer) {
        this.composer.dispose();
        this.composer = null;
        this.fxaaPass = null;
      }
      return;
    }

    if (!this.composer) {
      this.composer = new EffectComposer(this.instance);
      const renderPass = new RenderPass(this.scene, this.camera);
      this.fxaaPass = new ShaderPass(FXAAShader);
      const outputPass = new OutputPass();

      this.composer.addPass(renderPass);
      this.composer.addPass(this.fxaaPass);
      this.composer.addPass(outputPass);
    }
  }

  _onResize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const dpr = this._computePixelRatio();

    this.instance.setPixelRatio(dpr);
    this.instance.setSize(width, height, false);

    if (this.composer) {
      this.composer.setPixelRatio(dpr);
      this.composer.setSize(width, height);
    }
    if (this.fxaaPass) {
      this.fxaaPass.material.uniforms.resolution.value.set(
        1 / Math.max(1, width * dpr),
        1 / Math.max(1, height * dpr)
      );
    }

    if (this.camera) {
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
    }
  }

  render(scene, camera) {
    if (this.useFxaaComposer && this.composer && this.scene === scene && this.camera === camera) {
      // Keep render stats accumulated across RenderPass + FXAA passes instead of resetting on final quad
      this.instance.info.autoReset = false;
      this.instance.info.reset();
      this.composer.render();
    } else {
      this.instance.info.autoReset = true;
      this.instance.render(scene, camera);
    }
  }

  dispose() {
    window.removeEventListener('resize', this._onResize);
    this.composer?.dispose();
    this.envRenderTarget?.dispose();
    this.pmremGenerator?.dispose();
    this.instance.dispose();
  }
}
