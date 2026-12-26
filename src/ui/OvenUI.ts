import type { OvenSlot } from '../core/WarmerOvenSystem';

export interface OvenUiCallbacks {
  onClose: () => void;
  onTakeSlot: (index: number) => void;
  onDiscardSlot: (index: number) => void;
}

const QUALITY_LABELS = {
  under: 'Kurang',
  perfect: 'PAS',
  over: 'Berlebih',
} as const;

/**
 * UI modal untuk Oven Penghangat 3 slot.
 * Highlight tetap (tanpa berkedip) saat ada slot yang cocok dengan pesanan aktif.
 */
export class OvenUI {
  private readonly modalEl = document.getElementById('modal-oven')!;
  private readonly gridEl = document.getElementById('oven-slots-grid')!;
  private readonly closeBtn = document.getElementById('btn-oven-close')!;
  private readonly callbacks: OvenUiCallbacks;
  private visible = false;

  constructor(callbacks: OvenUiCallbacks) {
    this.callbacks = callbacks;
    this.closeBtn.addEventListener('click', () => this.callbacks.onClose());
  }

  public isVisible(): boolean {
    return this.visible;
  }

  public open(slots: OvenSlot[], matchMask: boolean[]): void {
    this.visible = true;
    this.modalEl.classList.remove('hidden');
    this.render(slots, matchMask);
  }

  public close(): void {
    this.visible = false;
    this.modalEl.classList.add('hidden');
  }

  public render(slots: OvenSlot[], matchMask: boolean[]): void {
    if (!this.visible) return;
    this.gridEl.innerHTML = '';

    slots.forEach((slot, idx) => {
      const card = document.createElement('div');
      const isMatch = Boolean(slot.occupied && !slot.expired && matchMask[idx]);
      card.className = `oven-slot${isMatch ? ' match' : ''}${slot.expired ? ' expired' : ''}`;

      if (!slot.occupied) {
        card.innerHTML = `
          <div class="oven-slot-title">Slot ${idx + 1}</div>
          <div class="oven-slot-meta">Kosong</div>
        `;
        this.gridEl.appendChild(card);
        return;
      }

      const drinkLabel = slot.drink === 'americano' ? 'Americano' : 'Espresso';
      const cupType = slot.takeaway ? 'Takeaway' : 'Keramik';
      const qual = slot.quality ? QUALITY_LABELS[slot.quality] : 'Standar';
      const pct = slot.expired ? 0 : Math.max(0, Math.min(100, (slot.warmLeftSec / slot.warmMaxSec) * 100));
      const secs = Math.ceil(slot.warmLeftSec);
      const mm = Math.floor(secs / 60);
      const ss = String(secs % 60).padStart(2, '0');
      const barColor = slot.expired ? '#9C4A28' : pct > 45 ? '#7A8B6F' : '#CFA052';

      card.innerHTML = `
        <div class="oven-slot-title">${drinkLabel} (${cupType})</div>
        <div class="oven-slot-meta">Kualitas: <strong>${qual}</strong></div>
        <div class="oven-slot-meta">${slot.expired ? 'Dingin (Kedaluwarsa)' : `Hangat: ${mm}:${ss}`}</div>
        <div class="oven-temp-bar">
          <div class="oven-temp-fill" style="width:${pct}%;background:${barColor}"></div>
        </div>
        ${isMatch ? '<div class="oven-slot-meta" style="color:#5c6b53;font-weight:800">Cocok dengan pesanan!</div>' : ''}
      `;

      const btn = document.createElement('button');
      btn.type = 'button';
      if (slot.expired) {
        btn.className = 'btn-secondary';
        btn.textContent = 'Buang';
        btn.addEventListener('click', () => this.callbacks.onDiscardSlot(idx));
      } else {
        btn.className = isMatch ? 'btn-primary btn-sm' : 'btn-secondary';
        btn.textContent = 'Ambil';
        btn.addEventListener('click', () => this.callbacks.onTakeSlot(idx));
      }
      card.appendChild(btn);
      this.gridEl.appendChild(card);
    });
  }
}
