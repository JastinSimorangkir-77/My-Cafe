import type { StockKey } from './EconomySystem';

export interface PlacedItemSave {
  uid: string;
  itemId: string;
  x: number;
  z: number;
  rotY: number;
}

export interface SaveDataV2 {
  schemaVersion: 2;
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
}

const DB_NAME = 'my_cafe_db';
const DB_VERSION = 1;
const STORE_NAME = 'game_save';
const SAVE_KEY = 'primary_slot';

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
      req.onerror = () => {
        resolve();
      };
    });
  }

  public async load(): Promise<SaveDataV2 | null> {
    if (!this.db) return null;
    return new Promise((resolve) => {
      try {
        const tx = this.db!.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(SAVE_KEY);
        req.onsuccess = () => {
          const data = req.result as SaveDataV2 | undefined;
          if (data && data.schemaVersion === 2) {
            resolve(data);
          } else {
            resolve(null);
          }
        };
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  public async save(data: SaveDataV2): Promise<boolean> {
    if (!this.db) return false;
    return new Promise((resolve) => {
      try {
        const tx = this.db!.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.put(data, SAVE_KEY);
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
