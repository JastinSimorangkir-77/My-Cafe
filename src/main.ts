import './styles/main.css';
import {
  ECONOMY_CONFIG,
  TIME_CONFIG,
  xpForNextLevel,
  type QualityPreset,
} from './config/balance';
import { Engine } from './core/Engine';
import {
  getDefaultQualityPreset,
  getQualityProfile,
  isMobileLike,
  triggerHaptic,
} from './core/GraphicsSettings';
import { ParticleSystem } from './effects/ParticleSystem';
import type { HeldItemType, InteractContext } from './interaction/Interactable';
import { InteractionSystem } from './interaction/InteractionSystem';
import { FirstPersonHands } from './player/FirstPersonHands';
import { PlayerController } from './player/PlayerController';
import { HudUI } from './ui/HudUI';
import { MobileControls } from './ui/MobileControls';
import { buildCafeRoom } from './world/CafeRoom';

const QUALITY_ORDER: QualityPreset[] = ['low', 'medium', 'high'];

class MyCafeApp {
  private readonly canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  private readonly isMobile = isMobileLike();
  private readonly engine: Engine;
  private readonly cafeRoom: ReturnType<typeof buildCafeRoom>;
  private readonly particles: ParticleSystem;
  private readonly hands: FirstPersonHands;
  private readonly interactions: InteractionSystem;
  private readonly player: PlayerController;
  private readonly hud: HudUI;
  private readonly mobileControls: MobileControls;

  private isPlaying = false;
  private hasStartedOnce = false;
  private isTabHidden = false;
  private lastTimestamp = 0;
  private rafId = 0;

  // State dasar Fase 1
  private money: number = ECONOMY_CONFIG.startingMoney;
  private level: number = ECONOMY_CONFIG.startingLevel;
  private xp = 0;
  private rating: number = ECONOMY_CONFIG.startingRating;
  private gameHour: number = TIME_CONFIG.startHour;
  private holding: HeldItemType = 'none';

  constructor() {
    const initialQuality = getDefaultQualityPreset();
    this.engine = new Engine(this.canvas, initialQuality);

    // Bangun ruangan cafe prosedural
    this.cafeRoom = buildCafeRoom();
    this.engine.scene.add(this.cafeRoom.group);

    // Partikel pooled (uap espresso, grinder, wastafel)
    this.particles = new ParticleSystem(96);
    this.engine.scene.add(this.particles.mesh);

    // Tangan first-person terpasang ke kamera
    this.hands = new FirstPersonHands();
    this.engine.camera.add(this.hands.group);
    this.engine.scene.add(this.engine.camera);

    // Sistem interaksi raycast tengah layar
    this.interactions = new InteractionSystem();
    for (const item of this.cafeRoom.interactables) {
      this.interactions.register(item);
    }

    // Kontrol pemain
    this.player = new PlayerController(this.engine.camera, () => this.performInteract());

    // HUD & Menu
    this.hud = new HudUI(
      {
        onPlay: () => this.startOrResume(),
        onPauseClick: () => this.pauseToMenu(),
        onCycleQuality: () => this.cycleQuality(),
        onSelectQuality: (preset) => this.setQuality(preset),
        onInteractClick: () => this.performInteract(),
      },
      this.isMobile
    );
    this.hud.setQuality(initialQuality);
    this.hud.setMoney(this.money);
    this.hud.setLevel(this.level, this.xp / xpForNextLevel(this.level));
    this.hud.setClock(this.gameHour);
    this.hud.setRating(this.rating);
    this.hud.setHolding(this.holding);
    this.hud.setMenuVisible(true, false);

    // Kontrol sentuh HP
    this.mobileControls = new MobileControls({
      onMove: (x, z) => this.player.setTouchMove(x, z),
      onLook: (x, y) => this.player.setTouchLook(x, y),
      onSprint: (active) => this.player.setTouchSprint(active),
      onInteract: () => this.performInteract(),
    });
    this.mobileControls.setVisible(false);

    this.bindGlobalEvents();
    this.startLoop();
  }

  private bindGlobalEvents(): void {
    window.addEventListener('resize', () => this.engine.resize());

    document.addEventListener('visibilitychange', () => {
      this.isTabHidden = document.hidden;
      if (this.isTabHidden && this.isPlaying) {
        this.player.setActive(false);
      } else if (!this.isTabHidden && this.isPlaying) {
        this.lastTimestamp = performance.now();
        this.player.setActive(true);
      }
    });

    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === this.canvas;
      this.player.setPointerLocked(locked);
      if (!this.isMobile && !locked && this.isPlaying) {
        this.pauseToMenu();
      }
    });

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && this.isPlaying) {
        this.pauseToMenu();
      }
    });

    // Klik canvas saat desktop bermain untuk kembali mengunci pointer
    this.canvas.addEventListener('click', () => {
      if (this.isPlaying && !this.isMobile && document.pointerLockElement !== this.canvas) {
        this.requestDesktopPointerLock();
      }
    });
  }

  private requestDesktopPointerLock(): void {
    if (this.isMobile) return;
    if (typeof this.canvas.requestPointerLock === 'function') {
      try {
        this.canvas.requestPointerLock();
      } catch {
        // Beberapa browser/webview menolak pointer lock tanpa gesture
      }
    }
  }

  private startOrResume(): void {
    this.isPlaying = true;
    this.hasStartedOnce = true;
    this.lastTimestamp = performance.now();
    this.hud.setMenuVisible(false, true);
    this.player.setActive(true);
    this.mobileControls.setVisible(this.isMobile);

    if (!this.isMobile) {
      this.requestDesktopPointerLock();
    } else {
      this.hud.showToast('Gunakan stick kiri untuk jalan & kanan untuk melihat.');
    }
  }

  private pauseToMenu(): void {
    this.isPlaying = false;
    this.player.setActive(false);
    this.mobileControls.setVisible(false);
    this.interactions.clear();
    this.hud.setInteractionTarget(null);
    this.mobileControls.setInteractionTarget(null);
    this.hud.setMenuVisible(true, this.hasStartedOnce);

    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock?.();
    }
  }

  private setQuality(preset: QualityPreset): void {
    this.engine.applyQuality(preset);
    this.hud.setQuality(preset);
    this.hud.showToast(`Kualitas grafis: ${getQualityProfile(preset).label}`);
  }

  private cycleQuality(): void {
    const idx = QUALITY_ORDER.indexOf(this.engine.quality);
    const next = QUALITY_ORDER[(idx + 1) % QUALITY_ORDER.length];
    this.setQuality(next);
  }

  private createInteractContext(): InteractContext {
    return {
      holding: this.holding,
      setHolding: (item) => {
        this.holding = item;
        this.hands.setHolding(item);
        this.hud.setHolding(item);
      },
      showToast: (msg) => this.hud.showToast(msg),
      emitSteam: (pos, count = 12, scale = 1.0) => {
        const mult = getQualityProfile(this.engine.quality).particleMultiplier;
        const scaledCount = Math.max(2, Math.round(count * mult));
        this.particles.emitBurst(pos, scaledCount, { scale });
      },
      playHandAction: () => this.hands.triggerAction(),
      triggerHaptic: (ms) => {
        if (this.isMobile) triggerHaptic(ms);
      },
    };
  }

  private performInteract(): void {
    if (!this.isPlaying) return;
    this.interactions.tryInteract(this.createInteractContext());
  }

  private startLoop(): void {
    this.lastTimestamp = performance.now();

    const tick = (now: number) => {
      this.rafId = requestAnimationFrame(tick);
      if (this.isTabHidden) return;

      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Math.min(rawDt, 0.05);

      if (this.isPlaying) {
        // Putar jam cafe perlahan untuk memperlihatkan pencahayaan dinamis
        this.gameHour += (TIME_CONFIG.gameMinutesPerSecond * dt) / 60;
        if (this.gameHour >= TIME_CONFIG.dayEndHour) {
          this.gameHour = TIME_CONFIG.startHour;
        }
        this.hud.setClock(this.gameHour);

        const moveState = this.player.update(dt, this.cafeRoom.colliders);
        this.hands.update(dt, moveState.speedRatio, moveState.sprinting);

        const target = this.interactions.update(this.engine.camera, this.holding, dt);
        this.hud.setInteractionTarget(target);
        this.mobileControls.setInteractionTarget(target);
      } else {
        // Gerakan kamera bernapas halus saat menu tampil agar cafe terasa hidup
        const t = now * 0.00035;
        this.engine.camera.position.set(Math.sin(t) * 0.9, 1.82, 2.75 + Math.cos(t * 0.7) * 0.25);
        this.engine.camera.lookAt(0, 1.32, -1.6);
        this.hands.update(dt, 0, false);
      }

      this.cafeRoom.update(dt, this.gameHour);
      this.particles.update(dt);
      this.hud.update(dt);
      this.engine.render();
    };

    this.rafId = requestAnimationFrame(tick);
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    this.player.dispose();
    this.engine.dispose();
  }
}

new MyCafeApp();
