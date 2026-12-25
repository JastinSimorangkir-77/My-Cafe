import { QUALITY_PROFILES, type QualityPreset } from '../config/balance';
import type { HeldItemType } from '../interaction/Interactable';
import type { InteractionTarget } from '../interaction/InteractionSystem';

const HELD_LABELS: Record<HeldItemType, string> = {
  none: '',
  cup_empty: 'Membawa: Gelas Kosong',
  cup_coffee: 'Membawa: Kopi Panas',
};

export interface HudCallbacks {
  onPlay: () => void;
  onPauseClick: () => void;
  onCycleQuality: () => void;
  onSelectQuality: (preset: QualityPreset) => void;
  onToggleHeadBob: () => void;
  onInteractClick: () => void;
}

export class HudUI {
  private readonly moneyEl = document.getElementById('hud-money')!;
  private readonly levelTextEl = document.getElementById('hud-level-text')!;
  private readonly xpFillEl = document.getElementById('hud-xp-fill')!;
  private readonly clockEl = document.getElementById('hud-clock')!;
  private readonly ratingEl = document.getElementById('hud-rating')!;
  private readonly holdingEl = document.getElementById('hud-holding')!;
  private readonly reticleEl = document.getElementById('reticle')!;
  private readonly promptEl = document.getElementById('interact-prompt')!;
  private readonly promptActionEl = document.getElementById('interact-action')!;
  private readonly promptNameEl = document.getElementById('interact-name')!;
  private readonly promptKeyEl = document.getElementById('interact-key')!;
  private readonly toastEl = document.getElementById('toast')!;
  private readonly menuOverlayEl = document.getElementById('overlay-menu')!;
  private readonly playBtn = document.getElementById('btn-play')!;
  private readonly pauseBtn = document.getElementById('btn-pause')!;
  private readonly qualityBtn = document.getElementById('btn-quality')!;
  private readonly qualityGroup = document.getElementById('menu-quality-group')!;
  private readonly headBobBtn = document.getElementById('btn-headbob')!;

  private toastTimer = 0;

  constructor(callbacks: HudCallbacks, isMobile: boolean) {
    this.promptKeyEl.textContent = isMobile ? 'Tap' : 'E';

    this.playBtn.addEventListener('click', () => callbacks.onPlay());
    this.pauseBtn.addEventListener('click', () => callbacks.onPauseClick());
    this.qualityBtn.addEventListener('click', () => callbacks.onCycleQuality());
    this.headBobBtn.addEventListener('click', () => callbacks.onToggleHeadBob());
    this.promptEl.addEventListener('click', () => callbacks.onInteractClick());

    this.qualityGroup.querySelectorAll('button').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = btn.dataset.quality as QualityPreset | undefined;
        if (preset) callbacks.onSelectQuality(preset);
      });
    });
  }

  public setMenuVisible(visible: boolean, isResume = false): void {
    this.menuOverlayEl.classList.toggle('hidden', !visible);
    this.playBtn.textContent = isResume ? 'Lanjutkan' : 'Mulai Main';
  }

  public setQuality(preset: QualityPreset): void {
    this.qualityBtn.textContent = QUALITY_PROFILES[preset].label;
    this.qualityGroup.querySelectorAll('button').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.quality === preset);
    });
  }

  public setHeadBob(enabled: boolean): void {
    this.headBobBtn.classList.toggle('active', enabled);
    this.headBobBtn.textContent = enabled ? 'Aktif' : 'Mati';
    this.headBobBtn.setAttribute('aria-pressed', String(enabled));
  }

  public setMoney(amount: number): void {
    this.moneyEl.textContent = `$${Math.round(amount)}`;
  }

  public setLevel(level: number, xpRatio: number): void {
    this.levelTextEl.textContent = `Lv ${level}`;
    this.xpFillEl.style.width = `${Math.max(0, Math.min(100, xpRatio * 100))}%`;
  }

  public setClock(gameHour: number): void {
    const h = Math.floor(gameHour) % 24;
    const m = Math.floor((gameHour - Math.floor(gameHour)) * 60);
    this.clockEl.textContent = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  public setRating(rating: number): void {
    this.ratingEl.textContent = `★ ${rating.toFixed(1)}`;
  }

  public setHolding(item: HeldItemType): void {
    if (item === 'none') {
      this.holdingEl.classList.add('hidden');
      this.holdingEl.textContent = '';
    } else {
      this.holdingEl.classList.remove('hidden');
      this.holdingEl.textContent = HELD_LABELS[item];
    }
  }

  public setInteractionTarget(target: InteractionTarget | null): void {
    if (!target) {
      this.reticleEl.classList.remove('active');
      this.promptEl.classList.add('hidden');
      return;
    }

    this.reticleEl.classList.add('active');
    this.promptActionEl.textContent = target.verb;
    this.promptNameEl.textContent = target.interactable.label;
    this.promptEl.classList.remove('hidden');
  }

  public showToast(message: string, duration = 2.4): void {
    this.toastEl.textContent = message;
    this.toastEl.classList.remove('hidden');
    this.toastTimer = duration;
  }

  public update(dt: number): void {
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.toastEl.classList.add('hidden');
      }
    }
  }
}
