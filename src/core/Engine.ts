import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { PALETTE, type QualityPreset } from '../config/balance';
import { getClampedPixelRatio, getQualityProfile } from './GraphicsSettings';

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
    this.scene.fog = new THREE.FogExp2(PALETTE.fogWarm, 0.032);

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
