import { OVEN_CONFIG, type DrinkId } from '../config/balance';
import type { BrewQuality } from './OrderSystem';
import type { HeldItemType } from '../interaction/Interactable';

export interface OvenSlot {
  index: number;
  occupied: boolean;
  item: HeldItemType;
  drink: DrinkId | null;
  takeaway: boolean;
  quality: BrewQuality | null;
  warmLeftSec: number;
  warmMaxSec: number;
  expired: boolean;
}

export class WarmerOvenSystem {
  public readonly slots: OvenSlot[] = [];

  constructor() {
    for (let i = 0; i < OVEN_CONFIG.slots; i++) {
      this.slots.push({
        index: i,
        occupied: false,
        item: 'none',
        drink: null,
        takeaway: false,
        quality: null,
        warmLeftSec: 0,
        warmMaxSec: OVEN_CONFIG.warmDurationSec,
        expired: false,
      });
    }
  }

  public storeDrink(
    slotIndex: number,
    item: HeldItemType,
    drink: DrinkId,
    takeaway: boolean,
    quality: BrewQuality | null
  ): boolean {
    const slot = this.slots[slotIndex];
    if (!slot || slot.occupied) return false;
    slot.occupied = true;
    slot.item = item;
    slot.drink = drink;
    slot.takeaway = takeaway;
    slot.quality = quality;
    slot.warmMaxSec = OVEN_CONFIG.warmDurationSec;
    slot.warmLeftSec = OVEN_CONFIG.warmDurationSec;
    slot.expired = false;
    return true;
  }

  public takeSlot(slotIndex: number): OvenSlot | null {
    const slot = this.slots[slotIndex];
    if (!slot || !slot.occupied) return null;
    const copy: OvenSlot = { ...slot };
    slot.occupied = false;
    slot.item = 'none';
    slot.drink = null;
    slot.takeaway = false;
    slot.quality = null;
    slot.warmLeftSec = 0;
    slot.expired = false;
    return copy;
  }

  public findFirstEmptySlot(): number {
    return this.slots.findIndex((s) => !s.occupied);
  }

  public update(dt: number): void {
    for (const slot of this.slots) {
      if (!slot.occupied || slot.expired) continue;
      slot.warmLeftSec = Math.max(0, slot.warmLeftSec - dt);
      if (slot.warmLeftSec <= 0) {
        slot.expired = true;
      }
    }
  }

  public getAverageTempRatio(): number {
    let active = 0;
    let sum = 0;
    for (const s of this.slots) {
      if (!s.occupied) continue;
      active += 1;
      sum += s.expired ? 0 : s.warmLeftSec / s.warmMaxSec;
    }
    return active === 0 ? 0.5 : sum / active;
  }
}
