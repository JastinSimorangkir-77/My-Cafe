import * as THREE from 'three';
import { STORE_CATALOG, type StoreCategory, type StoreItemDef } from '../config/balance';
import { buildStoreItemMesh } from '../world/PlaceableFactory';

export interface StoreCallbacks {
  onClose: () => void;
  onConfirmBuy: (item: StoreItemDef) => void;
  onStartPlace: (item: StoreItemDef) => void;
}

/**
 * Menu Store lengkap dengan:
 * - 4 kategori: Perabotan, Aksesoris, Perlengkapan, Bahan
 * - 1 shared WebGLRenderer untuk preview 3D berputar (hemat GPU/konteks di HP)
 * - Status item (Tersedia, Dimiliki, Terkunci, Uang Kurang)
 * - Konfirmasi sebelum membeli
 */
export class StoreUI {
  private readonly modalEl = document.getElementById('modal-store')!;
  private readonly tabsEl = document.getElementById('store-tabs')!;
  private readonly gridEl = document.getElementById('store-grid')!;
  private readonly moneyEl = document.getElementById('store-money')!;
  private readonly closeBtn = document.getElementById('btn-store-close')!;

  private readonly previewCanvas = document.getElementById('store-preview-canvas') as HTMLCanvasElement;
  private readonly detailNameEl = document.getElementById('store-detail-name')!;
  private readonly detailDescEl = document.getElementById('store-detail-desc')!;
  private readonly detailPriceEl = document.getElementById('store-detail-price')!;
  private readonly detailStatusEl = document.getElementById('store-detail-status')!;
  private readonly actionBtn = document.getElementById('btn-store-action')!;
  private readonly placeBtn = document.getElementById('btn-store-place')!;

  private readonly confirmEl = document.getElementById('store-confirm')!;
  private readonly confirmTextEl = document.getElementById('store-confirm-text')!;
  private readonly confirmYesBtn = document.getElementById('btn-store-confirm-yes')!;
  private readonly confirmNoBtn = document.getElementById('btn-store-confirm-no')!;

  private readonly callbacks: StoreCallbacks;
  private activeCategory: StoreCategory = 'perabotan';
  private selectedItem: StoreItemDef = STORE_CATALOG.find((i) => i.category === 'perabotan')!;
  private pendingBuyItem: StoreItemDef | null = null;

  private currentMoney = 500;
  private currentLevel = 1;
  private inventory: Record<string, number> = {};

  // Single lightweight 3D preview renderer
  private readonly pRenderer: THREE.WebGLRenderer;
  private readonly pScene = new THREE.Scene();
  private readonly pCamera = new THREE.PerspectiveCamera(42, 1, 0.1, 20);
  private previewMesh: THREE.Group | null = null;
  private visible = false;

  constructor(callbacks: StoreCallbacks) {
    this.callbacks = callbacks;

    this.pRenderer = new THREE.WebGLRenderer({
      canvas: this.previewCanvas,
      alpha: true,
      antialias: true,
    });
    this.pRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.pRenderer.setSize(220, 165, false);
    this.pCamera.position.set(1.9, 1.5, 2.2);
    this.pCamera.lookAt(0, 0.45, 0);

    const amb = new THREE.HemisphereLight('#FFF6E8', '#5B4031', 1.1);
    const key = new THREE.DirectionalLight('#FFE2B8', 1.4);
    key.position.set(3, 4, 3);
    this.pScene.add(amb, key);

    this.closeBtn.addEventListener('click', () => this.callbacks.onClose());

    this.tabsEl.querySelectorAll('button').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cat = btn.dataset.cat as StoreCategory | undefined;
        if (!cat) return;
        this.activeCategory = cat;
        this.tabsEl.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === btn));
        const first = STORE_CATALOG.find((i) => i.category === cat);
        if (first) this.selectItem(first);
        this.renderGrid();
      });
    });

    this.actionBtn.addEventListener('click', () => {
      if (!this.selectedItem) return;
      if (this.currentLevel < this.selectedItem.unlockLevel) return;
      if (this.currentMoney < this.selectedItem.price) return;
      this.pendingBuyItem = this.selectedItem;
      this.confirmTextEl.textContent = `Beli "${this.selectedItem.name}" seharga $${this.selectedItem.price}?`;
      this.confirmEl.classList.remove('hidden');
    });

    this.confirmYesBtn.addEventListener('click', () => {
      if (this.pendingBuyItem) {
        this.callbacks.onConfirmBuy(this.pendingBuyItem);
      }
      this.pendingBuyItem = null;
      this.confirmEl.classList.add('hidden');
    });

    this.confirmNoBtn.addEventListener('click', () => {
      this.pendingBuyItem = null;
      this.confirmEl.classList.add('hidden');
    });

    this.placeBtn.addEventListener('click', () => {
      if (this.selectedItem && (this.inventory[this.selectedItem.id] ?? 0) > 0) {
        this.callbacks.onStartPlace(this.selectedItem);
      }
    });
  }

  public isVisible(): boolean {
    return this.visible;
  }

  public open(money: number, level: number, inventory: Record<string, number>): void {
    this.visible = true;
    this.currentMoney = money;
    this.currentLevel = level;
    this.inventory = { ...inventory };
    this.moneyEl.textContent = `$${Math.round(money)}`;
    this.confirmEl.classList.add('hidden');
    this.modalEl.classList.remove('hidden');
    this.selectItem(this.selectedItem);
    this.renderGrid();
  }

  public refreshState(money: number, level: number, inventory: Record<string, number>): void {
    this.currentMoney = money;
    this.currentLevel = level;
    this.inventory = { ...inventory };
    this.moneyEl.textContent = `$${Math.round(money)}`;
    this.renderGrid();
    this.updateDetailPanel();
  }

  public close(): void {
    this.visible = false;
    this.confirmEl.classList.add('hidden');
    this.modalEl.classList.add('hidden');
  }

  private selectItem(item: StoreItemDef): void {
    this.selectedItem = item;
    if (this.previewMesh) {
      this.pScene.remove(this.previewMesh);
    }
    this.previewMesh = buildStoreItemMesh(item.id);
    this.pScene.add(this.previewMesh);
    this.updateDetailPanel();
  }

  private getStatus(item: StoreItemDef): { label: string; cls: string; canBuy: boolean } {
    const ownedCount = this.inventory[item.id] ?? 0;
    if (this.currentLevel < item.unlockLevel) {
      return { label: `Terkunci (Lv ${item.unlockLevel})`, cls: 'locked', canBuy: false };
    }
    if (this.currentMoney < item.price) {
      return { label: 'Uang Kurang', cls: 'poor', canBuy: false };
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

    this.actionBtn.toggleAttribute('disabled', !status.canBuy);
    this.actionBtn.textContent = status.canBuy ? 'Beli Barang' : status.label;

    const showPlace = Boolean(item.placeable && ownedCount > 0);
    this.placeBtn.classList.toggle('hidden', !showPlace);
    if (showPlace) {
      this.placeBtn.textContent = `Pasang (${ownedCount})`;
    }
  }

  private renderGrid(): void {
    const items = STORE_CATALOG.filter((i) => i.category === this.activeCategory);
    this.gridEl.innerHTML = '';

    items.forEach((item) => {
      const st = this.getStatus(item);
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `store-card ${this.selectedItem.id === item.id ? 'selected' : ''}`;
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
        this.selectItem(item);
        this.renderGrid();
      });
      this.gridEl.appendChild(card);
    });
  }

  public update(dt: number): void {
    if (!this.visible) return;
    if (this.previewMesh) {
      this.previewMesh.rotation.y += dt * 0.9;
    }
    this.pRenderer.render(this.pScene, this.pCamera);
  }
}
