export interface CustomMenuEntry {
  name: string;
  price: number;
  basePrice: number;
}

export type CustomMenuMap = Record<'espresso' | 'americano' | 'croissant', CustomMenuEntry>;

export const DEFAULT_CUSTOM_MENU: CustomMenuMap = {
  espresso: { name: 'Espresso', price: 4, basePrice: 4 },
  americano: { name: 'Americano', price: 5, basePrice: 5 },
  croissant: { name: 'Croissant', price: 3, basePrice: 3 },
};

export interface MenuManagerCallbacks {
  onClose: () => void;
  onSaveMenu: (menu: CustomMenuMap) => void;
  onUiSound: () => void;
}

/**
 * Dynamic Menu & Pricing Manager:
 * - Rename menu & ubah harga jual real-time
 * - Heuristic demand/satisfaction: harga wajar meningkatkan tip & kepuasan,
 *   harga terlalu tinggi memicu reaksi penolakan/penurunan tip.
 */
export class MenuManagerUI {
  private readonly modalEl = document.getElementById('modal-menu-mgr')!;
  private readonly rowsEl = document.getElementById('menu-mgr-rows')!;
  private readonly hintEl = document.getElementById('menu-mgr-hint')!;
  private readonly saveBtn = document.getElementById('btn-menu-mgr-save')!;
  private readonly closeBtn = document.getElementById('btn-menu-mgr-close')!;
  private readonly callbacks: MenuManagerCallbacks;

  private currentMenu: CustomMenuMap = structuredClone(DEFAULT_CUSTOM_MENU);
  private visible = false;

  constructor(callbacks: MenuManagerCallbacks) {
    this.callbacks = callbacks;
    this.closeBtn.addEventListener('click', () => {
      this.callbacks.onUiSound();
      this.callbacks.onClose();
    });
    this.saveBtn.addEventListener('click', () => {
      this.callbacks.onUiSound();
      this.readInputsIntoMenu();
      this.callbacks.onSaveMenu(this.getMenu());
      this.callbacks.onClose();
    });
  }

  public isVisible(): boolean {
    return this.visible;
  }

  public setMenu(menu: Partial<CustomMenuMap>): void {
    this.currentMenu = {
      espresso: { ...DEFAULT_CUSTOM_MENU.espresso, ...(menu.espresso ?? {}) },
      americano: { ...DEFAULT_CUSTOM_MENU.americano, ...(menu.americano ?? {}) },
      croissant: { ...DEFAULT_CUSTOM_MENU.croissant, ...(menu.croissant ?? {}) },
    };
  }

  public getMenu(): CustomMenuMap {
    return structuredClone(this.currentMenu);
  }

  /** Faktor tip & kepuasan berdasarkan kewajaran harga */
  public getPriceFeedback(key: keyof CustomMenuMap): { tipMul: number; label: string } {
    const entry = this.currentMenu[key];
    const ratio = entry.price / entry.basePrice;
    if (ratio <= 0.9) return { tipMul: 1.35, label: 'Murah • Sangat disukai' };
    if (ratio <= 1.25) return { tipMul: 1.0, label: 'Wajar • Seimbang' };
    if (ratio <= 1.65) return { tipMul: 0.6, label: 'Agak mahal • Tip turun' };
    return { tipMul: 0.25, label: 'Terlalu mahal • Pelanggan ragu' };
  }

  public open(): void {
    this.visible = true;
    this.renderRows();
    this.modalEl.classList.remove('hidden');
  }

  public close(): void {
    this.visible = false;
    this.modalEl.classList.add('hidden');
  }

  private renderRows(): void {
    this.rowsEl.innerHTML = '';
    const keys: Array<keyof CustomMenuMap> = ['espresso', 'americano', 'croissant'];
    keys.forEach((key) => {
      const item = this.currentMenu[key];
      const fb = this.getPriceFeedback(key);
      const row = document.createElement('div');
      row.className = 'menu-mgr-row';
      row.innerHTML = `
        <input type="text" class="menu-mgr-input" data-role="name" data-key="${key}" value="${item.name}" maxlength="22" aria-label="Nama menu" />
        <input type="number" class="menu-mgr-price" data-role="price" data-key="${key}" value="${item.price}" min="1" max="50" step="1" aria-label="Harga menu" />
        <span class="menu-mgr-fb" data-fb="${key}">${fb.label}</span>
      `;
      const priceInput = row.querySelector('[data-role="price"]') as HTMLInputElement;
      priceInput.addEventListener('input', () => {
        const val = Math.max(1, Math.min(50, Number(priceInput.value) || item.basePrice));
        this.currentMenu[key].price = val;
        const fbSpan = row.querySelector(`[data-fb="${key}"]`) as HTMLElement;
        fbSpan.textContent = this.getPriceFeedback(key).label;
        this.updateHint();
      });
      this.rowsEl.appendChild(row);
    });
    this.updateHint();
  }

  private readInputsIntoMenu(): void {
    this.rowsEl.querySelectorAll('[data-role="name"]').forEach((el) => {
      const inp = el as HTMLInputElement;
      const key = inp.dataset.key as keyof CustomMenuMap;
      const trimmed = inp.value.trim();
      if (trimmed) this.currentMenu[key].name = trimmed;
    });
    this.rowsEl.querySelectorAll('[data-role="price"]').forEach((el) => {
      const inp = el as HTMLInputElement;
      const key = inp.dataset.key as keyof CustomMenuMap;
      const num = Number(inp.value);
      if (Number.isFinite(num) && num >= 1) {
        this.currentMenu[key].price = Math.min(50, Math.round(num));
      }
    });
  }

  private updateHint(): void {
    const avgRatio =
      (this.currentMenu.espresso.price / this.currentMenu.espresso.basePrice +
        this.currentMenu.americano.price / this.currentMenu.americano.basePrice +
        this.currentMenu.croissant.price / this.currentMenu.croissant.basePrice) /
      3;
    this.hintEl.textContent =
      avgRatio > 1.5
        ? 'Peringatan: harga rata-rata cukup tinggi, pelanggan lebih pelit tip.'
        : 'Harga wajar menjaga rating dan tip tetap optimal.';
  }
}
