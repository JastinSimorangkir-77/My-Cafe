import * as THREE from 'three';

export type MusicMood = 'cozy' | 'somber' | 'silent';

/**
 * Audio prosedural berbasis Web Audio API (tanpa file aset eksternal).
 * - Backsound musik cafe hangat (akord Rhodes lo-fi + melodi petikan lembut)
 * - Mood adaptif untuk cinematic pembuka (somber -> cozy)
 * - Positional audio 3D untuk grinder, mesin espresso, bel pintu, dan kasir
 * - Ambient ruangan cafe & detak jam untuk adegan pembuka
 */
export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private musicEnabled = true;
  private musicMood: MusicMood = 'cozy';
  private unlocked = false;
  private musicTimerId: number | null = null;
  private chordStep = 0;

  // Progresi akord hangat lo-fi cafe (Fmaj7 - Em7 - Dm7 - Cmaj7)
  private readonly cozyChords: number[][] = [
    [174.61, 220.0, 261.63, 329.63],
    [164.81, 196.0, 246.94, 293.66],
    [146.83, 174.61, 220.0, 261.63],
    [130.81, 196.0, 246.94, 329.63],
  ];

  // Progresi melankolis lambat untuk pembuka (Dm - Am - Bb - A)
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
    this.masterGain.gain.value = this.muted ? 0 : 0.78;
    this.masterGain.connect(this.ctx.destination);

    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = this.musicEnabled ? 0.34 : 0;
    this.musicGain.connect(this.masterGain);

    this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    this.startAmbientBed();
    this.startMusicLoop();
    this.unlocked = true;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.78, this.ctx.currentTime, 0.06);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(enabled ? 0.34 : 0, this.ctx.currentTime, 0.12);
    }
  }

  public isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  public setMusicMood(mood: MusicMood): void {
    this.musicMood = mood;
    if (this.musicGain && this.ctx) {
      const target = !this.musicEnabled ? 0 : mood === 'silent' ? 0 : mood === 'somber' ? 0.24 : 0.34;
      this.musicGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.35);
    }
    if (this.ambientGain && this.ctx) {
      const amb = mood === 'cozy' ? 0.042 : 0.015;
      this.ambientGain.gain.setTargetAtTime(amb, this.ctx.currentTime, 0.4);
    }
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

  private createPanner(pos?: THREE.Vector3): AudioNode | null {
    if (!this.ctx || !this.masterGain) return null;
    if (!pos || typeof this.ctx.createPanner !== 'function') {
      return this.masterGain;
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
    panner.connect(this.masterGain);
    return panner;
  }

  private startAmbientBed(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 400;
    filter.Q.value = 0.6;

    this.ambientGain = this.ctx.createGain();
    this.ambientGain.gain.value = 0.04;

    src.connect(filter);
    filter.connect(this.ambientGain);
    this.ambientGain.connect(this.masterGain);
    src.start();
  }

  private startMusicLoop(): void {
    if (this.musicTimerId !== null) return;
    const playStep = () => {
      if (!this.ctx || !this.musicGain || this.muted || !this.musicEnabled || this.musicMood === 'silent') {
        return;
      }
      if (this.ctx.state !== 'running') return;

      const now = this.ctx.currentTime;
      const isSomber = this.musicMood === 'somber';
      const chords = isSomber ? this.somberChords : this.cozyChords;
      const chord = chords[this.chordStep % chords.length];
      const dur = isSomber ? 3.2 : 2.75;

      // Akord elektrik piano hangat (low-passed sine/triangle)
      const chordFilter = this.ctx.createBiquadFilter();
      chordFilter.type = 'lowpass';
      chordFilter.frequency.value = isSomber ? 620 : 980;
      chordFilter.connect(this.musicGain);

      chord.forEach((freq, i) => {
        const osc = this.ctx!.createOscillator();
        const g = this.ctx!.createGain();
        osc.type = i === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, now);

        const start = now + i * 0.04;
        g.gain.setValueAtTime(0.0001, start);
        g.gain.linearRampToValueAtTime(isSomber ? 0.09 : 0.11, start + 0.14);
        g.gain.exponentialRampToValueAtTime(0.0008, start + dur);

        osc.connect(g);
        g.connect(chordFilter);
        osc.start(start);
        osc.stop(start + dur + 0.08);
      });

      // Melodi petikan lembut pada suasana cozy
      if (!isSomber) {
        const noteIdx = (this.chordStep * 2) % this.cozyMelody.length;
        [0, 1].forEach((offset) => {
          const melFreq = this.cozyMelody[(noteIdx + offset) % this.cozyMelody.length];
          const mStart = now + 0.55 + offset * 0.92;
          const osc = this.ctx!.createOscillator();
          const g = this.ctx!.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(melFreq, mStart);
          g.gain.setValueAtTime(0.0001, mStart);
          g.gain.linearRampToValueAtTime(0.065, mStart + 0.05);
          g.gain.exponentialRampToValueAtTime(0.0006, mStart + 0.95);
          osc.connect(g);
          g.connect(this.musicGain!);
          osc.start(mStart);
          osc.stop(mStart + 1.0);
        });
      }

      this.chordStep += 1;
    };

    playStep();
    this.musicTimerId = window.setInterval(playStep, 2800);
  }

  /** Detak jam untuk adegan sunyi pada opening cinematic */
  public playClockTick(isTock = false): void {
    if (!this.ctx || this.muted) return;
    const dest = this.createPanner();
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

  /** Bel kecil kuningan saat pintu dibuka/pelanggan masuk */
  public playDoorBell(pos?: THREE.Vector3): void {
    if (!this.ctx || this.muted) return;
    const dest = this.createPanner(pos);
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

  /** Suara kasir koin masuk */
  public playCashRegister(pos?: THREE.Vector3): void {
    if (!this.ctx || this.muted) return;
    const dest = this.createPanner(pos);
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

  /** Suara grinder bergetar menggiling biji kopi */
  public playGrinder(pos?: THREE.Vector3, duration = 0.75): void {
    if (!this.ctx || !this.noiseBuffer || this.muted) return;
    const dest = this.createPanner(pos);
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

  /** Suara uap dan pompa mesin espresso */
  public playEspressoSteam(pos?: THREE.Vector3, duration = 1.0): void {
    if (!this.ctx || !this.noiseBuffer || this.muted) return;
    const dest = this.createPanner(pos);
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

  /** Clink halus saat mengambil / menaruh gelas atau croissant */
  public playCupClink(pos?: THREE.Vector3): void {
    if (!this.ctx || this.muted) return;
    const dest = this.createPanner(pos);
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

  /** Suara gagal / buang item */
  public playError(): void {
    if (!this.ctx || this.muted) return;
    const dest = this.createPanner();
    if (!dest) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.linearRampToValueAtTime(165, now + 0.16);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain);
    gain.connect(dest);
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
