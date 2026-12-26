import type { StockKey } from './EconomySystem';

export interface PlacedItemSave {
  uid: string;
  itemId: string;
  x: number;
  z: number;
  rotY: number;
}

export interface AudioSettingsSave {
  master: number; // 0..1
  music: number;
  sfx: number;
  ambient: number;
  ui: number;
  muted: boolean;
}

export const DEFAULT_AUDIO_SETTINGS: AudioSettingsSave = {
  master: 0.82,
  music: 0.68,
  sfx: 0.85,
  ambient: 0.45,
  ui: 0.72,
  muted: false,
};

export interface SaveDataV3 {
  schemaVersion: 3;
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
}

const DB_NAME = 'my_cafe_db';
const DB_VERSION = 2;
const STORE_NAME = 'game_save';
const SAVE_KEY = 'primary_slot';

/**
 * IndexedDB SaveSystem dengan migrasi otomatis v1/v2 -> v3 agar save lama tidak pernah hilang.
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

  private migrate(raw: unknown): SaveDataV3 | null {
    if (!raw || typeof raw !== 'object') return null;
    const obj = raw as Record<string, unknown>;
    const version = Number(obj.schemaVersion ?? 1);

    if (version === 3) {
      return {
        ...(obj as unknown as SaveDataV3),
        audio: {
          ...DEFAULT_AUDIO_SETTINGS,
          ...((obj.audio as Partial<AudioSettingsSave>) ?? {}),
        },
        reducedMotion: Boolean(obj.reducedMotion),
      };
    }

    // Migrasi aman dari v2 atau v1 ke v3
    const stockRaw = (obj.stock as Partial<Record<StockKey, number>>) ?? {};
    return {
      schemaVersion: 3,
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
      audio: { ...DEFAULT_AUDIO_SETTINGS },
      reducedMotion: false,
    };
  }

  public async load(): Promise<SaveDataV3 | null> {
    if (!this.db) return null;
    return new Promise((resolve) => {
      try {
        const tx = this.db!.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(SAVE_KEY);
        req.onsuccess = () => {
          resolve(this.migrate(req.result));
        };
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  public async save(data: SaveDataV3): Promise<boolean> {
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
