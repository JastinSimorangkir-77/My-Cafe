import type { StaffRoleKey } from '../config/balance';
import type { CustomMenuMap } from '../ui/MenuManagerUI';
import { DEFAULT_CUSTOM_MENU } from '../ui/MenuManagerUI';
import type { StockKey } from './EconomySystem';

export interface PlacedItemSave {
  uid: string;
  itemId: string;
  x: number;
  z: number;
  rotY: number;
}

export interface AudioSettingsSave {
  master: number;
  music: number;
  sfx: number;
  ambient: number;
  ui: number;
  muted: boolean;
}

export interface StaffSaveRecord {
  id: string;
  candidateId: string;
  name: string;
  role: StaffRoleKey;
  personality: string;
  level: number;
  speed: number;
  accuracy: number;
  dailyWage: number;
  morale: number;
  stamina: number;
  skinColor: string;
  hairColor: string;
  shirtColor: string;
}

export const DEFAULT_AUDIO_SETTINGS: AudioSettingsSave = {
  master: 0.82,
  music: 0.68,
  sfx: 0.85,
  ambient: 0.45,
  ui: 0.72,
  muted: false,
};

export interface SaveDataV6 {
  schemaVersion: 6;
  savedAt: number;
  money: number;
  loanDebt: number;
  level: number;
  xp: number;
  rating: number;
  day: number;
  stock: Record<StockKey, number>;
  inventory: Record<string, number>;
  placedItems: PlacedItemSave[];
  audio: AudioSettingsSave;
  reducedMotion: boolean;
  staff: StaffSaveRecord[];
  firstHireSeen: boolean;
  customMenu: CustomMenuMap;
  driveThruUnlocked: boolean;
}

const DB_NAME = 'my_cafe_db';
const DB_VERSION = 2;
const STORE_NAME = 'game_save';
const SAVE_KEY = 'primary_slot';

/**
 * IndexedDB SaveSystem dengan migrasi otomatis v1/v2/v3 -> v4 agar save lama tidak pernah hilang.
 */
export class SaveSystem {
  private db: IDBDatabase | null = null;

  public async init(): Promise<void> {
    if (typeof indexedDB === 'undefined') return;
    return new Promise((resolve) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => {
        this.db = req.result;
        resolve();
      };
      req.onerror = () => resolve();
    });
  }

  private migrate(raw: unknown): SaveDataV6 | null {
    if (!raw || typeof raw !== 'object') return null;
    const obj = raw as Record<string, unknown>;
    const version = Number(obj.schemaVersion ?? 1);

    const stockRaw = (obj.stock as Partial<Record<StockKey, number>>) ?? {};
    const menuRaw = (obj.customMenu as Partial<CustomMenuMap>) ?? {};
    const base: SaveDataV6 = {
      schemaVersion: 6,
      savedAt: Number(obj.savedAt ?? Date.now()),
      money: Number(obj.money ?? 500),
      loanDebt: Number(obj.loanDebt ?? 0),
      level: Math.max(1, Number(obj.level ?? 1)),
      xp: Math.max(0, Number(obj.xp ?? 0)),
      rating: Number(obj.rating ?? 5.0),
      day: Math.max(1, Number(obj.day ?? 1)),
      stock: {
        beans: Number(stockRaw.beans ?? 18),
        water: Number(stockRaw.water ?? 18),
        cupTakeaway: Number(stockRaw.cupTakeaway ?? 14),
        cupCeramic: Number(stockRaw.cupCeramic ?? 8),
        croissant: Number(stockRaw.croissant ?? 8),
      },
      inventory: { ...((obj.inventory as Record<string, number>) ?? {}) },
      placedItems: Array.isArray(obj.placedItems) ? (obj.placedItems as PlacedItemSave[]) : [],
      audio: {
        ...DEFAULT_AUDIO_SETTINGS,
        ...((obj.audio as Partial<AudioSettingsSave>) ?? {}),
      },
      reducedMotion: Boolean(obj.reducedMotion),
      staff: version >= 4 && Array.isArray(obj.staff) ? (obj.staff as StaffSaveRecord[]) : [],
      firstHireSeen: version >= 4 ? Boolean(obj.firstHireSeen) : false,
      customMenu: {
        espresso: { ...DEFAULT_CUSTOM_MENU.espresso, ...(menuRaw.espresso ?? {}) },
        americano: { ...DEFAULT_CUSTOM_MENU.americano, ...(menuRaw.americano ?? {}) },
        croissant: { ...DEFAULT_CUSTOM_MENU.croissant, ...(menuRaw.croissant ?? {}) },
      },
      driveThruUnlocked: version >= 6 ? Boolean(obj.driveThruUnlocked) : false,
    };
    return base;
  }

  public async load(): Promise<SaveDataV6 | null> {
    if (!this.db) return null;
    return new Promise((resolve) => {
      try {
        const tx = this.db!.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(SAVE_KEY);
        req.onsuccess = () => resolve(this.migrate(req.result));
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  public async save(data: SaveDataV6): Promise<boolean> {
    if (!this.db) return false;
    return new Promise((resolve) => {
      try {
        const tx = this.db!.transaction(STORE_NAME, 'readwrite');
        const req = tx.objectStore(STORE_NAME).put(data, SAVE_KEY);
        req.onsuccess = () => resolve(true);
        req.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  }

  public async clear(): Promise<void> {
    if (!this.db) return;
    return new Promise((resolve) => {
      try {
        const tx = this.db!.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(SAVE_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
}
