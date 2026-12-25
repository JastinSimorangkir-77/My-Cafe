/**
 * Kontrak arsitektur lintas fase untuk My Cafe.
 * Memastikan modul Fase 2-6 (pesanan, NPC, toko, level, save, karyawan, drive-thru)
 * dapat dipasang tanpa merombak inti Fase 1.
 */

export type MenuItemId =
  | 'espresso'
  | 'americano'
  | 'latte'
  | 'cappuccino'
  | 'esKopiSusu'
  | 'croissant'
  | 'cake';

export type CustomerType = 'takeaway' | 'dine_in' | 'drive_thru';

export interface OrderRecord {
  id: string;
  customerId: string;
  customerType: CustomerType;
  items: MenuItemId[];
  createdAtHour: number;
  patienceMaxSec: number;
  patienceLeftSec: number;
  status: 'waiting' | 'preparing' | 'ready' | 'served' | 'cancelled';
}

export type NpcState =
  | 'entering'
  | 'queueing'
  | 'seating'
  | 'waiting_order'
  | 'drinking'
  | 'leaving';

export interface NpcSnapshot {
  id: string;
  name: string;
  type: CustomerType;
  state: NpcState;
  isRegular: boolean;
  patienceRatio: number;
  assignedTableId: string | null;
}

export type ShopCategory = 'bahan' | 'perlengkapan' | 'dekorasi';

export interface ShopItemDefinition {
  id: string;
  name: string;
  category: ShopCategory;
  price: number;
  unlockLevel: number;
}

export type StaffRole = 'kasir' | 'waiter' | 'barista' | 'cleaner';

export interface StaffSnapshot {
  id: string;
  name: string;
  role: StaffRole;
  level: number;
  dailyWage: number;
  speed: number;
  accuracy: number;
  assignedTaskId: string | null;
}

export interface DriveThruState {
  unlocked: boolean;
  unlockLevel: number;
  unlockCost: number;
  queueLength: number;
}

export interface ProgressionState {
  money: number;
  level: number;
  xp: number;
  rating: number;
  day: number;
  gameHour: number;
}

export interface PlayerPreferences {
  quality: 'low' | 'medium' | 'high';
  headBob: boolean;
  cameraSway: boolean;
  invertY: boolean;
  sensitivity: number;
  haptics: boolean;
}

export interface SaveSchemaV1 {
  schemaVersion: 1;
  savedAtIso: string;
  progression: ProgressionState;
  preferences: PlayerPreferences;
  inventory: Record<string, number>;
  staff: StaffSnapshot[];
  driveThru: DriveThruState;
}
