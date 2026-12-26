import * as THREE from 'three';
import {
  PALETTE,
  STAFF_AI_CONFIG,
  STAFF_CONFIG,
  type StaffCandidateDef,
  type StaffRoleKey,
} from '../config/balance';
import type { TaskQueue, StaffTask } from '../ai/TaskQueue';
import type { StaffSaveRecord } from '../core/SaveSystem';
import type { GridPoint, PathfindingGrid } from './Pathfinding';

export type StaffState = 'idle' | 'menuju' | 'bekerja' | 'istirahat';
export type StaffAnimState = 'idle' | 'walk' | 'carry' | 'brew' | 'wipe' | 'wash' | 'rest';

export interface StaffStations {
  register: GridPoint;
  espresso: GridPoint;
  sink: GridPoint;
  restSpot: GridPoint;
  pickup: GridPoint;
  getTablePos: (tableId: string) => GridPoint;
}

export interface StaffCallbacks {
  onCompleteTakeOrder: () => boolean;
  onCompleteBrewDrink: (orderId: string) => boolean;
  onCompleteServeDineIn: (orderId: string) => boolean;
  onCompleteCleanTable: (tableId: string) => boolean;
  onCompleteWashCup: () => boolean;
  onStaffXpGain: (amount: number, msg: string) => void;
  onShowToast: (msg: string) => void;
}

interface StaffActor {
  record: StaffSaveRecord;
  state: StaffState;
  animState: StaffAnimState;
  root: THREE.Group;
  body: THREE.Mesh;
  head: THREE.Group;
  eyeL: THREE.Group;
  eyeR: THREE.Group;
  browL: THREE.Mesh;
  browR: THREE.Mesh;
  mouth: THREE.Mesh;
  armL: THREE.Mesh;
  armR: THREE.Mesh;
  legL: THREE.Mesh;
  legR: THREE.Mesh;
  trayProp: THREE.Group;
  badgeSprite: THREE.Sprite;
  badgeCanvas: HTMLCanvasElement;
  badgeCtx: CanvasRenderingContext2D;
  badgeTex: THREE.CanvasTexture;
  lastBadgeText: string;

  path: GridPoint[];
  activeTask: StaffTask | null;
  workTimer: number;
  animTime: number;
  blinkTimer: number;
  blinkDuration: number;
  interactCooldown: number;
  idleVarTimer: number;
  stuckTimer: number;
  lastCheckX: number;
  lastCheckZ: number;
  targetYaw: number;
}

export class StaffManager {
  public readonly group = new THREE.Group();
  private readonly actors: StaffActor[] = [];
  private readonly pathfinder: PathfindingGrid;
  private readonly taskQueue: TaskQueue;
  private readonly stations: StaffStations;
  private readonly callbacks: StaffCallbacks;
  private aiSliceCursor = 0;
  private aiSliceTimer = 0;

  constructor(
    pathfinder: PathfindingGrid,
    taskQueue: TaskQueue,
    stations: StaffStations,
    callbacks: StaffCallbacks
  ) {
    this.pathfinder = pathfinder;
    this.taskQueue = taskQueue;
    this.stations = stations;
    this.callbacks = callbacks;
  }

  public getRecords(): StaffSaveRecord[] {
    return this.actors.map((a) => ({ ...a.record }));
  }

  public getTotalDailyWages(): number {
    return this.actors.reduce((sum, a) => sum + a.record.dailyWage, 0);
  }

  public hasCandidate(candidateId: string): boolean {
    return this.actors.some((a) => a.record.candidateId === candidateId);
  }

  public getActorSnapshots(): Array<{
    record: StaffSaveRecord;
    state: StaffState;
    canInteract: boolean;
    cooldownSec: number;
  }> {
    return this.actors.map((a) => ({
      record: { ...a.record },
      state: a.state,
      canInteract: a.interactCooldown <= 0,
      cooldownSec: Math.ceil(Math.max(0, a.interactCooldown)),
    }));
  }

  public applyUnpaidWagePenalty(): void {
    for (const a of this.actors) {
      a.record.morale = Math.max(15, a.record.morale - STAFF_AI_CONFIG.moraleDropUnpaid);
      this.drawBadge(a, 'Lelah');
    }
  }

  public hireCandidate(cand: StaffCandidateDef): StaffSaveRecord {
    const roleCfg = STAFF_CONFIG[cand.role];
    const record: StaffSaveRecord = {
      id: `staff-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      candidateId: cand.id,
      name: cand.name,
      role: cand.role,
      personality: cand.personality,
      level: 1,
      speed: Math.round((roleCfg.speed + cand.speedBonus) * 100) / 100,
      accuracy: Math.min(0.99, Math.round((roleCfg.accuracy + cand.accuracyBonus) * 100) / 100),
      dailyWage: roleCfg.dailyWage,
      morale: 85,
      stamina: 100,
      skinColor: cand.skinColor,
      hairColor: cand.hairColor,
      shirtColor: cand.shirtColor,
    };
    this.spawnActor(record);
    return record;
  }

  public loadFromSave(records: StaffSaveRecord[]): void {
    this.clearAll();
    records.forEach((rec) => this.spawnActor(rec));
  }

  public upgradeStaff(staffId: string): { ok: boolean; cost: number; newLevel: number } {
    const actor = this.actors.find((a) => a.record.id === staffId);
    if (!actor || actor.record.level >= STAFF_AI_CONFIG.maxStaffLevel) {
      return { ok: false, cost: 0, newLevel: actor?.record.level ?? 1 };
    }
    const cost = STAFF_AI_CONFIG.upgradeCostBase + (actor.record.level - 1) * STAFF_AI_CONFIG.upgradeCostStep;
    actor.record.level += 1;
    actor.record.speed = Math.round((actor.record.speed + 0.12) * 100) / 100;
    actor.record.accuracy = Math.min(0.99, Math.round((actor.record.accuracy + 0.02) * 100) / 100);
    actor.record.dailyWage += 10;
    actor.record.morale = Math.min(100, actor.record.morale + 10);
    this.drawBadge(actor, `Lv ${actor.record.level}!`);
    return { ok: true, cost, newLevel: actor.record.level };
  }

  public fireStaff(staffId: string): boolean {
    const idx = this.actors.findIndex((a) => a.record.id === staffId);
    if (idx === -1) return false;
    const actor = this.actors[idx];
    this.taskQueue.releaseByActor(actor.record.id);
    this.group.remove(actor.root);
    this.actors.splice(idx, 1);
    return true;
  }

  public interactWithStaff(staffId: string, action: 'sapa' | 'puji' | 'tugas'): boolean {
    const actor = this.actors.find((a) => a.record.id === staffId);
    if (!actor || actor.interactCooldown > 0) return false;

    actor.interactCooldown = STAFF_AI_CONFIG.interactCooldownSec;
    if (action === 'sapa') {
      actor.record.morale = Math.min(100, actor.record.morale + STAFF_AI_CONFIG.moraleGainGreet);
      actor.record.stamina = Math.min(100, actor.record.stamina + 8);
      this.drawBadge(actor, 'Halo!');
      this.callbacks.onStaffXpGain(6, `Menyapa ${actor.record.name} (+6 XP)`);
    } else if (action === 'puji') {
      actor.record.morale = Math.min(100, actor.record.morale + STAFF_AI_CONFIG.moraleGainPraise);
      actor.record.stamina = Math.min(100, actor.record.stamina + 14);
      this.drawBadge(actor, 'Makasih!');
      this.callbacks.onStaffXpGain(10, `Memuji ${actor.record.name} — moral naik! (+10 XP)`);
    } else {
      // Minta langsung cek antrean tugas
      if (actor.state === 'istirahat' && actor.record.stamina > 30) {
        actor.state = 'idle';
      }
      this.assignTaskIfAvailable(actor);
      this.drawBadge(actor, 'Siap!');
      this.callbacks.onShowToast(`${actor.record.name} langsung mengecek tugas prioritas.`);
    }
    return true;
  }

  public cancelActorTaskById(actorId: string): void {
    const actor = this.actors.find((a) => a.record.id === actorId);
    if (!actor) return;
    actor.activeTask = null;
    actor.state = 'idle';
    actor.path = [];
    this.drawBadge(actor, 'Siaga');
  }

  public clearAll(): void {
    for (const a of this.actors) {
      this.group.remove(a.root);
    }
    this.actors.length = 0;
  }

  private spawnActor(record: StaffSaveRecord): void {
    const root = new THREE.Group();
    const spawnOffset = (this.actors.length - 1) * 0.7;
    root.position.set(spawnOffset, 0, -2.55);

    const roleCfg = STAFF_CONFIG[record.role];
    const shirtMat = new THREE.MeshStandardMaterial({ color: record.shirtColor, roughness: 0.78 });
    const apronMat = new THREE.MeshStandardMaterial({ color: roleCfg.apronColor, roughness: 0.72 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: '#2E231D', roughness: 0.85 });
    const skinMat = new THREE.MeshStandardMaterial({ color: record.skinColor, roughness: 0.72 });
    const hairMat = new THREE.MeshStandardMaterial({ color: record.hairColor, roughness: 0.82 });
    const darkInkMat = new THREE.MeshStandardMaterial({ color: '#1E1410', roughness: 0.4 });
    const scleraMat = new THREE.MeshStandardMaterial({ color: '#FAF6F0', roughness: 0.35 });
    const mouthMat = new THREE.MeshStandardMaterial({ color: '#7D3C32', roughness: 0.55 });

    const legGeo = new THREE.BoxGeometry(0.13, 0.56, 0.13);
    const legL = new THREE.Mesh(legGeo, pantsMat);
    legL.position.set(-0.095, 0.28, 0);
    legL.castShadow = true;
    root.add(legL);
    const legR = new THREE.Mesh(legGeo, pantsMat);
    legR.position.set(0.095, 0.28, 0);
    legR.castShadow = true;
    root.add(legR);

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.55, 0.24), shirtMat);
    body.position.set(0, 0.84, 0);
    body.castShadow = true;
    root.add(body);

    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.44, 0.26), apronMat);
    apron.position.set(0, 0.76, 0.01);
    root.add(apron);

    const armGeo = new THREE.BoxGeometry(0.105, 0.42, 0.105);
    const armL = new THREE.Mesh(armGeo, shirtMat);
    armL.position.set(-0.26, 0.84, 0);
    root.add(armL);
    const armR = new THREE.Mesh(armGeo, shirtMat);
    armR.position.set(0.26, 0.84, 0);
    root.add(armR);

    // Tray + cup IK prop
    const trayProp = new THREE.Group();
    const tray = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.16, 0.02, 12),
      new THREE.MeshStandardMaterial({ color: PALETTE.coffeeDark, roughness: 0.5 })
    );
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.032, 0.09, 10),
      new THREE.MeshStandardMaterial({ color: PALETTE.ceramic, roughness: 0.4 })
    );
    cup.position.y = 0.055;
    trayProp.add(tray, cup);
    trayProp.position.set(0.18, 0.86, 0.26);
    trayProp.visible = false;
    root.add(trayProp);

    // Head with clear procedural face
    const head = new THREE.Group();
    head.position.set(0, 1.32, 0);
    root.add(head);

    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.31, 0.29), skinMat);
    skull.castShadow = true;
    head.add(skull);

    const hair = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.12, 0.31), hairMat);
    hair.position.set(0, 0.14, -0.01);
    head.add(hair);

    // Role cap
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.075, 0.33), apronMat);
    cap.position.set(0, 0.2, 0.02);
    head.add(cap);

    const makeEye = (x: number): THREE.Group => {
      const eg = new THREE.Group();
      eg.position.set(x, 0.03, 0.151);
      const white = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.052, 0.014), scleraMat);
      const pupil = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.034, 0.014), darkInkMat);
      pupil.position.set(0, -0.002, 0.009);
      eg.add(white, pupil);
      return eg;
    };
    const eyeL = makeEye(-0.07);
    const eyeR = makeEye(0.07);
    head.add(eyeL, eyeR);

    const browL = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.017, 0.016), hairMat);
    browL.position.set(-0.07, 0.086, 0.153);
    const browR = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.017, 0.016), hairMat);
    browR.position.set(0.07, 0.086, 0.153);
    head.add(browL, browR);

    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.044, 0.042), skinMat);
    nose.position.set(0, -0.018, 0.162);
    head.add(nose);

    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.022, 0.016), mouthMat);
    mouth.position.set(0, -0.084, 0.152);
    head.add(mouth);

    // Static non-blinking speech bubble / status sprite
    const badgeCanvas = document.createElement('canvas');
    badgeCanvas.width = 180;
    badgeCanvas.height = 54;
    const badgeCtx = badgeCanvas.getContext('2d')!;
    const badgeTex = new THREE.CanvasTexture(badgeCanvas);
    badgeTex.colorSpace = THREE.SRGBColorSpace;
    const badgeSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: badgeTex, transparent: true, depthTest: false })
    );
    badgeSprite.position.set(0, 1.98, 0);
    badgeSprite.scale.set(0.84, 0.25, 1);
    root.add(badgeSprite);

    const actor: StaffActor = {
      record,
      state: 'idle',
      animState: 'idle',
      root,
      body,
      head,
      eyeL,
      eyeR,
      browL,
      browR,
      mouth,
      armL,
      armR,
      legL,
      legR,
      trayProp,
      badgeSprite,
      badgeCanvas,
      badgeCtx,
      badgeTex,
      lastBadgeText: '',
      path: [],
      activeTask: null,
      workTimer: 0,
      animTime: Math.random() * 5,
      blinkTimer: 2 + Math.random() * 3,
      blinkDuration: 0,
      interactCooldown: 0,
      idleVarTimer: 3 + Math.random() * 4,
      stuckTimer: 0,
      lastCheckX: root.position.x,
      lastCheckZ: root.position.z,
      targetYaw: 0,
    };

    this.drawBadge(actor, `${record.name} • Siaga`);
    this.actors.push(actor);
    this.group.add(root);
  }

  private drawBadge(actor: StaffActor, text: string): void {
    if (actor.lastBadgeText === text) return;
    actor.lastBadgeText = text;
    const ctx = actor.badgeCtx;
    ctx.clearRect(0, 0, 180, 54);
    ctx.fillStyle = '#2B1D16';
    ctx.fillRect(4, 6, 172, 42);
    ctx.strokeStyle = '#F3E9DC';
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 6, 172, 42);
    ctx.fillStyle = '#F3E9DC';
    ctx.font = 'bold 16px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 90, 27);
    actor.badgeTex.needsUpdate = true;
  }

  private getTaskGoal(task: StaffTask): GridPoint {
    switch (task.type) {
      case 'take_order':
        return this.stations.register;
      case 'brew_drink':
        return this.stations.espresso;
      case 'serve_dine_in':
        return this.stations.getTablePos(task.stationKey.replace('table:', ''));
      case 'clean_table':
        return this.stations.getTablePos(task.targetId);
      case 'wash_cup':
        return this.stations.sink;
    }
  }

  private assignTaskIfAvailable(actor: StaffActor): void {
    if (actor.activeTask) return;
    const next = this.taskQueue.reserveNextForRole(actor.record.id, actor.record.role);
    if (!next) return;
    actor.activeTask = next;
    actor.state = 'menuju';
    const goal = this.getTaskGoal(next);
    actor.path = this.pathfinder.findPath({ x: actor.root.position.x, z: actor.root.position.z }, goal);
    actor.stuckTimer = 0;
    this.drawBadge(actor, next.type === 'brew_drink' ? 'Menyeduh' : next.type === 'take_order' ? 'Kasir' : next.type === 'clean_table' ? 'Lap Meja' : next.type === 'wash_cup' ? 'Cuci' : 'Antar');
  }

  private getWorkDuration(task: StaffTask, actor: StaffActor): number {
    const speedMul = Math.max(0.55, actor.record.speed * (0.65 + (actor.record.morale / 100) * 0.45));
    const base =
      task.type === 'take_order'
        ? STAFF_AI_CONFIG.workDuration.takeOrder
        : task.type === 'brew_drink'
        ? STAFF_AI_CONFIG.workDuration.brewDrink
        : task.type === 'serve_dine_in'
        ? STAFF_AI_CONFIG.workDuration.serve
        : task.type === 'clean_table'
        ? STAFF_AI_CONFIG.workDuration.cleanTable
        : STAFF_AI_CONFIG.workDuration.washCup;
    return base / speedMul;
  }

  public update(dt: number, cafeOpen: boolean, playerPos?: THREE.Vector3): void {
    if (this.actors.length === 0) return;

    // Time-sliced task assignment (1 aktor per 0.16s untuk hemat CPU di HP)
    this.aiSliceTimer -= dt;
    if (this.aiSliceTimer <= 0 && cafeOpen) {
      this.aiSliceTimer = 0.16;
      const actor = this.actors[this.aiSliceCursor % this.actors.length];
      this.aiSliceCursor += 1;
      if (actor.state === 'idle' && actor.record.stamina > STAFF_AI_CONFIG.restThreshold) {
        this.assignTaskIfAvailable(actor);
      }
    }

    for (const a of this.actors) {
      if (a.interactCooldown > 0) a.interactCooldown = Math.max(0, a.interactCooldown - dt);

      // Behavior Tree per peran
      if (a.state === 'istirahat') {
        a.animState = 'rest';
        a.record.stamina = Math.min(100, a.record.stamina + STAFF_AI_CONFIG.staminaRecoverRest * dt);
        if (a.record.stamina >= STAFF_AI_CONFIG.restResumeThreshold) {
          a.state = 'idle';
          this.drawBadge(a, `${a.record.name} • Siaga`);
        }
      } else if (a.state === 'menuju' && a.activeTask) {
        a.animState = a.activeTask.type === 'serve_dine_in' ? 'carry' : 'walk';
        a.record.stamina = Math.max(5, a.record.stamina - STAFF_AI_CONFIG.staminaDrainWork * 0.4 * dt);

        if (a.path.length > 0) {
          const next = a.path[0];
          const dx = next.x - a.root.position.x;
          const dz = next.z - a.root.position.z;
          const dist = Math.hypot(dx, dz);

          // Local avoidance antar karyawan
          let avX = 0;
          let avZ = 0;
          for (const other of this.actors) {
            if (other === a) continue;
            const ox = a.root.position.x - other.root.position.x;
            const oz = a.root.position.z - other.root.position.z;
            const oDist = Math.hypot(ox, oz);
            if (oDist > 0.01 && oDist < STAFF_AI_CONFIG.avoidanceRadius) {
              const push = (STAFF_AI_CONFIG.avoidanceRadius - oDist) * 0.7;
              avX += (ox / oDist) * push;
              avZ += (oz / oDist) * push;
            }
          }

          if (dist < 0.14) {
            a.path.shift();
          } else {
            const effSpeed = 1.65 * a.record.speed * (0.7 + (a.record.morale / 100) * 0.35);
            const vx = (dx / dist) * effSpeed + avX;
            const vz = (dz / dist) * effSpeed + avZ;
            a.root.position.x += vx * dt;
            a.root.position.z += vz * dt;
            a.targetYaw = Math.atan2(dx, dz);
          }

          // Deteksi macet & replan
          a.stuckTimer += dt;
          if (a.stuckTimer >= STAFF_AI_CONFIG.stuckCheckIntervalSec) {
            const moved = Math.hypot(a.root.position.x - a.lastCheckX, a.root.position.z - a.lastCheckZ);
            a.lastCheckX = a.root.position.x;
            a.lastCheckZ = a.root.position.z;
            a.stuckTimer = 0;
            if (moved < STAFF_AI_CONFIG.stuckMinMoveMeters && a.activeTask) {
              const goal = this.getTaskGoal(a.activeTask);
              a.path = this.pathfinder.findPath({ x: a.root.position.x, z: a.root.position.z }, goal);
            }
          }
        } else {
          a.state = 'bekerja';
          a.workTimer = this.getWorkDuration(a.activeTask, a);
        }
      } else if (a.state === 'bekerja' && a.activeTask) {
        a.animState =
          a.activeTask.type === 'brew_drink'
            ? 'brew'
            : a.activeTask.type === 'clean_table'
            ? 'wipe'
            : a.activeTask.type === 'wash_cup'
            ? 'wash'
            : 'idle';
        a.record.stamina = Math.max(5, a.record.stamina - STAFF_AI_CONFIG.staminaDrainWork * dt);
        a.workTimer -= dt;
        if (a.workTimer <= 0) {
          const t = a.activeTask;
          if (t.type === 'take_order') this.callbacks.onCompleteTakeOrder();
          else if (t.type === 'brew_drink') this.callbacks.onCompleteBrewDrink(t.targetId);
          else if (t.type === 'serve_dine_in') this.callbacks.onCompleteServeDineIn(t.targetId);
          else if (t.type === 'clean_table') this.callbacks.onCompleteCleanTable(t.targetId);
          else if (t.type === 'wash_cup') this.callbacks.onCompleteWashCup();

          this.taskQueue.completeTask(t.id, a.record.id);
          a.activeTask = null;
          if (a.record.stamina <= STAFF_AI_CONFIG.restThreshold) {
            a.state = 'istirahat';
            this.drawBadge(a, 'Istirahat');
          } else {
            a.state = 'idle';
            this.drawBadge(a, `${a.record.name} • Siaga`);
          }
        }
      } else {
        a.animState = 'idle';
        a.record.stamina = Math.min(100, a.record.stamina + 1.5 * dt);
      }

      // Turn smoothing
      let diff = a.targetYaw - a.root.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      a.root.rotation.y += diff * Math.min(1, dt * 8);

      // Distance LOD untuk animasi wajah & idle
      const distToPlayer = playerPos
        ? Math.hypot(playerPos.x - a.root.position.x, playerPos.z - a.root.position.z)
        : 0;
      const isFar = distToPlayer > STAFF_AI_CONFIG.lodDistance;

      a.animTime += dt * (a.animState === 'walk' || a.animState === 'carry' ? 8.2 : 2.3);
      const walking = a.animState === 'walk' || a.animState === 'carry';
      a.trayProp.visible = a.animState === 'carry';

      a.legL.rotation.x = walking ? Math.sin(a.animTime) * 0.52 : 0;
      a.legR.rotation.x = walking ? -Math.sin(a.animTime) * 0.52 : 0;

      if (a.animState === 'carry') {
        // Simple IK pose holding tray level
        a.armL.rotation.x = -0.85;
        a.armR.rotation.x = -0.92;
      } else if (a.animState === 'brew' || a.animState === 'wash') {
        a.armL.rotation.x = -0.55 + Math.sin(a.animTime * 2.5) * 0.14;
        a.armR.rotation.x = -0.6 + Math.cos(a.animTime * 2.5) * 0.18;
      } else if (a.animState === 'wipe') {
        a.armR.rotation.x = -0.9 + Math.sin(a.animTime * 3.8) * 0.3;
        a.armL.rotation.x = -0.2;
      } else if (a.animState === 'rest') {
        a.armL.rotation.x = -0.2;
        a.armR.rotation.x = -0.2;
        a.body.position.y = 0.8 + Math.sin(a.animTime) * 0.015;
      } else if (walking) {
        a.armL.rotation.x = -Math.sin(a.animTime) * 0.4;
        a.armR.rotation.x = Math.sin(a.animTime) * 0.4;
      } else {
        a.idleVarTimer -= dt;
        const stretch = a.idleVarTimer < 0.8 && a.idleVarTimer > 0;
        if (a.idleVarTimer <= 0) a.idleVarTimer = 4 + Math.random() * 4;
        a.armL.rotation.x = stretch ? -1.1 : Math.sin(a.animTime) * 0.06;
        a.armR.rotation.x = stretch ? -1.1 : -Math.sin(a.animTime) * 0.06;
      }

      if (!isFar) {
        // Eye blink
        a.blinkTimer -= dt;
        if (a.blinkTimer <= 0) {
          a.blinkDuration = 0.13;
          a.blinkTimer = 2.6 + Math.random() * 4.0;
        }
        const eyeScale = a.blinkDuration > 0 ? ((a.blinkDuration = Math.max(0, a.blinkDuration - dt)), 0.12) : 1;
        a.eyeL.scale.y = eyeScale;
        a.eyeR.scale.y = eyeScale;

        // Expression by morale/stamina
        const tired = a.record.stamina < 30 || a.record.morale < 40;
        a.browL.rotation.z = tired ? -0.2 : a.animState === 'brew' ? 0.15 : 0;
        a.browR.rotation.z = -a.browL.rotation.z;
        a.mouth.scale.y = tired ? 0.72 : 1.2;

        // Head look-at player
        if (playerPos && distToPlayer < 3.6) {
          const desired = Math.atan2(playerPos.x - a.root.position.x, playerPos.z - a.root.position.z);
          let rel = desired - a.root.rotation.y;
          while (rel > Math.PI) rel -= Math.PI * 2;
          while (rel < -Math.PI) rel += Math.PI * 2;
          a.head.rotation.y = THREE.MathUtils.lerp(a.head.rotation.y, THREE.MathUtils.clamp(rel, -0.7, 0.7), Math.min(1, dt * 6));
        } else {
          a.head.rotation.y = THREE.MathUtils.lerp(a.head.rotation.y, 0, Math.min(1, dt * 5));
        }
      }
    }
  }
}
