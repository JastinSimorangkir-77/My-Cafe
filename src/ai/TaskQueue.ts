import type { StaffRoleKey } from '../config/balance';

export type StaffTaskType =
  | 'take_order'
  | 'brew_drink'
  | 'serve_dine_in'
  | 'clean_table'
  | 'wash_cup';

export interface StaffTask {
  id: string;
  type: StaffTaskType;
  roleHint: StaffRoleKey;
  priority: number;
  targetId: string;
  stationKey: string;
  reservedBy: string | null;
}

/**
 * TaskQueue terpusat dengan reservasi tugas & alat/stasiun.
 * Satu tugas dan satu stasiun hanya bisa dipegang satu aktor pada satu waktu.
 * Pemain selalu boleh mengambil alih lewat releaseByTarget().
 */
export class TaskQueue {
  private readonly tasks = new Map<string, StaffTask>();
  private readonly reservedStations = new Map<string, string>(); // stationKey -> actorId

  public upsertTask(task: Omit<StaffTask, 'reservedBy'>): void {
    const existing = this.tasks.get(task.id);
    if (existing) {
      existing.priority = task.priority;
      existing.stationKey = task.stationKey;
      return;
    }
    this.tasks.set(task.id, { ...task, reservedBy: null });
  }

  public removeTask(taskId: string): void {
    const t = this.tasks.get(taskId);
    if (!t) return;
    if (t.reservedBy && this.reservedStations.get(t.stationKey) === t.reservedBy) {
      this.reservedStations.delete(t.stationKey);
    }
    this.tasks.delete(taskId);
  }

  public reserveNextForRole(actorId: string, role: StaffRoleKey): StaffTask | null {
    const candidates: StaffTask[] = [];
    for (const t of this.tasks.values()) {
      if (t.roleHint !== role) continue;
      if (t.reservedBy !== null) continue;
      const stationHolder = this.reservedStations.get(t.stationKey);
      if (stationHolder && stationHolder !== actorId) continue;
      candidates.push(t);
    }

    if (candidates.length === 0) return null;
    candidates.sort((a, b) => b.priority - a.priority);

    const chosen = candidates[0];
    chosen.reservedBy = actorId;
    this.reservedStations.set(chosen.stationKey, actorId);
    return chosen;
  }

  public releaseByActor(actorId: string): void {
    for (const t of this.tasks.values()) {
      if (t.reservedBy === actorId) {
        t.reservedBy = null;
      }
    }
    for (const [station, holder] of this.reservedStations.entries()) {
      if (holder === actorId) {
        this.reservedStations.delete(station);
      }
    }
  }

  public completeTask(taskId: string, actorId: string): void {
    const t = this.tasks.get(taskId);
    if (!t) return;
    if (this.reservedStations.get(t.stationKey) === actorId) {
      this.reservedStations.delete(t.stationKey);
    }
    this.tasks.delete(taskId);
  }

  /** Dipanggil saat pemain mengambil alih tugas/stasiun secara manual */
  public forceReleaseByTarget(targetId: string): string | null {
    for (const t of this.tasks.values()) {
      if (t.targetId === targetId) {
        const prevActor = t.reservedBy;
        if (prevActor && this.reservedStations.get(t.stationKey) === prevActor) {
          this.reservedStations.delete(t.stationKey);
        }
        this.tasks.delete(t.id);
        return prevActor;
      }
    }
    return null;
  }

  public clearAll(): void {
    this.tasks.clear();
    this.reservedStations.clear();
  }

  public getSnapshot(): StaffTask[] {
    return Array.from(this.tasks.values());
  }
}
