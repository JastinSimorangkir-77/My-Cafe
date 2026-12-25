import { ROOM_CONFIG } from '../config/balance';
import type { Collider2D } from '../world/CafeRoom';

export interface GridPoint {
  x: number;
  z: number;
}

interface AStarNode {
  gx: number;
  gz: number;
  g: number;
  f: number;
  parent: AStarNode | null;
}

/**
 * Pathfinding A* berbasis grid untuk NPC pelanggan agar berjalan mulus
 * menghindari meja, kursi, counter, dan dinding tanpa menembus objek.
 */
export class PathfindingGrid {
  private readonly cellSize = 0.45;
  private readonly minX = -ROOM_CONFIG.width / 2 + 0.1;
  private readonly minZ = -ROOM_CONFIG.depth / 2 + 0.1;
  private readonly cols: number;
  private readonly rows: number;
  private readonly blocked: Uint8Array;

  constructor(colliders: Collider2D[]) {
    this.cols = Math.ceil((ROOM_CONFIG.width - 0.2) / this.cellSize);
    this.rows = Math.ceil((ROOM_CONFIG.depth + 3.2) / this.cellSize);
    this.blocked = new Uint8Array(this.cols * this.rows);
    this.rebuild(colliders);
  }

  public rebuild(colliders: Collider2D[]): void {
    this.blocked.fill(0);
    const pad = 0.24; // radius keamanan NPC

    for (let gz = 0; gz < this.rows; gz++) {
      for (let gx = 0; gx < this.cols; gx++) {
        const wx = this.gridToWorldX(gx);
        const wz = this.gridToWorldZ(gz);

        // Dinding depan kiri/kanan selain bukaan pintu (-0.62..+0.62)
        if (wz > ROOM_CONFIG.depth / 2 - 0.25 && wz < ROOM_CONFIG.depth / 2 + 0.35) {
          if (wx < -0.55 || wx > 0.55) {
            this.blocked[gz * this.cols + gx] = 1;
            continue;
          }
        }

        for (const box of colliders) {
          if (box.isDoor) continue; // NPC boleh melewati pintu (pintu otomatis mengayun)
          if (
            wx >= box.minX - pad &&
            wx <= box.maxX + pad &&
            wz >= box.minZ - pad &&
            wz <= box.maxZ + pad
          ) {
            this.blocked[gz * this.cols + gx] = 1;
            break;
          }
        }
      }
    }
  }

  private worldToGridX(x: number): number {
    return Math.max(0, Math.min(this.cols - 1, Math.floor((x - this.minX) / this.cellSize)));
  }

  private worldToGridZ(z: number): number {
    return Math.max(0, Math.min(this.rows - 1, Math.floor((z - this.minZ) / this.cellSize)));
  }

  private gridToWorldX(gx: number): number {
    return this.minX + (gx + 0.5) * this.cellSize;
  }

  private gridToWorldZ(gz: number): number {
    return this.minZ + (gz + 0.5) * this.cellSize;
  }

  private isWalkable(gx: number, gz: number): boolean {
    if (gx < 0 || gx >= this.cols || gz < 0 || gz >= this.rows) return false;
    return this.blocked[gz * this.cols + gx] === 0;
  }

  private findNearestWalkable(gx: number, gz: number): [number, number] {
    if (this.isWalkable(gx, gz)) return [gx, gz];
    for (let rad = 1; rad <= 5; rad++) {
      for (let dz = -rad; dz <= rad; dz++) {
        for (let dx = -rad; dx <= rad; dx++) {
          if (this.isWalkable(gx + dx, gz + dz)) return [gx + dx, gz + dz];
        }
      }
    }
    return [gx, gz];
  }

  public findPath(start: GridPoint, goal: GridPoint): GridPoint[] {
    const [sx, sz] = this.findNearestWalkable(this.worldToGridX(start.x), this.worldToGridZ(start.z));
    const [tx, tz] = this.findNearestWalkable(this.worldToGridX(goal.x), this.worldToGridZ(goal.z));

    const open: AStarNode[] = [];
    const closed = new Uint8Array(this.cols * this.rows);
    const gScores = new Float32Array(this.cols * this.rows).fill(Infinity);

    const h = (ax: number, az: number) => Math.hypot(tx - ax, tz - az);

    open.push({ gx: sx, gz: sz, g: 0, f: h(sx, sz), parent: null });
    gScores[sz * this.cols + sx] = 0;

    const dirs = [
      [1, 0, 1],
      [-1, 0, 1],
      [0, 1, 1],
      [0, -1, 1],
      [1, 1, 1.41],
      [-1, 1, 1.41],
      [1, -1, 1.41],
      [-1, -1, 1.41],
    ];

    let iterations = 0;
    while (open.length > 0 && iterations++ < 420) {
      let bestIdx = 0;
      for (let i = 1; i < open.length; i++) {
        if (open[i].f < open[bestIdx].f) bestIdx = i;
      }
      const current = open.splice(bestIdx, 1)[0];
      const idx = current.gz * this.cols + current.gx;
      if (closed[idx]) continue;
      closed[idx] = 1;

      if (current.gx === tx && current.gz === tz) {
        const path: GridPoint[] = [];
        let node: AStarNode | null = current;
        while (node && node.parent) {
          path.push({ x: this.gridToWorldX(node.gx), z: this.gridToWorldZ(node.gz) });
          node = node.parent;
        }
        path.reverse();
        path.push({ x: goal.x, z: goal.z });
        return path;
      }

      for (const [dx, dz, cost] of dirs) {
        const nx = current.gx + dx;
        const nz = current.gz + dz;
        if (!this.isWalkable(nx, nz)) continue;
        // Cegah corner cutting pada langkah diagonal
        if (dx !== 0 && dz !== 0 && (!this.isWalkable(current.gx + dx, current.gz) || !this.isWalkable(current.gx, current.gz + dz))) {
          continue;
        }

        const nIdx = nz * this.cols + nx;
        if (closed[nIdx]) continue;
        const tentativeG = current.g + cost;
        if (tentativeG < gScores[nIdx]) {
          gScores[nIdx] = tentativeG;
          open.push({
            gx: nx,
            gz: nz,
            g: tentativeG,
            f: tentativeG + h(nx, nz),
            parent: current,
          });
        }
      }
    }

    // Fallback langsung jika jalur terhalang ekstrem
    return [{ x: goal.x, z: goal.z }];
  }
}
