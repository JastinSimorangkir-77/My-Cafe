import {
  STAFF_AI_CONFIG,
  STAFF_CANDIDATES,
  STAFF_CONFIG,
  type StaffCandidateDef,
} from '../config/balance';
import type { StaffSaveRecord } from '../core/SaveSystem';
import type { StaffState } from '../world/StaffManager';

export interface StaffUiCallbacks {
  onClose: () => void;
  onHire: (cand: StaffCandidateDef) => void;
  onUpgrade: (staffId: string) => void;
  onFire: (staffId: string) => void;
  onInteract: (staffId: string, action: 'sapa' | 'puji' | 'tugas') => void;
  onUiSound: () => void;
}

export class StaffUI {
  private readonly modalEl = document.getElementById('modal-staff')!;
  private readonly tabsEl = document.getElementById('staff-tabs')!;
  private readonly listEl = document.getElementById('staff-list')!;
  private readonly summaryEl = document.getElementById('staff-summary')!;
  private readonly closeBtn = document.getElementById('btn-staff-close')!;
  private readonly welcomeEl = document.getElementById('first-hire-overlay')!;
  private readonly welcomeTextEl = document.getElementById('first-hire-text')!;
  private readonly welcomeSkipBtn = document.getElementById('btn-skip-first-hire')!;

  private readonly callbacks: StaffUiCallbacks;
  private activeTab: 'active' | 'hire' = 'active';
  private visible = false;
  private welcomeTimer: number | null = null;

  constructor(callbacks: StaffUiCallbacks) {
    this.callbacks = callbacks;
    this.closeBtn.addEventListener('click', () => {
      this.callbacks.onUiSound();
      this.callbacks.onClose();
    });
    this.tabsEl.querySelectorAll('button').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.tab as 'active' | 'hire' | undefined;
        if (!tab) return;
        this.callbacks.onUiSound();
        this.activeTab = tab;
        this.tabsEl.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === btn));
        this.callbacks.onInteract('__refresh__', 'tugas'); // handled smoothly via main refresh
      });
    });
    this.welcomeSkipBtn.addEventListener('click', () => this.hideWelcome());
  }

  public isVisible(): boolean {
    return this.visible;
  }

  public getActiveTab(): 'active' | 'hire' {
    return this.activeTab;
  }

  public open(): void {
    this.visible = true;
    this.modalEl.classList.remove('hidden');
  }

  public close(): void {
    this.visible = false;
    this.modalEl.classList.add('hidden');
  }

  public showFirstHireWelcome(name: string, roleLabel: string): void {
    this.welcomeTextEl.textContent = `${name} resmi bergabung sebagai ${roleLabel} pertama di My Cafe!`;
    this.welcomeEl.classList.remove('hidden');
    if (this.welcomeTimer !== null) clearTimeout(this.welcomeTimer);
    this.welcomeTimer = window.setTimeout(() => this.hideWelcome(), 4200);
  }

  public hideWelcome(): void {
    this.welcomeEl.classList.add('hidden');
    if (this.welcomeTimer !== null) {
      clearTimeout(this.welcomeTimer);
      this.welcomeTimer = null;
    }
  }

  public render(params: {
    money: number;
    playerLevel: number;
    actors: Array<{
      record: StaffSaveRecord;
      state: StaffState;
      canInteract: boolean;
      cooldownSec: number;
    }>;
    hiredCandidateIds: Set<string>;
  }): void {
    const totalWage = params.actors.reduce((s, a) => s + a.record.dailyWage, 0);
    this.summaryEl.textContent = `Staf: ${params.actors.length} • Gaji Harian: $${totalWage} • Saldo: $${Math.round(params.money)}`;
    this.listEl.innerHTML = '';

    if (this.activeTab === 'active') {
      if (params.actors.length === 0) {
        this.listEl.innerHTML = `<div class="store-empty">Belum ada karyawan. Buka tab "Lowongan" untuk merekrut (mulai Lv 3).</div>`;
        return;
      }

      params.actors.forEach(({ record, state, canInteract, cooldownSec }) => {
        const roleCfg = STAFF_CONFIG[record.role];
        const upgCost =
          STAFF_AI_CONFIG.upgradeCostBase + (record.level - 1) * STAFF_AI_CONFIG.upgradeCostStep;
        const canUpgrade =
          record.level < STAFF_AI_CONFIG.maxStaffLevel && params.money >= upgCost;

        const card = document.createElement('div');
        card.className = 'staff-card';
        card.innerHTML = `
          <div class="staff-card-head">
            <div>
              <strong>${record.name}</strong> <span class="ticket-tag" style="background:${roleCfg.apronColor}">${roleCfg.label} Lv ${record.level}</span>
              <div class="staff-meta">${record.personality} • Status: ${state} • Gaji $${record.dailyWage}/hari</div>
            </div>
            <div class="staff-stats">
              <span>Stamina ${Math.round(record.stamina)}%</span>
              <span>Moral ${Math.round(record.morale)}%</span>
            </div>
          </div>
          <div class="staff-actions">
            <button type="button" class="btn-secondary btn-xs" data-act="sapa" ${canInteract ? '' : 'disabled'}>Sapa${canInteract ? '' : ` (${cooldownSec}s)`}</button>
            <button type="button" class="btn-secondary btn-xs" data-act="puji" ${canInteract ? '' : 'disabled'}>Puji</button>
            <button type="button" class="btn-secondary btn-xs" data-act="tugas" ${canInteract ? '' : 'disabled'}>Beri Tugas</button>
            <button type="button" class="btn-primary btn-sm" data-act="upg" ${canUpgrade ? '' : 'disabled'}>${record.level >= STAFF_AI_CONFIG.maxStaffLevel ? 'Maks' : `Latih $${upgCost}`}</button>
            <button type="button" class="btn-secondary btn-xs danger" data-act="fire">Berhentikan</button>
          </div>
        `;
        card.querySelector('[data-act="sapa"]')?.addEventListener('click', () => this.callbacks.onInteract(record.id, 'sapa'));
        card.querySelector('[data-act="puji"]')?.addEventListener('click', () => this.callbacks.onInteract(record.id, 'puji'));
        card.querySelector('[data-act="tugas"]')?.addEventListener('click', () => this.callbacks.onInteract(record.id, 'tugas'));
        card.querySelector('[data-act="upg"]')?.addEventListener('click', () => this.callbacks.onUpgrade(record.id));
        card.querySelector('[data-act="fire"]')?.addEventListener('click', () => this.callbacks.onFire(record.id));
        this.listEl.appendChild(card);
      });
    } else {
      STAFF_CANDIDATES.forEach((cand) => {
        const roleCfg = STAFF_CONFIG[cand.role];
        const hired = params.hiredCandidateIds.has(cand.id);
        const locked = params.playerLevel < roleCfg.unlockLevel;
        const canHire = !hired && !locked && params.money >= roleCfg.hireCost;
        const spd = Math.round((roleCfg.speed + cand.speedBonus) * 100);
        const acc = Math.round((roleCfg.accuracy + cand.accuracyBonus) * 100);

        const card = document.createElement('div');
        card.className = 'staff-card';
        card.innerHTML = `
          <div class="staff-card-head">
            <div>
              <strong>${cand.name}</strong> <span class="ticket-tag" style="background:${roleCfg.apronColor}">${roleCfg.label}</span>
              <div class="staff-meta">${cand.personality} • Kec ${spd}% • Akurasi ${acc}%</div>
              <div class="staff-meta">Rekrut $${roleCfg.hireCost} • Gaji $${roleCfg.dailyWage}/hari</div>
            </div>
            <div>
              <button type="button" class="${canHire ? 'btn-primary btn-sm' : 'btn-secondary btn-xs'}" ${canHire ? '' : 'disabled'}>
                ${hired ? 'Bekerja' : locked ? `Lv ${roleCfg.unlockLevel}` : params.money < roleCfg.hireCost ? 'Kurang $' : 'Rekrut'}
              </button>
            </div>
          </div>
        `;
        card.querySelector('button')?.addEventListener('click', () => this.callbacks.onHire(cand));
        this.listEl.appendChild(card);
      });
    }
  }
}
