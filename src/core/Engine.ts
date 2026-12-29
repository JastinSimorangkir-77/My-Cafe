import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { PALETTE, type QualityPreset } from '../config/balance';
import { getClampedPixelRatio, getQualityProfile } from './GraphicsSettings';

export type GradingMood = 'pagi' | 'siang' | 'sore' | 'malam' | 'hujan' | 'flashback';

interface GradingTarget {
  bg: number;
  fog: number;
  fogDensity: number;
  exposure: number;
}

const GRADING_PRESETS: Record<GradingMood, GradingTarget> = {
  pagi: { bg: 0xecd4b3, fog: 0xebd3b0, fogDensity: 0.018, exposure: 1.08 },
  siang: { bg: 0xd9e4e8, fog: 0xd8e0e2, fogDensity: 0.014, exposure: 1.04 },
  sore: { bg: 0xd89f79, fog: 0xc99272, fogDensity: 0.02, exposure: 1.0 },
  malam: { bg: 0x262129, fog: 0x241f27, fogDensity: 0.028, exposure: 0.84 },
  hujan: { bg: 0x6f7a80, fog: 0x657077, fogDensity: 0.036, exposure: 0.88 },
  flashback: { bg: 0x6e7378, fog: 0x666b70, fogDensity: 0.03, exposure: 0.78 },
};

export class Engine {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public quality: QualityPreset;

  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private canvas: HTMLCanvasElement;
  private width = 1;
  private height = 1;
  private gradingMood: GradingMood = 'pagi';
  private readonly targetBgColor = new THREE.Color(PALETTE.fogWarm);
  private readonly fogRef: THREE.FogExp2;

  constructor(canvas: HTMLCanvasElement, initialQuality: QualityPreset) {
    this.canvas = canvas;
    this.quality = initialQuality;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(PALETTE.fogWarm);
    this.fogRef = new THREE.FogExp2(PALETTE.fogWarm, 0.02);
    this.scene.fog = this.fogRef;

    this.camera = new THREE.PerspectiveCamera(68, 16 / 9, 0.08, 60);
    this.camera.rotation.order = 'YXZ';

    this.initPostProcessing();
    this.applyQuality(initialQuality);
    this.resize();
  }

  private initPostProcessing(): void {
    const composer = new EffectComposer(this.renderer);
    const renderPass = new RenderPass(this.scene, this.camera);
    const bloomPass = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.14, 0.3, 0.93);
    const outputPass = new OutputPass();

    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    composer.addPass(outputPass);

    this.composer = composer;
    this.bloomPass = bloomPass;
  }

  public applyQuality(preset: QualityPreset): void {
    this.quality = preset;
    const profile = getQualityProfile(preset);

    this.renderer.shadowMap.enabled = profile.shadows;
    this.renderer.setPixelRatio(getClampedPixelRatio(preset));

    if (this.bloomPass) {
      this.bloomPass.enabled = profile.bloom;
      this.bloomPass.strength = profile.bloomStrength;
      this.bloomPass.radius = profile.bloomRadius;
      this.bloomPass.threshold = profile.bloomThreshold;
    }

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.DirectionalLight && obj.castShadow) {
        const size = profile.shadowMapSize;
        if (obj.shadow.mapSize.x !== size || obj.shadow.mapSize.y !== size) {
          obj.shadow.mapSize.set(size, size);
          if (obj.shadow.map) {
            obj.shadow.map.dispose();
            obj.shadow.map = null;
          }
        }
      }
    });

    this.resize();
  }

  public resize(): void {
    const parent = this.canvas.parentElement;
    const w = Math.max(1, parent ? parent.clientWidth : window.innerWidth);
    const h = Math.max(1, parent ? parent.clientHeight : window.innerHeight);

    this.width = w;
    this.height = h;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();

    const pixelRatio = getClampedPixelRatio(this.quality);
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(w, h, false);

    if (this.composer) {
      this.composer.setPixelRatio(pixelRatio);
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(w, h);
    }
  }

  public getSize(): { width: number; height: number } {
    return { width: this.width, height: this.height };
  }

  public getRenderStats(): { drawCalls: number; triangles: number } {
    return {
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
    };
  }

  public setGradingMood(mood: GradingMood): void {
    this.gradingMood = mood;
  }

  public updateGrading(dt: number): void {
    const preset = GRADING_PRESETS[this.gradingMood];
    const alpha = Math.min(1, dt * 1.4);
    const lowFogBoost = this.quality === 'low' ? 1.45 : 1.0;

    this.targetBgColor.setHex(preset.bg);
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.lerp(this.targetBgColor, alpha);
    }
    this.fogRef.color.lerp(new THREE.Color(preset.fog), alpha);
    this.fogRef.density = THREE.MathUtils.lerp(
      this.fogRef.density,
      preset.fogDensity * lowFogBoost,
      alpha
    );
    this.renderer.toneMappingExposure = THREE.MathUtils.lerp(
      this.renderer.toneMappingExposure,
      preset.exposure,
      alpha
    );
  }

  public render(): void {
    const profile = getQualityProfile(this.quality);
    if (profile.bloom && this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  public dispose(): void {
    this.composer?.dispose();
    this.renderer.dispose();
  }
}
