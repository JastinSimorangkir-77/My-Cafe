import type { HeldItemType, InteractVerb } from '../interaction/Interactable';

export interface GameEventMap {
  'interaction:performed': {
    id: string;
    label: string;
    verb: InteractVerb;
  };
  'player:holdingChanged': {
    item: HeldItemType;
  };
  'door:toggled': {
    open: boolean;
  };
  'settings:changed': {
    key: 'quality' | 'headBob' | 'cameraSway';
    value: string | boolean;
  };
  'app:toast': {
    message: string;
  };
}

type Listener<T> = (payload: T) => void;

export class EventBus {
  private readonly listeners = new Map<keyof GameEventMap, Set<Listener<unknown>>>();

  public on<K extends keyof GameEventMap>(
    event: K,
    listener: Listener<GameEventMap[K]>
  ): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(listener as Listener<unknown>);
    return () => {
      set?.delete(listener as Listener<unknown>);
    };
  }

  public emit<K extends keyof GameEventMap>(event: K, payload: GameEventMap[K]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const listener of set) {
      (listener as Listener<GameEventMap[K]>)(payload);
    }
  }

  public clear(): void {
    this.listeners.clear();
  }
}
