import * as THREE from 'three';
import { STORE_CATALOG, type StoreCategory, type StoreItemDef } from '../config/balance';
import { buildStoreItemMesh } from '../world/PlaceableFactory';

export interface CartEntry {
  item: StoreItemDef;
  qty: number;
}

export interface StoreCallbacks {
  onClose: () => void;
  onCheckoutCart: (entries: CartEntry[]) => void;
  onStartPlace: (item: StoreItemDef) => void;
  onUiSound: () => void;
}

const CATEGORY_ORDER: StoreCategory[] = ['bahan', 'perlengkapan', 'perabotan', 'dekorasi'];
type StoreFilter = 'all' | 'owned' | 'locked';

export class StoreUI {
  private readonly modalEl = document.getElementById('modal-store')!;
  private readonly tabsEl = document.getElementById('store-tabs')!;
  private readonly filtersEl = document.getElementById('store-filters')!;
  private readonly gridEl = document.getElementById('store-grid')!;
  private readonly moneyEl = document.getElementById('store-money')!;
  private readonly closeBtn = document.getElementById('btn-store-close')!;

  private readonly previewCanvas = document.getElementById('store-preview-canvas') as HTMLCanvasElement;
  private readonly detailNameEl = document.getElementById('store-detail-name')!;
  private readonly detailDescEl = document.getElementById('store-detail-desc')!;
  private readonly detailPriceEl = document.getElementById('store-detail-price')!;
  private readonly detailStatusEl = document.getElementById('store-detail-status')!;
  private readonly qtyRowEl = document.getElementById('store-qty-row')!;
  private readonly qtyValEl = document.getElementById('store-qty-val')!;
  private readonly qtyMinusBtn = document.getElementById('btn-qty-minus')!;
  private readonly qtyPlusBtn = document.getElementById('btn-qty-plus')!;
  private readonly actionBtn = document.getElementById('btn-store-action')!;
  private readonly placeBtn = document.getElementById('btn-store-place')!;

  private readonly cartSummaryEl = document.getElementById('store-cart-summary')!;
  private readonly cartBtn = document.getElementById('btn-store-checkout')!;
  private readonly cartClearBtn = document.getElementById('btn-store-cart-clear')!;

  private readonly confirmEl = document.getElementById('store-confirm')!;
  private readonly confirmTextEl = document.getElementById('store-confirm-text')!;
  private readonly confirmYesBtn = document.getElementById('btn-store-confirm-yes')!;
  private readonly confirmNoBtn = document.getElementById('btn-store-confirm-no')!;

  private readonly callbacks: StoreCallbacks;
  private activeCategory: StoreCategory = 'bahan';
  private activeFilter: StoreFilter = 'all';
  private selectedItem: StoreItemDef = STORE_CATALOG[0];
  private selectedQty = 1;
  private cart = new Map<string, number>();

  private currentMoney = 500;
  private currentLevel = 1;
  private inventory: Record<string, number> = {};

  // Single lightweight 3D preview renderer with turntable + rim light
  private readonly pRenderer: THREE.WebGLRenderer;
  private readonly pScene = new THREE.Scene();
  private readonly pCamera = new THREE.PerspectiveCamera(42, 220 / 165, 0.1, 20);
  private readonly turntable = new THREE.Group();
  private previewMesh: THREE.Group | null = null;
  private visible = false;
  private confirmOpen = false;

  constructor(callbacks: StoreCallbacks) {
    this.callbacks = callbacks;

    this.pRenderer = new THREE.WebGLRenderer({
      canvas: this.previewCanvas,
      alpha: true,
      antialias: true,
    });
    this.pRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.pRenderer.setSize(220, 165, false);
    this.pCamera.position.set(1.9, 1.45, 2.2);
    this.pCamera.lookAt(0, 0.42, 0);

    const amb = new THREE.HemisphereLight('#FFF6E8', '#5B4031', 1.1);
    const key = new THREE.DirectionalLight('#FFE2B8', 1.45);
    key.position.set(3, 4, 3);
    const rim = new THREE.DirectionalLight('#C4663F', 0.85);
    rim.position.set(-3, 2, -2.5);

    const plate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.75, 0.82, 0.06, 20),
      new THREE.MeshStandardMaterial({ color: '#D7C4AD', roughness: 0.7 })
    );
    plate.position.y = -0.03;
    this.turntable.add(plate);
    this.pScene.add(amb, key, rim, this.turntable);

    this.closeBtn.addEventListener('click', () => {
      this.callbacks.onUiSound();
      this.callbacks.onClose();
    });

    this.tabsEl.querySelectorAll('button').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cat = btn.dataset.cat as StoreCategory | undefined;
        if (!cat) return;
        this.callbacks.onUiSound();
        this.setCategory(cat);
      });
    });

    this.filtersEl.querySelectorAll('button').forEach((btn) => {
      btn.addEventListener('click', () => {
        const flt = btn.dataset.filter as StoreFilter | undefined;
        if (!flt) return;
        this.callbacks.onUiSound();
        this.activeFilter = flt;
        this.filtersEl.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === btn));
        this.renderGrid();
      });
    });

    this.qtyMinusBtn.addEventListener('click', () => {
      this.selectedQty = Math.max(1, this.selectedQty - 1);
      this.qtyValEl.textContent = String(this.selectedQty);
      this.callbacks.onUiSound();
    });

    this.qtyPlusBtn.addEventListener('click', () => {
      this.selectedQty = Math.min(20, this.selectedQty + 1);
      this.qtyValEl.textContent = String(this.selectedQty);
      this.callbacks.onUiSound();
    });

    this.actionBtn.addEventListener('click', () => {
      if (!this.selectedItem) return;
      if (this.currentLevel < this.selectedItem.unlockLevel) return;
      const qty = this.selectedItem.category === 'bahan' ? this.selectedQty : 1;
      const prev = this.cart.get(this.selectedItem.id) ?? 0;
      this.cart.set(this.selectedItem.id, prev + qty);
      this.callbacks.onUiSound();
      this.updateCartSummary();
    });

    this.cartClearBtn.addEventListener('click', () => {
      this.cart.clear();
      this.callbacks.onUiSound();
      this.updateCartSummary();
    });

    this.cartBtn.addEventListener('click', () => {
      const { entries, total } = this.computeCart();
      if (entries.length === 0) return;
      if (this.currentMoney < total) return;
      this.confirmOpen = true;
      this.confirmTextEl.textContent = `Beli ${entries.reduce((a, b) => a + b.qty, 0)} item total $${total}?`;
      this.confirmEl.classList.remove('hidden');
      this.callbacks.onUiSound();
    });

    this.confirmYesBtn.addEventListener('click', () => {
      const { entries } = this.computeCart();
      this.confirmOpen = false;
      this.confirmEl.classList.add('hidden');
      if (entries.length > 0) {
        this.callbacks.onCheckoutCart(entries);
        this.cart.clear();
        this.updateCartSummary();
      }
    });

    this.confirmNoBtn.addEventListener('click', () => {
      this.confirmOpen = false;
      this.confirmEl.classList.add('hidden');
      this.callbacks.onUiSound();
    });

    this.placeBtn.addEventListener('click', () => {
      if (this.selectedItem && (this.inventory[this.selectedItem.id] ?? 0) > 0) {
        this.callbacks.onUiSound();
        this.callbacks.onStartPlace(this.selectedItem);
      }
    });
  }

  public isVisible(): boolean {
    return this.visible;
  }

  public isConfirmOpen(): boolean {
    return this.confirmOpen;
  }

  public setCategory(cat: StoreCategory): void {
    this.activeCategory = cat;
    this.tabsEl.querySelectorAll('button').forEach((b) => {
      b.classList.toggle('active', b.dataset.cat === cat);
    });
    const first = STORE_CATALOG.find((i) => i.category === cat);
    if (first) this.selectItem(first);
    this.renderGrid();
  }

  public nextCategory(): void {
    const idx = CATEGORY_ORDER.indexOf(this.activeCategory);
    this.setCategory(CATEGORY_ORDER[(idx + 1) % CATEGORY_ORDER.length]);
    this.callbacks.onUiSound();
  }

  public prevCategory(): void {
    const idx = CATEGORY_ORDER.indexOf(this.activeCategory);
    this.setCategory(CATEGORY_ORDER[(idx - 1 + CATEGORY_ORDER.length) % CATEGORY_ORDER.length]);
    this.callbacks.onUiSound();
  }

  public open(money: number, level: number, inventory: Record<string, number>): void {
    this.visible = true;
    this.confirmOpen = false;
    this.currentMoney = money;
    this.currentLevel = level;
    this.inventory = { ...inventory };
    this.moneyEl.textContent = `$${Math.round(money)}`;
    this.confirmEl.classList.add('hidden');
    this.modalEl.classList.remove('hidden');
    this.selectItem(this.selectedItem);
    this.renderGrid();
    this.updateCartSummary();
  }

  public refreshState(money: number, level: number, inventory: Record<string, number>): void {
    this.currentMoney = money;
    this.currentLevel = level;
    this.inventory = { ...inventory };
    this.moneyEl.textContent = `$${Math.round(money)}`;
    this.renderGrid();
    this.updateDetailPanel();
    this.updateCartSummary();
  }

  public close(): void {
    this.visible = false;
    this.confirmOpen = false;
    this.confirmEl.classList.add('hidden');
    this.modalEl.classList.add('hidden');
  }

  private computeCart(): { entries: CartEntry[]; total: number; count: number } {
    const entries: CartEntry[] = [];
    let total = 0;
    let count = 0;
    for (const [id, qty] of this.cart.entries()) {
      const item = STORE_CATALOG.find((i) => i.id === id);
      if (!item || qty <= 0) continue;
      entries.push({ item, qty });
      total += item.price * qty;
      count += qty;
    }
    return { entries, total, count };
  }

  private updateCartSummary(): void {
    const { total, count } = this.computeCart();
    this.cartSummaryEl.textContent = count > 0 ? `Keranjang: ${count} item • Total $${total}` : 'Keranjang kosong';
    const canCheckout = count > 0 && this.currentMoney >= total;
    this.cartBtn.toggleAttribute('disabled', !canCheckout);
    this.cartBtn.textContent =
      count === 0 ? 'Beli Keranjang' : this.currentMoney < total ? `Kurang $${total - Math.round(this.currentMoney)}` : `Checkout ($${total})`;
    this.cartClearBtn.classList.toggle('hidden', count === 0);
  }

  private selectItem(item: StoreItemDef): void {
    this.selectedItem = item;
    this.selectedQty = 1;
    this.qtyValEl.textContent = '1';
    if (this.previewMesh) {
      this.turntable.remove(this.previewMesh);
    }
    this.previewMesh = buildStoreItemMesh(item.id);
    this.turntable.add(this.previewMesh);
    this.updateDetailPanel();
  }

  private getStatus(item: StoreItemDef): { label: string; cls: string; canBuy: boolean } {
    const ownedCount = this.inventory[item.id] ?? 0;
    if (this.currentLevel < item.unlockLevel) {
      return { label: `Terkunci (Lv ${item.unlockLevel})`, cls: 'locked', canBuy: false };
    }
    if (this.currentMoney < item.price) {
      return { label: 'Uang Kurang', cls: 'poor', canBuy: true }; // tetap bisa masuk keranjang
    }
    if (ownedCount > 0 && item.placeable) {
      return { label: `Dimiliki (${ownedCount})`, cls: 'owned', canBuy: true };
    }
    return { label: 'Tersedia', cls: 'ok', canBuy: true };
  }

  private updateDetailPanel(): void {
    const item = this.selectedItem;
    const status = this.getStatus(item);
    const ownedCount = this.inventory[item.id] ?? 0;

    this.detailNameEl.textContent = item.name;
    this.detailDescEl.textContent = item.description;
    this.detailPriceEl.textContent = `$${item.price}`;
    this.detailStatusEl.textContent = status.label;
    this.detailStatusEl.className = `store-status ${status.cls}`;

    this.qtyRowEl.classList.toggle('hidden', item.category !== 'bahan');
    this.actionBtn.toggleAttribute('disabled', this.currentLevel < item.unlockLevel);
    this.actionBtn.textContent =
      this.currentLevel < item.unlockLevel ? status.label : '+ Keranjang';

    const showPlace = Boolean(item.placeable && ownedCount > 0);
    this.placeBtn.classList.toggle('hidden', !showPlace);
    if (showPlace) {
      this.placeBtn.textContent = `Pasang (${ownedCount})`;
    }
  }

  private renderGrid(): void {
    const items = STORE_CATALOG.filter((i) => {
      if (i.category !== this.activeCategory) return false;
      if (this.activeFilter === 'owned') return (this.inventory[i.id] ?? 0) > 0;
      if (this.activeFilter === 'locked') return this.currentLevel < i.unlockLevel;
      return true;
    });
    this.gridEl.innerHTML = '';

    if (items.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'store-empty';
      empty.textContent = 'Tidak ada item pada filter ini.';
      this.gridEl.appendChild(empty);
      return;
    }

    items.forEach((item, idx) => {
      const st = this.getStatus(item);
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `store-card ${this.selectedItem.id === item.id ? 'selected' : ''}`;
      card.style.animationDelay = `${idx * 0.04}s`;
      card.innerHTML = `
        <div class="store-swatch" style="background:${item.previewColor ?? '#C4663F'}"></div>
        <div class="store-card-info">
          <div class="store-card-name">${item.name}</div>
          <div class="store-card-meta">
            <span class="store-card-price">$${item.price}</span>
            <span class="store-status-pill ${st.cls}">${st.label}</span>
          </div>
        </div>
      `;
      card.addEventListener('click', () => {
        this.callbacks.onUiSound();
        this.selectItem(item);
        this.renderGrid();
      });
      this.gridEl.appendChild(card);
    });
  }

  public update(dt: number): void {
    if (!this.visible) return;
    this.turntable.rotation.y += dt * 0.85;
    this.pRenderer.render(this.pScene, this.pCamera);
  }
}
