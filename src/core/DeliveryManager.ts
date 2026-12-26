import * as THREE from 'three';
import { PALETTE, ROOM_CONFIG, type StoreItemDef } from '../config/balance';
import type { Interactable } from '../interaction/Interactable';

export interface ActiveDelivery {
  id: string;
  item: StoreItemDef;
  remainingSec: number;
  totalSec: number;
  completed: boolean;
  el: HTMLElement;
}

export interface DeliveryCallbacks {
  onDeliveryComplete: (item: StoreItemDef) => void;
  onParcelInteract: (parcelId: string, item: StoreItemDef) => void;
}

const DELIVERY_DURATION_SEC = 20;

interface WorldParcel {
  id: string;
  item: StoreItemDef;
  mesh: THREE.Group;
  dropProgress: number;
  targetY: number;
}

/**
 * Pipeline Pengiriman Aksesoris:
 * - Countdown 20s tersinkronisasi delta time game (otomatis pause saat game pause)
 * - Transisi selesai ke ikon ceklis (✓) dengan pop-scale + fade/slide out
 * - Spawn kotak paket kardus interaktif di depan pintu masuk kafe dengan drop bounce easing
 */
export class DeliveryManager {
  public readonly group = new THREE.Group();
  private readonly listEl = document.getElementById('delivery-queue')!;
  private readonly deliveries: ActiveDelivery[] = [];
  private readonly parcels = new Map<string, WorldParcel>();
  private readonly callbacks: DeliveryCallbacks;
  private seq = 1;

  constructor(callbacks: DeliveryCallbacks) {
    this.callbacks = callbacks;
  }

  public enqueue(item: StoreItemDef): void {
    const id = `dlv-${this.seq++}`;
    const el = document.createElement('div');
    el.className = 'delivery-toast';
    el.innerHTML = `
      <div class="delivery-row">
        <span class="delivery-name">Kurir: ${item.name}</span>
        <span class="delivery-timer">${DELIVERY_DURATION_SEC}s</span>
      </div>
      <div class="delivery-track"><div class="delivery-fill"></div></div>
    `;
    this.listEl.appendChild(el);

    this.deliveries.push({
      id,
      item,
      remainingSec: DELIVERY_DURATION_SEC,
      totalSec: DELIVERY_DURATION_SEC,
      completed: false,
      el,
    });
  }

  public update(dt: number): void {
    // 1. Update delivery countdowns (delta-time synced, pauses when caller pauses)
    for (let i = this.deliveries.length - 1; i >= 0; i--) {
      const d = this.deliveries[i];
      if (d.completed) continue;

      d.remainingSec = Math.max(0, d.remainingSec - dt);
      const pct = ((d.totalSec - d.remainingSec) / d.totalSec) * 100;
      const timerEl = d.el.querySelector('.delivery-timer') as HTMLElement;
      const fillEl = d.el.querySelector('.delivery-fill') as HTMLElement;
      timerEl.textContent = `${Math.ceil(d.remainingSec)}s`;
      fillEl.style.width = `${Math.min(100, Math.max(0, pct))}%`;

      if (d.remainingSec <= 0) {
        d.completed = true;
        this.completeDelivery(d);
        this.deliveries.splice(i, 1);
      }
    }

    // 2. Animate spawned parcel drop-in bounce
    for (const p of this.parcels.values()) {
      if (p.dropProgress < 1) {
        p.dropProgress = Math.min(1, p.dropProgress + dt * 2.4);
        const t = p.dropProgress;
        // Ease-out bounce
        const n1 = 7.5625;
        const d1 = 2.75;
        let b = 0;
        if (t < 1 / d1) b = n1 * t * t;
        else if (t < 2 / d1) b = n1 * (t -= 1.5 / d1) * t + 0.75;
        else if (t < 2.5 / d1) b = n1 * (t -= 2.25 / d1) * t + 0.9375;
        else b = n1 * (t -= 2.625 / d1) * t + 0.984375;
        p.mesh.position.y = THREE.MathUtils.lerp(2.6, p.targetY, b);
      }
    }
  }

  private completeDelivery(d: ActiveDelivery): void {
    d.el.classList.add('done');
    d.el.innerHTML = `
      <div class="delivery-row">
        <span class="delivery-check-pop">✓</span>
        <span class="delivery-name">${d.item.name} tiba di depan pintu!</span>
      </div>
    `;
    this.callbacks.onDeliveryComplete(d.item);

    window.setTimeout(() => {
      d.el.classList.add('exit');
      window.setTimeout(() => d.el.remove(), 340);
    }, 1800);
  }

  public spawnParcel(item: StoreItemDef): Interactable {
    const id = `parcel-${this.seq++}`;
    const g = new THREE.Group();
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.44, 0.56),
      new THREE.MeshStandardMaterial({ color: '#C79B68', roughness: 0.82 })
    );
    box.position.y = 0.22;
    box.castShadow = true;
    box.receiveShadow = true;
    g.add(box);

    const tape = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 0.04, 0.14),
      new THREE.MeshStandardMaterial({ color: PALETTE.terracotta, roughness: 0.65 })
    );
    tape.position.y = 0.43;
    g.add(tape);

    const slotOffset = (this.parcels.size % 4) * 0.68 - 0.9;
    g.position.set(slotOffset, 2.6, ROOM_CONFIG.depth / 2 + 1.15);
    this.group.add(g);

    this.parcels.set(id, { id, item, mesh: g, dropProgress: 0, targetY: 0 });

    return {
      id,
      label: `Paket: ${item.name}`,
      object: g,
      getVerb: () => 'Ambil',
      interact: () => {
        this.callbacks.onParcelInteract(id, item);
      },
    };
  }

  public removeParcel(parcelId: string): void {
    const p = this.parcels.get(parcelId);
    if (!p) return;
    this.group.remove(p.mesh);
    this.parcels.delete(parcelId);
  }

  public clearAll(): void {
    for (const d of this.deliveries) d.el.remove();
    this.deliveries.length = 0;
    for (const p of this.parcels.values()) this.group.remove(p.mesh);
    this.parcels.clear();
  }
}
