import type * as THREE from 'three';
import type { BrewQuality } from '../core/OrderSystem';

export type InteractVerb =
  | 'Sentuh'
  | 'Ambil'
  | 'Taruh'
  | 'Giling'
  | 'Seduh'
  | 'Sajikan'
  | 'Bersihkan'
  | 'Cuci'
  | 'Buang'
  | 'Pesan';

export type HeldItemType =
  | 'none'
  | 'cup_takeaway_empty'
  | 'cup_ceramic_empty'
  | 'cup_takeaway_ground'
  | 'cup_ceramic_ground'
  | 'cup_takeaway_espresso'
  | 'cup_ceramic_espresso'
  | 'cup_takeaway_americano'
  | 'cup_ceramic_americano'
  | 'cup_dirty'
  | 'croissant';

export interface HeldCupMeta {
  quality: BrewQuality | null;
}

export interface InteractContext {
  holding: HeldItemType;
  holdingQuality: BrewQuality | null;
  setHolding: (item: HeldItemType, quality?: BrewQuality | null) => void;
  showToast: (message: string) => void;
  emitSteam: (position: THREE.Vector3, count?: number, scale?: number) => void;
  playHandAction: () => void;
  triggerHaptic: (durationMs?: number) => void;
  triggerMicroShake: (intensity?: number, duration?: number) => void;
}

export interface Interactable {
  id: string;
  label: string;
  object: THREE.Object3D;
  getVerb: (holding: HeldItemType) => InteractVerb | null;
  interact: (ctx: InteractContext) => void;
}

export function isTakeawayCup(item: HeldItemType): boolean {
  return item.startsWith('cup_takeaway_');
}

export function isCeramicCup(item: HeldItemType): boolean {
  return item.startsWith('cup_ceramic_');
}

export function isEmptyCup(item: HeldItemType): boolean {
  return item === 'cup_takeaway_empty' || item === 'cup_ceramic_empty';
}

export function isGroundCup(item: HeldItemType): boolean {
  return item === 'cup_takeaway_ground' || item === 'cup_ceramic_ground';
}

export function isEspressoCup(item: HeldItemType): boolean {
  return item === 'cup_takeaway_espresso' || item === 'cup_ceramic_espresso';
}

export function isAmericanoCup(item: HeldItemType): boolean {
  return item === 'cup_takeaway_americano' || item === 'cup_ceramic_americano';
}

export function isFinishedDrink(item: HeldItemType): boolean {
  return isEspressoCup(item) || isAmericanoCup(item);
}

export function getHeldLabel(item: HeldItemType): string {
  switch (item) {
    case 'cup_takeaway_empty':
      return 'Gelas Takeaway (Kosong)';
    case 'cup_ceramic_empty':
      return 'Gelas Keramik (Kosong)';
    case 'cup_takeaway_ground':
      return 'Gelas Takeaway (Kopi Giling)';
    case 'cup_ceramic_ground':
      return 'Gelas Keramik (Kopi Giling)';
    case 'cup_takeaway_espresso':
      return 'Espresso (Takeaway)';
    case 'cup_ceramic_espresso':
      return 'Espresso (Keramik)';
    case 'cup_takeaway_americano':
      return 'Americano (Takeaway)';
    case 'cup_ceramic_americano':
      return 'Americano (Keramik)';
    case 'cup_dirty':
      return 'Gelas Keramik Kotor';
    case 'croissant':
      return 'Croissant Hangat';
    default:
      return '';
  }
}
