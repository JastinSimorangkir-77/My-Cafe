const STORAGE_KEY = 'my_cafe_tutorial_done_v1';

export interface TutorialStepDef {
  id: string;
  speaker: string;
  text: string;
}

const STEPS: TutorialStepDef[] = [
  {
    id: 'open_cafe',
    speaker: 'Pak Raka (Mentor)',
    text: 'Selamat datang di My Cafe! Buka Kasir (tombol Kasir di atas atau dekati meja kasir), cek stok, lalu tekan "Buka Cafe".',
  },
  {
    id: 'take_order',
    speaker: 'Pak Raka (Mentor)',
    text: 'Pelanggan pertama datang! Tenang, waktunya 5 menit. Dekati Kasir lalu tekan E / Tap ("Pesan") untuk mencatat pesanan.',
  },
  {
    id: 'take_cup',
    speaker: 'Pak Raka (Mentor)',
    text: 'Bagus! Sekarang ambil Gelas Takeaway (untuk takeaway) atau Gelas Keramik (untuk dine-in) di kanan meja bar.',
  },
  {
    id: 'grind',
    speaker: 'Pak Raka (Mentor)',
    text: 'Bawa gelas kosong ke Grinder Kopi (sebelah mesin merah), lalu tekan E / Tap ("Giling") untuk menggiling biji kopi.',
  },
  {
    id: 'brew',
    speaker: 'Pak Raka (Mentor)',
    text: 'Masukkan ke Mesin Espresso ("Seduh"). Saat bar timing menyala, tekan E / Tap tepat di zona hijau agar dapat bonus tip!',
  },
  {
    id: 'serve',
    speaker: 'Pak Raka (Mentor)',
    text: 'Untuk Americano tambah air panas di Kettle belakang. Jika pesan Croissant, ambil di Etalase. Lalu sajikan ke Pickup / Meja!',
  },
];

export class TutorialSystem {
  private readonly boxEl = document.getElementById('tutorial-card')!;
  private readonly speakerEl = document.getElementById('tutorial-speaker')!;
  private readonly textEl = document.getElementById('tutorial-text')!;
  private readonly stepEl = document.getElementById('tutorial-step')!;
  private readonly nextBtn = document.getElementById('btn-tutorial-next')!;
  private readonly closeBtn = document.getElementById('btn-tutorial-close')!;

  private active = false;
  private index = 0;

  constructor() {
    this.nextBtn.addEventListener('click', () => this.advance());
    this.closeBtn.addEventListener('click', () => this.complete());
  }

  public hasCompletedBefore(): boolean {
    try {
      return localStorage.getItem(STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  }

  public isActive(): boolean {
    return this.active;
  }

  public start(): void {
    this.active = true;
    this.index = 0;
    this.render();
    this.boxEl.classList.remove('hidden');
  }

  public onEvent(eventId: TutorialStepDef['id']): void {
    if (!this.active) return;
    if (STEPS[this.index]?.id === eventId) {
      this.advance();
    }
  }

  public advance(): void {
    if (!this.active) return;
    this.index += 1;
    if (this.index >= STEPS.length) {
      this.complete();
    } else {
      this.render();
    }
  }

  public complete(): void {
    this.active = false;
    this.boxEl.classList.add('hidden');
    try {
      localStorage.setItem(STORAGE_KEY, '1');
    } catch {
      // Abaikan jika storage diblokir
    }
  }

  private render(): void {
    const s = STEPS[this.index];
    this.speakerEl.textContent = s.speaker;
    this.textEl.textContent = s.text;
    this.stepEl.textContent = `${this.index + 1} / ${STEPS.length}`;
    this.nextBtn.textContent = this.index === STEPS.length - 1 ? 'Selesai' : 'Lanjut';
  }
}
