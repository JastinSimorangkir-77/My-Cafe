import * as THREE from 'three';
import type { AudioManager } from '../audio/AudioManager';

export interface CinematicSceneBeat {
  title: string;
  subtitle: string;
  durationSec: number;
  mood: 'somber' | 'silent' | 'cozy';
  cameraFrom: THREE.Vector3;
  cameraTo: THREE.Vector3;
  lookFrom: THREE.Vector3;
  lookTo: THREE.Vector3;
  filterCss: string;
}

const SCENES: CinematicSceneBeat[] = [
  {
    title: '1. Hari Terakhir',
    subtitle: '“Maaf, perusahaan harus melakukan pengurangan karyawan.” Surat itu menutup satu bab hidupku.',
    durationSec: 9.5,
    mood: 'somber',
    cameraFrom: new THREE.Vector3(1.1, 1.5, 1.2),
    cameraTo: new THREE.Vector3(0.45, 1.32, 0.3),
    lookFrom: new THREE.Vector3(0, 1.05, -1.65),
    lookTo: new THREE.Vector3(0.2, 1.05, -1.65),
    filterCss: 'saturate(0.32) brightness(0.76) hue-rotate(-14deg)',
  },
  {
    title: '2. Sunyi',
    subtitle: 'Malam itu hanya terdengar detak jam. Sisa tabungan di meja terasa begitu tipis.',
    durationSec: 9.0,
    mood: 'silent',
    cameraFrom: new THREE.Vector3(-2.4, 1.55, 2.2),
    cameraTo: new THREE.Vector3(-1.8, 1.48, 1.4),
    lookFrom: new THREE.Vector3(-2.75, 0.9, 1.55),
    lookTo: new THREE.Vector3(-2.75, 0.85, 1.55),
    filterCss: 'saturate(0.22) brightness(0.68)',
  },
  {
    title: '3. Melepas',
    subtitle: 'Motor, TV, dan barang kesayangan dilepas satu per satu. Semua demi satu kesempatan baru.',
    durationSec: 9.5,
    mood: 'somber',
    cameraFrom: new THREE.Vector3(3.4, 1.9, 2.8),
    cameraTo: new THREE.Vector3(2.2, 1.55, 0.9),
    lookFrom: new THREE.Vector3(0, 1.1, -1.6),
    lookTo: new THREE.Vector3(-1.2, 1.2, -1.6),
    filterCss: 'saturate(0.48) brightness(0.84) sepia(0.18)',
  },
  {
    title: '4. Ruko Kosong',
    subtitle: 'Pintu dibuka perlahan. Cahaya pagi menembus debu di ruangan yang masih sunyi.',
    durationSec: 10.0,
    mood: 'cozy',
    cameraFrom: new THREE.Vector3(0.0, 1.58, 5.1),
    cameraTo: new THREE.Vector3(0.0, 1.62, 2.6),
    lookFrom: new THREE.Vector3(0.0, 1.35, -1.6),
    lookTo: new THREE.Vector3(0.0, 1.28, -1.6),
    filterCss: 'saturate(0.82) brightness(0.96) sepia(0.12)',
  },
  {
    title: '5. Mulai dari Nol',
    subtitle: 'Meja dirapikan, mesin kopi menyala hangat. Papan “My Cafe” akhirnya bersinar.',
    durationSec: 10.0,
    mood: 'cozy',
    cameraFrom: new THREE.Vector3(-2.2, 1.75, 3.0),
    cameraTo: new THREE.Vector3(0.0, 1.62, 2.75),
    lookFrom: new THREE.Vector3(0.0, 1.35, -1.65),
    lookTo: new THREE.Vector3(0.0, 1.32, -1.65),
    filterCss: 'saturate(1.06) brightness(1.02)',
  },
];

export class OpeningCinematic {
  private readonly overlayEl = document.getElementById('cinematic-overlay')!;
  private readonly titleEl = document.getElementById('cinematic-title')!;
  private readonly subtitleEl = document.getElementById('cinematic-subtitle')!;
  private readonly skipBtn = document.getElementById('btn-skip-cinematic')!;
  private readonly canvas: HTMLCanvasElement;
  private readonly audio: AudioManager;
  private readonly onComplete: () => void;

  private active = false;
  private sceneIdx = 0;
  private sceneElapsed = 0;
  private tickTimer = 0;
  private tickParity = false;

  constructor(
    canvas: HTMLCanvasElement,
    audio: AudioManager,
    onComplete: () => void
  ) {
    this.canvas = canvas;
    this.audio = audio;
    this.onComplete = onComplete;
    this.skipBtn.addEventListener('click', () => this.finish());
  }

  public isActive(): boolean {
    return this.active;
  }

  public start(): void {
    this.active = true;
    this.sceneIdx = 0;
    this.sceneElapsed = 0;
    this.tickTimer = 0.25;
    this.overlayEl.classList.remove('hidden');
    this.applySceneHeader();
    this.audio.setMusicMood(SCENES[0].mood);
  }

  private applySceneHeader(): void {
    const s = SCENES[this.sceneIdx];
    this.titleEl.textContent = s.title;
    this.subtitleEl.textContent = '';
    this.canvas.style.filter = s.filterCss;
    this.audio.setMusicMood(s.mood);
  }

  public update(dt: number, camera: THREE.PerspectiveCamera): void {
    if (!this.active) return;
    const s = SCENES[this.sceneIdx];
    this.sceneElapsed += dt;

    // Detak jam di adegan "Sunyi"
    if (s.mood === 'silent') {
      this.tickTimer -= dt;
      if (this.tickTimer <= 0) {
        this.audio.playClockTick(this.tickParity);
        this.tickParity = !this.tickParity;
        this.tickTimer = 0.88;
      }
    }

    const t = Math.min(1, this.sceneElapsed / s.durationSec);
    // Smooth ease-in-out
    const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

    camera.position.lerpVectors(s.cameraFrom, s.cameraTo, eased);
    const lookTarget = new THREE.Vector3().lerpVectors(s.lookFrom, s.lookTo, eased);
    camera.lookAt(lookTarget);

    // Subtitle typewriter
    const chars = Math.min(s.subtitle.length, Math.floor((this.sceneElapsed / (s.durationSec * 0.72)) * s.subtitle.length));
    this.subtitleEl.textContent = s.subtitle.slice(0, chars);

    if (this.sceneElapsed >= s.durationSec) {
      this.sceneIdx += 1;
      this.sceneElapsed = 0;
      if (this.sceneIdx >= SCENES.length) {
        this.finish();
      } else {
        this.applySceneHeader();
      }
    }
  }

  public finish(): void {
    if (!this.active) return;
    this.active = false;
    this.overlayEl.classList.add('hidden');
    this.canvas.style.filter = '';
    this.audio.setMusicMood('cozy');
    this.onComplete();
  }
}
