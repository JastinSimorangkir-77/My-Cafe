import type * as THREE from 'three';

/** Label aksi kontekstual sesuai spesifikasi */
export type InteractVerb = 'Sentuh' | 'Ambil' | 'Taruh' | 'Seduh' | 'Sajikan' | 'Bersihkan';

export type HeldItemType = 'none' | 'cup_empty' | 'cup_coffee' | 'cup_dirty';

export interface InteractContext {
  holding: HeldItemType;
  setHolding: (item: HeldItemType) => void;
  showToast: (message: string) => void;
  emitSteam: (position: THREE.Vector3, count?: number, scale?: number) => void;
  playHandAction: () => void;
  triggerHaptic: (durationMs?: number) => void;
}

export interface Interactable {
  id: string;
  label: string;
  object: THREE.Object3D;
  /** Ambil label verb kontekstual berdasarkan item yang sedang dipegang pemain */
  getVerb: (holding: HeldItemType) => InteractVerb | null;
  /** Eksekusi interaksi */
  interact: (ctx: InteractContext) => void;
}
