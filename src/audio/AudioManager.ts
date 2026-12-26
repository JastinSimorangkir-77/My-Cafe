import * as THREE from 'three';
import { DEFAULT_AUDIO_SETTINGS, type AudioSettingsSave } from '../core/SaveSystem';

export type MusicMood = 'menu' | 'cozy' | 'buka' | 'jam_sibuk' | 'tutup' | 'somber' | 'silent';

/**
 * Audio prosedural Web Audio API dengan 5 GainNode bus terpisah:
 * Master, Backsound (music), Efek (sfx), Ambient, dan UI.
 * Mendukung smooth gain ramp, ducking saat fanfare naik level, positional 3D,
 * serta auto-suspend saat tab tidak aktif.
 */
export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private uiGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private settings: AudioSettingsSave = { ...DEFAULT_AUDIO_SETTINGS };
  private musicMood: MusicMood = 'menu';
  private unlocked = false;
  private musicTimerId: number | null = null;
  private chordStep = 0;

  private readonly cozyChords: number[][] = [
    [174.61, 220.0, 261.63, 329.63],
    [164.81, 196.0, 246.94, 293.66],
    [146.83, 174.61, 220.0, 261.63],
    [130.81, 196.0, 246.94, 329.63],
  ];

  private readonly rushChords: number[][] = [
    [196.0, 246.94, 293.66, 369.99],
    [174.61, 220.0, 261.63, 329.63],
    [164.81, 196.0, 246.94, 329.63],
    [146.83, 220.0, 261.63, 329.63],
  ];

  private readonly somberChords: number[][] = [
    [146.83, 174.61, 220.0],
    [110.0, 164.81, 196.0],
    [116.54, 174.61, 233.08],
    [110.0, 164.81, 220.0],
  ];

  private readonly cozyMelody: number[] = [
    523.25, 440.0, 392.0, 329.63, 349.23, 392.0, 440.0, 523.25,
  ];

  public unlock(): void {
    if (this.unlocked) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.musicGain = this.ctx.createGain();
    this.sfxGain = this.ctx.createGain();
    this.ambientGain = this.ctx.createGain();
    this.uiGain = this.ctx.createGain();

    this.musicGain.connect(this.masterGain);
    this.sfxGain.connect(this.masterGain);
    this.ambientGain.connect(this.masterGain);
    this.uiGain.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    this.applyBusVolumes(true);

    this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    this.startAmbientBed();
    this.startMusicLoop();
    this.unlocked = true;
  }

  public setTabSuspended(suspended: boolean): void {
    if (!this.ctx) return;
    if (suspended && this.ctx.state === 'running') {
      void this.ctx.suspend();
    } else if (!suspended && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public getSettings(): AudioSettingsSave {
    return { ...this.settings };
  }

  public applySettings(next: Partial<AudioSettingsSave>): void {
    this.settings = { ...this.settings, ...next };
    this.applyBusVolumes(false);
  }

  public setBusVolume(bus: keyof Omit<AudioSettingsSave, 'muted'>, value01: number): void {
    this.settings[bus] = Math.max(0, Math.min(1, value01));
    this.applyBusVolumes(false);
  }

  private applyBusVolumes(immediate: boolean): void {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain || !this.ambientGain || !this.uiGain) {
      return;
    }
    const now = this.ctx.currentTime;
    const tc = immediate ? 0.005 : 0.06;
    const moodMul = this.musicMood === 'silent' ? 0 : this.musicMood === 'somber' ? 0.72 : 1.0;

    this.masterGain.gain.setTargetAtTime(this.settings.muted ? 0 : this.settings.master, now, tc);
    this.musicGain.gain.setTargetAtTime(this.settings.music * 0.42 * moodMul, now, tc);
    this.sfxGain.gain.setTargetAtTime(this.settings.sfx, now, tc);
    this.ambientGain.gain.setTargetAtTime(this.settings.ambient * 0.09, now, tc);
    this.uiGain.gain.setTargetAtTime(this.settings.ui * 0.55, now, tc);
  }

  public setMuted(muted: boolean): void {
    this.settings.muted = muted;
    this.applyBusVolumes(false);
  }

  public isMuted(): boolean {
    return this.settings.muted;
  }

  public setMusicEnabled(enabled: boolean): void {
    this.settings.music = enabled ? Math.max(0.5, this.settings.music) : 0;
    this.applyBusVolumes(false);
  }

  public isMusicEnabled(): boolean {
    return this.settings.music > 0.01;
  }

  public setMusicMood(mood: MusicMood): void {
    this.musicMood = mood;
    this.applyBusVolumes(false);
  }

  /** Ducking backsound saat fanfare level-up berbunyi */
  public duckMusic(durationSec = 2.2): void {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const base = this.settings.music * 0.42;
    this.musicGain.gain.cancelScheduledValues(now);
    this.musicGain.gain.setTargetAtTime(base * 0.18, now, 0.08);
    this.musicGain.gain.setTargetAtTime(base, now + durationSec, 0.35);
  }

  public updateListener(camera: THREE.Camera): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const listener = this.ctx.listener;
    const pos = new THREE.Vector3();
    const fwd = new THREE.Vector3();
    camera.getWorldPosition(pos);
    camera.getWorldDirection(fwd);

    if (listener.positionX) {
      listener.positionX.value = pos.x;
      listener.positionY.value = pos.y;
      listener.positionZ.value = pos.z;
      listener.forwardX.value = fwd.x;
      listener.forwardY.value = fwd.y;
      listener.forwardZ.value = fwd.z;
      listener.upX.value = 0;
      listener.upY.value = 1;
      listener.upZ.value = 0;
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private createSfxPanner(pos?: THREE.Vector3): AudioNode | null {
    if (!this.ctx || !this.sfxGain) return null;
    if (!pos || typeof this.ctx.createPanner !== 'function') {
      return this.sfxGain;
    }
    const panner = this.ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = 1.6;
    panner.maxDistance = 14;
    panner.rolloffFactor = 1.1;
    panner.positionX.value = pos.x;
    panner.positionY.value = pos.y;
    panner.positionZ.value = pos.z;
    panner.connect(this.sfxGain);
    return panner;
  }

  private startAmbientBed(): void {
    if (!this.ctx || !this.ambientGain || !this.noiseBuffer) return;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 410;
    filter.Q.value = 0.6;

    src.connect(filter);
    filter.connect(this.ambientGain);
    src.start();
  }

  private startMusicLoop(): void {
    if (this.musicTimerId !== null) return;
    const playStep = () => {
      if (!this.ctx || !this.musicGain || this.settings.muted || this.settings.music <= 0.01 || this.musicMood === 'silent') {
        return;
      }
      if (this.ctx.state !== 'running') return;

      const now = this.ctx.currentTime;
      const isSomber = this.musicMood === 'somber';
      const isRush = this.musicMood === 'jam_sibuk';
      const chords = isSomber ? this.somberChords : isRush ? this.rushChords : this.cozyChords;
      const chord = chords[this.chordStep % chords.length];
      const dur = isSomber ? 3.2 : isRush ? 2.2 : 2.75;

      const chordFilter = this.ctx.createBiquadFilter();
      chordFilter.type = 'lowpass';
      chordFilter.frequency.value = isSomber ? 600 : isRush ? 1180 : 960;
      chordFilter.connect(this.musicGain);

      chord.forEach((freq, i) => {
        const osc = this.ctx!.createOscillator();
        const g = this.ctx!.createGain();
        osc.type = i === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, now);

        const start = now + i * 0.04;
        g.gain.setValueAtTime(0.0001, start);
        g.gain.linearRampToValueAtTime(isSomber ? 0.1 : 0.12, start + 0.14);
        g.gain.exponentialRampToValueAtTime(0.0008, start + dur);

        osc.connect(g);
        g.connect(chordFilter);
        osc.start(start);
        osc.stop(start + dur + 0.08);
      });

      if (!isSomber && this.musicMood !== 'tutup') {
        const noteIdx = (this.chordStep * 2) % this.cozyMelody.length;
        const melCount = isRush ? 3 : 2;
        for (let offset = 0; offset < melCount; offset++) {
          const melFreq = this.cozyMelody[(noteIdx + offset) % this.cozyMelody.length];
          const mStart = now + 0.45 + offset * (isRush ? 0.66 : 0.92);
          const osc = this.ctx!.createOscillator();
          const g = this.ctx!.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(melFreq, mStart);
          g.gain.setValueAtTime(0.0001, mStart);
          g.gain.linearRampToValueAtTime(0.075, mStart + 0.04);
          g.gain.exponentialRampToValueAtTime(0.0006, mStart + 0.85);
          osc.connect(g);
          g.connect(this.musicGain!);
          osc.start(mStart);
          osc.stop(mStart + 0.92);
        }
      }

      this.chordStep += 1;
    };

    playStep();
    this.musicTimerId = window.setInterval(playStep, 2600);
  }

  public playUiClick(): void {
    if (!this.ctx || !this.uiGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.05);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(g);
    g.connect(this.uiGain);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  public playLevelUpFanfare(): void {
    if (!this.ctx || !this.uiGain || this.settings.muted) return;
    this.duckMusic(2.3);
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const start = now + i * 0.11;
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.24, start + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0008, start + 0.72);
      osc.connect(g);
      g.connect(this.uiGain!);
      osc.start(start);
      osc.stop(start + 0.78);
    });
  }

  public playClockTick(isTock = false): void {
    if (!this.ctx || this.settings.muted) return;
    const dest = this.createSfxPanner();
    if (!dest) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isTock ? 920 : 1180, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.035);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  public playFootstep(sprinting = false): void {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(sprinting ? 145 : 118, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.055);
    g.gain.setValueAtTime(sprinting ? 0.055 : 0.036, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  public playDoorBell(pos?: THREE.Vector3): void {
    if (!this.ctx || this.settings.muted) return;
    const dest = this.createSfxPanner(pos);
    if (!dest) return;
    const now = this.ctx.currentTime;
    [1318.5, 1975.5].forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.06);
      gain.gain.setValueAtTime(0.001, now + i * 0.06);
      gain.gain.linearRampToValueAtTime(0.14 / (i + 1), now + i * 0.06 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + i * 0.06 + 0.65);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(now + i * 0.06);
      osc.stop(now + i * 0.06 + 0.7);
    });
  }

  public playCashRegister(pos?: THREE.Vector3): void {
    if (!this.ctx || this.settings.muted) return;
    const dest = this.createSfxPanner(pos);
    if (!dest) return;
    const now = this.ctx.currentTime;
    [988, 1319, 1760].forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.055);
      gain.gain.setValueAtTime(0.001, now + idx * 0.055);
      gain.gain.linearRampToValueAtTime(0.13, now + idx * 0.055 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + idx * 0.055 + 0.28);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.32);
    });
  }

  public playGrinder(pos?: THREE.Vector3, duration = 0.75): void {
    if (!this.ctx || !this.noiseBuffer || this.settings.muted) return;
    const dest = this.createSfxPanner(pos);
    if (!dest) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const band = this.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.setValueAtTime(360, now);
    band.Q.value = 1.8;

    const hum = this.ctx.createOscillator();
    hum.type = 'sawtooth';
    hum.frequency.setValueAtTime(118, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(band);
    band.connect(gain);
    hum.connect(gain);
    gain.connect(dest);

    src.start(now);
    hum.start(now);
    src.stop(now + duration + 0.05);
    hum.stop(now + duration + 0.05);
  }

  public playEspressoSteam(pos?: THREE.Vector3, duration = 1.0): void {
    if (!this.ctx || !this.noiseBuffer || this.settings.muted) return;
    const dest = this.createSfxPanner(pos);
    if (!dest) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(1850, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.12, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(hp);
    hp.connect(gain);
    gain.connect(dest);

    src.start(now);
    src.stop(now + duration + 0.06);
  }

  public playCupClink(pos?: THREE.Vector3): void {
    if (!this.ctx || this.settings.muted) return;
    const dest = this.createSfxPanner(pos);
    if (!dest) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1640, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.07);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playError(): void {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.linearRampToValueAtTime(165, now + 0.16);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  public dispose(): void {
    if (this.musicTimerId !== null) {
      clearInterval(this.musicTimerId);
      this.musicTimerId = null;
    }
    this.ctx?.close().catch(() => {});
    this.ctx = null;
  }
}
