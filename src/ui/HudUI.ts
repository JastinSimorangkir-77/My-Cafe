import { QUALITY_PROFILES, STOCK_CONFIG, type QualityPreset } from '../config/balance';
import type { AudioSettingsSave } from '../core/SaveSystem';
import type { DailyReport, DayPhase, StockKey } from '../core/EconomySystem';
import type { ActiveOrder } from '../core/OrderSystem';
import { getHeldLabel, type HeldItemType } from '../interaction/Interactable';
import type { InteractionTarget } from '../interaction/InteractionSystem';

export interface HudCallbacks {
  onPlay: () => void;
  onReplayStory: () => void;
  onReplayTutorial: () => void;
  onPauseClick: () => void;
  onCycleQuality: () => void;
  onSelectQuality: (preset: QualityPreset) => void;
  onToggleHeadBob: () => void;
  onToggleShake: () => void;
  onToggleReducedMotion: () => void;
  onAudioSliderChange: (bus: keyof Omit<AudioSettingsSave, 'muted'>, value01: number) => void;
  onToggleAudio: () => void;
  onCloseLevelUp: () => void;
  onInteractClick: () => void;
  onOpenMenuMgr: () => void;
  onOpenStaff: () => void;
  onOpenStore: () => void;
  onOpenPos: () => void;
  onClosePos: () => void;
  onBuyStock: (key: StockKey) => void;
  onTakeLoan: () => void;
  onDayAction: () => void;
  onNextDay: () => void;
}

export class HudUI {
  private readonly moneyEl = document.getElementById('hud-money')!;
  private readonly levelTextEl = document.getElementById('hud-level-text')!;
  private readonly xpFillEl = document.getElementById('hud-xp-fill')!;
  private readonly dayEl = document.getElementById('hud-day')!;
  private readonly clockEl = document.getElementById('hud-clock')!;
  private readonly ratingEl = document.getElementById('hud-rating')!;
  private readonly holdingEl = document.getElementById('hud-holding')!;
  private readonly ticketsEl = document.getElementById('order-tickets')!;
  private readonly brewBarEl = document.getElementById('brew-bar')!;
  private readonly brewCursorEl = document.getElementById('brew-cursor')!;
  private readonly reticleEl = document.getElementById('reticle')!;
  private readonly promptEl = document.getElementById('interact-prompt')!;
  private readonly promptActionEl = document.getElementById('interact-action')!;
  private readonly promptNameEl = document.getElementById('interact-name')!;
  private readonly promptKeyEl = document.getElementById('interact-key')!;
  private readonly toastEl = document.getElementById('toast')!;
  private readonly fxLayerEl = document.getElementById('fx-layer')!;

  private readonly menuOverlayEl = document.getElementById('overlay-menu')!;
  private readonly playBtn = document.getElementById('btn-play')!;
  private readonly replayStoryBtn = document.getElementById('btn-replay-story')!;
  private readonly replayTutorialBtn = document.getElementById('btn-replay-tutorial')!;
  private readonly pauseBtn = document.getElementById('btn-pause')!;
  private readonly menuMgrOpenBtn = document.getElementById('btn-menu-mgr-open');
  private readonly staffOpenBtn = document.getElementById('btn-staff-open')!;
  private readonly storeOpenBtn = document.getElementById('btn-store-open')!;
  private readonly posOpenBtn = document.getElementById('btn-pos-open');
  private readonly qualityBtn = document.getElementById('btn-quality');
  private readonly qualityGroup = document.getElementById('menu-quality-group')!;
  private readonly headBobBtn = document.getElementById('btn-headbob')!;
  private readonly shakeBtn = document.getElementById('btn-shake')!;
  private readonly reducedMotionBtn = document.getElementById('btn-reduced-motion')!;
  private readonly audioBtn = document.getElementById('btn-audio')!;
  private readonly levelUpModalEl = document.getElementById('modal-levelup')!;
  private readonly levelUpTitleEl = document.getElementById('levelup-title')!;
  private readonly levelUpRewardsEl = document.getElementById('levelup-rewards')!;
  private readonly levelUpCloseBtn = document.getElementById('btn-levelup-close')!;
  private readonly confettiLayerEl = document.getElementById('confetti-layer')!;

  private readonly posModalEl = document.getElementById('modal-pos')!;
  private readonly posTitleEl = document.getElementById('pos-title')!;
  private readonly posStockGridEl = document.getElementById('pos-stock-grid')!;
  private readonly posRestockListEl = document.getElementById('pos-restock-list')!;
  private readonly loanBtn = document.getElementById('btn-loan')!;
  private readonly dayActionBtn = document.getElementById('btn-day-action')!;
  private readonly posCloseBtn = document.getElementById('btn-pos-close')!;

  private readonly reportModalEl = document.getElementById('modal-report')!;
  private readonly reportTitleEl = document.getElementById('report-title')!;
  private readonly reportRowsEl = document.getElementById('report-rows')!;
  private readonly nextDayBtn = document.getElementById('btn-next-day')!;

  private toastTimer = 0;
  private displayMoney = 500;
  private targetMoney = 500;
  private readonly ticketEls = new Map<string, HTMLElement>();
  private readonly closingTicketIds = new Set<string>();

  constructor(callbacks: HudCallbacks, isMobile: boolean) {
    this.promptKeyEl.textContent = isMobile ? 'Tap' : 'E';

    this.playBtn.addEventListener('click', () => callbacks.onPlay());
    this.replayStoryBtn.addEventListener('click', () => callbacks.onReplayStory());
    this.replayTutorialBtn.addEventListener('click', () => callbacks.onReplayTutorial());
    this.pauseBtn.addEventListener('click', () => callbacks.onPauseClick());
    this.menuMgrOpenBtn?.addEventListener('click', () => callbacks.onOpenMenuMgr());
    this.staffOpenBtn.addEventListener('click', () => callbacks.onOpenStaff());
    this.storeOpenBtn.addEventListener('click', () => callbacks.onOpenStore());
    this.posOpenBtn?.addEventListener('click', () => callbacks.onOpenPos());
    this.posCloseBtn.addEventListener('click', () => callbacks.onClosePos());
    this.loanBtn.addEventListener('click', () => callbacks.onTakeLoan());
    this.dayActionBtn.addEventListener('click', () => callbacks.onDayAction());
    this.nextDayBtn.addEventListener('click', () => callbacks.onNextDay());

    this.qualityBtn?.addEventListener('click', () => callbacks.onCycleQuality());
    this.headBobBtn.addEventListener('click', () => callbacks.onToggleHeadBob());
    this.shakeBtn.addEventListener('click', () => callbacks.onToggleShake());
    this.reducedMotionBtn.addEventListener('click', () => callbacks.onToggleReducedMotion());
    this.audioBtn.addEventListener('click', () => callbacks.onToggleAudio());
    this.levelUpCloseBtn.addEventListener('click', () => {
      this.levelUpModalEl.classList.add('hidden');
      callbacks.onCloseLevelUp();
    });
    this.promptEl.addEventListener('click', () => callbacks.onInteractClick());

    const buses: Array<keyof Omit<AudioSettingsSave, 'muted'>> = ['master', 'music', 'sfx', 'ambient', 'ui'];
    buses.forEach((bus) => {
      const input = document.getElementById(`vol-${bus}`) as HTMLInputElement | null;
      const valEl = document.getElementById(`vol-${bus}-val`);
      if (!input || !valEl) return;
      input.addEventListener('input', () => {
        const pct = Number(input.value);
        valEl.textContent = `${pct}%`;
        callbacks.onAudioSliderChange(bus, pct / 100);
      });
    });

    this.qualityGroup.querySelectorAll('button').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = btn.dataset.quality as QualityPreset | undefined;
        if (preset) callbacks.onSelectQuality(preset);
      });
    });

    // Build restock buttons once
    (Object.keys(STOCK_CONFIG.restockPacks) as StockKey[]).forEach((key) => {
      const pack = STOCK_CONFIG.restockPacks[key];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-secondary';
      btn.textContent = `${pack.label} — $${pack.price}`;
      btn.addEventListener('click', () => callbacks.onBuyStock(key));
      this.posRestockListEl.appendChild(btn);
    });
  }

  public setMenuVisible(visible: boolean, isResume = false): void {
    this.menuOverlayEl.classList.toggle('hidden', !visible);
    this.playBtn.textContent = isResume ? 'Lanjutkan' : 'Mulai Main';
  }

  public setPosModalVisible(visible: boolean): void {
    this.posModalEl.classList.toggle('hidden', !visible);
  }

  public updatePosModal(
    day: number,
    phase: DayPhase,
    stock: Record<StockKey, number>,
    loanDebt: number,
    canTakeLoan: boolean
  ): void {
    const phaseLabel = phase === 'prep' ? 'Persiapan' : phase === 'open' ? 'Buka' : 'Tutup';
    this.posTitleEl.textContent = `Hari ${day} • ${phaseLabel}${loanDebt > 0 ? ` (Hutang: $${loanDebt.toFixed(0)})` : ''}`;
    this.posStockGridEl.innerHTML = `
      <div class="stock-chip"><span>Biji Kopi</span><span>${stock.beans}</span></div>
      <div class="stock-chip"><span>Air Panas</span><span>${stock.water}</span></div>
      <div class="stock-chip"><span>Gelas Takeaway</span><span>${stock.cupTakeaway}</span></div>
      <div class="stock-chip"><span>Gelas Keramik</span><span>${stock.cupCeramic}</span></div>
      <div class="stock-chip"><span>Croissant</span><span>${stock.croissant}</span></div>
    `;
    this.loanBtn.classList.toggle('hidden', !canTakeLoan);
    this.dayActionBtn.textContent = phase === 'prep' ? 'Buka Cafe' : 'Tutup Hari & Laporan';
  }

  public showDailyReport(report: DailyReport): void {
    this.reportTitleEl.textContent = `Laporan Laba Rugi — Hari ${report.day}`;
    const rows: Array<[string, string, boolean?]> = [
      ['Pesanan Selesai', `${report.ordersServed}`],
      ['Pelanggan Pergi (Habis Sabar)', `${report.ordersMissed}`],
      ['Penjualan', `+$${report.sales.toFixed(2)}`],
      ['Tip Pelanggan', `+$${report.tips.toFixed(2)}`],
      ['Biaya Restock', `-$${report.stockCost.toFixed(2)}`],
      ['Kerugian Salah Item', `-$${report.wasteCost.toFixed(2)}`],
      ['Gaji Karyawan', `-$${report.wages.toFixed(2)}`],
      ...(report.unpaidWagesToDebt > 0
        ? ([['Gaji Masuk Utang', `$${report.unpaidWagesToDebt.toFixed(2)}`]] as Array<[string, string]>)
        : []),
      ['Cicilan Pinjaman', `-$${report.loanRepaid.toFixed(2)}`],
      ['Sewa Harian', `-$${report.rent.toFixed(2)}`],
      ['Laba Bersih', `${report.netProfit >= 0 ? '+' : ''}$${report.netProfit.toFixed(2)}`, true],
      ['Saldo Akhir', `$${report.endingMoney.toFixed(2)} • ★ ${report.endingRating.toFixed(1)}`, true],
    ];
    this.reportRowsEl.innerHTML = rows
      .map(
        ([k, v, isTotal], idx) =>
          `<div class="report-row ${isTotal ? 'total' : ''}" style="animation-delay:${idx * 0.08}s"><span>${k}</span><span>${v}</span></div>`
      )
      .join('');
    this.reportModalEl.classList.remove('hidden');
  }

  public hideDailyReport(): void {
    this.reportModalEl.classList.add('hidden');
  }

  public setQuality(preset: QualityPreset): void {
    if (this.qualityBtn) {
      this.qualityBtn.textContent = QUALITY_PROFILES[preset].label;
    }
    this.qualityGroup.querySelectorAll('button').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.quality === preset);
    });
  }

  public setHeadBob(enabled: boolean): void {
    this.headBobBtn.classList.toggle('active', enabled);
    this.headBobBtn.textContent = enabled ? 'Aktif' : 'Mati';
    this.headBobBtn.setAttribute('aria-pressed', String(enabled));
  }

  public setShakeEnabled(enabled: boolean): void {
    this.shakeBtn.classList.toggle('active', enabled);
    this.shakeBtn.textContent = enabled ? 'Aktif' : 'Mati';
    this.shakeBtn.setAttribute('aria-pressed', String(enabled));
  }

  public setReducedMotion(enabled: boolean): void {
    this.reducedMotionBtn.classList.toggle('active', enabled);
    this.reducedMotionBtn.textContent = enabled ? 'Aktif' : 'Mati';
    this.reducedMotionBtn.setAttribute('aria-pressed', String(enabled));
    document.body.classList.toggle('reduced-motion', enabled);
  }

  public syncAudioSliders(settings: AudioSettingsSave): void {
    const buses: Array<keyof Omit<AudioSettingsSave, 'muted'>> = ['master', 'music', 'sfx', 'ambient', 'ui'];
    buses.forEach((bus) => {
      const pct = Math.round(settings[bus] * 100);
      const input = document.getElementById(`vol-${bus}`) as HTMLInputElement | null;
      const valEl = document.getElementById(`vol-${bus}-val`);
      if (input) input.value = String(pct);
      if (valEl) valEl.textContent = `${pct}%`;
    });
    this.setAudioEnabled(!settings.muted);
  }

  public showLevelUp(level: number, bonusMoney: number, decoName: string, reducedMotion: boolean): void {
    this.levelUpTitleEl.textContent = `Selamat! Level ${level}`;
    const rewards: Array<[string, string]> = [
      ['Bonus Uang', `+$${bonusMoney}`],
      ['Hadiah Dekorasi', decoName],
      ['Status', 'Tersimpan otomatis di Inventaris'],
    ];
    this.levelUpRewardsEl.innerHTML = rewards
      .map(
        ([k, v], i) =>
          `<div class="report-row" style="animation-delay:${i * 0.12}s"><span>${k}</span><span>${v}</span></div>`
      )
      .join('');
    this.confettiLayerEl.innerHTML = '';
    if (!reducedMotion) {
      const colors = ['#C4663F', '#7A8B6F', '#FFD166', '#2B1D16'];
      for (let i = 0; i < 24; i++) {
        const p = document.createElement('div');
        p.className = 'confetti-piece';
        p.style.left = `${Math.random() * 100}%`;
        p.style.background = colors[i % colors.length];
        p.style.animationDelay = `${Math.random() * 0.4}s`;
        this.confettiLayerEl.appendChild(p);
      }
    }
    this.levelUpModalEl.classList.remove('hidden');
  }

  public setAudioEnabled(enabled: boolean): void {
    this.audioBtn.classList.toggle('active', enabled);
    this.audioBtn.textContent = enabled ? 'Aktif' : 'Mati';
    this.audioBtn.setAttribute('aria-pressed', String(enabled));
  }

  public setMoney(amount: number, immediate = false): void {
    this.targetMoney = amount;
    if (immediate) {
      this.displayMoney = amount;
      this.moneyEl.textContent = `$${Math.round(amount)}`;
    }
  }

  public spawnCoinFx(tipText?: string): void {
    const moneyRect = this.moneyEl.getBoundingClientRect();
    const startX = window.innerWidth * 0.5;
    const startY = window.innerHeight * 0.5;

    for (let i = 0; i < 3; i++) {
      const coin = document.createElement('div');
      coin.className = 'flying-coin';
      coin.textContent = '$';
      coin.style.left = `${startX + (i - 1) * 18}px`;
      coin.style.top = `${startY + (i - 1) * 8}px`;
      this.fxLayerEl.appendChild(coin);

      requestAnimationFrame(() => {
        const dx = moneyRect.left + moneyRect.width / 2 - (startX + (i - 1) * 18);
        const dy = moneyRect.top + moneyRect.height / 2 - (startY + (i - 1) * 8);
        coin.style.transform = `translate(${dx}px, ${dy}px) scale(0.5)`;
        coin.style.opacity = '0.2';
      });
      setTimeout(() => coin.remove(), 700);
    }

    if (tipText) {
      const pop = document.createElement('div');
      pop.className = 'tip-popup';
      pop.textContent = tipText;
      this.fxLayerEl.appendChild(pop);
      setTimeout(() => pop.remove(), 1150);
    }
  }

  public setDayPhase(day: number, phase: DayPhase): void {
    const lbl = phase === 'prep' ? 'Persiapan' : phase === 'open' ? 'Buka' : 'Tutup';
    this.dayEl.textContent = `Hari ${day} • ${lbl}`;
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
    const label = getHeldLabel(item);
    if (!label) {
      this.holdingEl.classList.add('hidden');
      this.holdingEl.textContent = '';
    } else {
      this.holdingEl.classList.remove('hidden');
      this.holdingEl.textContent = `Membawa: ${label}`;
    }
  }

  public setBrewProgress(active: boolean, progress: number): void {
    this.brewBarEl.classList.toggle('hidden', !active);
    if (active) {
      this.brewCursorEl.style.left = `${Math.max(0, Math.min(100, progress * 100))}%`;
    }
  }

  public updateOrders(
    orders: ActiveOrder[],
    customNames?: { espresso: string; americano: string; croissant: string }
  ): void {
    const visible = orders.slice(0, 4);
    const activeIds = new Set(visible.map((o) => o.id));

    for (const o of visible) {
      if (this.closingTicketIds.has(o.id)) continue;
      const ratio = Math.max(0, Math.min(100, (o.patienceLeft / o.patienceMax) * 100));
      const drinkName =
        o.drink === 'espresso'
          ? customNames?.espresso ?? 'Espresso'
          : customNames?.americano ?? 'Americano';
      const snackLabel = customNames?.croissant ?? 'Croissant';
      const snackPart = o.wantsSnack ? (o.snackServed ? ` + ${snackLabel} ✓` : ` + ${snackLabel}`) : '';
      const secs = Math.max(0, Math.ceil(o.patienceLeft));
      const mm = Math.floor(secs / 60);
      const ss = String(secs % 60).padStart(2, '0');
      const tag = o.type === 'takeaway' ? 'Takeaway' : o.tableId === 'table-1' ? 'Meja 1' : o.tableId === 'table-2' ? 'Meja 2' : 'Meja';
      const barColor = ratio > 55 ? '#7A8B6F' : ratio > 25 ? '#CFA052' : '#C4663F';

      let card = this.ticketEls.get(o.id);
      if (!card) {
        card = document.createElement('div');
        card.className = 'ticket-card';
        card.innerHTML = `
          <div class="ticket-top">
            <span class="t-name"></span>
            <span class="ticket-tag"></span>
          </div>
          <div class="ticket-drink"></div>
          <div class="ticket-status"></div>
          <div class="ticket-bar"><div class="ticket-bar-fill"></div></div>
        `;
        this.ticketEls.set(o.id, card);
        this.ticketsEl.appendChild(card);
      }

      const nameEl = card.querySelector('.t-name') as HTMLElement;
      const tagEl = card.querySelector('.ticket-tag') as HTMLElement;
      const drinkEl = card.querySelector('.ticket-drink') as HTMLElement;
      const statusEl = card.querySelector('.ticket-status') as HTMLElement;
      const fillEl = card.querySelector('.ticket-bar-fill') as HTMLElement;

      nameEl.textContent = o.customerName;
      tagEl.textContent = tag;
      tagEl.className = `ticket-tag${o.type === 'dine_in' ? ' dine' : ''}`;
      drinkEl.textContent = `${drinkName}${o.drinkServed ? ' ✓' : ''}${snackPart}`;
      statusEl.textContent = `Status: ${o.status} • ${mm}:${ss}`;
      fillEl.style.width = `${ratio}%`;
      fillEl.style.background = barColor;
    }

    // Hapus kartu yang tidak lagi aktif (kecuali yang sedang animasi centang/silang)
    for (const [id, el] of this.ticketEls.entries()) {
      if (!activeIds.has(id) && !this.closingTicketIds.has(id)) {
        el.remove();
        this.ticketEls.delete(id);
      }
    }
  }

  /**
   * Animasi akhir tiket pesanan:
   * SVG stroke-draw (centang untuk sukses / silang untuk batal),
   * tahan 1 detik, lalu fade + slide-out agar kartu lain reflow halus.
   */
  public resolveOrderTicket(orderId: string, outcome: 'success' | 'cancel'): void {
    const card = this.ticketEls.get(orderId);
    if (!card || this.closingTicketIds.has(orderId)) return;
    this.closingTicketIds.add(orderId);

    const overlay = document.createElement('div');
    overlay.className = 'ticket-outcome';
    overlay.innerHTML =
      outcome === 'success'
        ? `<svg class="outcome-svg" viewBox="0 0 40 40"><path class="outcome-path ok" d="M10 21 L17 28 L31 12"/></svg>`
        : `<svg class="outcome-svg" viewBox="0 0 40 40"><path class="outcome-path fail" d="M12 12 L28 28 M28 12 L12 28"/></svg>`;
    card.appendChild(overlay);

    window.setTimeout(() => {
      card.classList.add('closing');
      window.setTimeout(() => {
        card.remove();
        this.ticketEls.delete(orderId);
        this.closingTicketIds.delete(orderId);
      }, 320);
    }, 1000);
  }

  public clearOrderTickets(): void {
    this.ticketEls.forEach((el) => el.remove());
    this.ticketEls.clear();
    this.closingTicketIds.clear();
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

  public showToast(message: string, duration = 2.6): void {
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

    // Roll-up angka uang halus
    if (Math.abs(this.targetMoney - this.displayMoney) > 0.05) {
      this.displayMoney += (this.targetMoney - this.displayMoney) * Math.min(1, dt * 8);
      this.moneyEl.textContent = `$${Math.round(this.displayMoney)}`;
    }
  }
}
