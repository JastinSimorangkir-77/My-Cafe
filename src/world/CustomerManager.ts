import * as THREE from 'three';
import { CUSTOMER_CONFIG, PALETTE, ROOM_CONFIG, type DrinkId } from '../config/balance';
import type { ActiveOrder, OrderSystem, OrderType } from '../core/OrderSystem';
import type { GridPoint, PathfindingGrid } from './Pathfinding';

const NAMES = ['Rina', 'Budi', 'Sari', 'Dimas', 'Nadia', 'Fajar', 'Tika', 'Arif', 'Maya', 'Raka'];
const SHIRT_COLORS = ['#C4663F', '#7A8B6F', '#8E6244', '#D29B62', '#5F736B', '#A6543D'];
const HAIR_COLORS = ['#2B1D16', '#462D1F', '#1E1A18', '#5B3D2E'];
const SKIN_COLORS = ['#E5B893', '#D4A17A', '#C38D67', '#ECC4A3'];

export type CustomerBehavior =
  | 'inactive'
  | 'walking_to_queue'
  | 'waiting_to_order'
  | 'walking_to_pickup'
  | 'waiting_pickup'
  | 'walking_to_seat'
  | 'sitting_waiting'
  | 'drinking'
  | 'leaving';

export type FacialExpression = 'netral' | 'senang' | 'menunggu' | 'kesal' | 'menikmati';

export interface SeatDef {
  id: string;
  tableId: string;
  x: number;
  z: number;
  faceAngle: number;
  reservedBy: string | null;
}

interface PooledCustomer {
  id: string;
  name: string;
  type: OrderType;
  drink: DrinkId;
  behavior: CustomerBehavior;
  root: THREE.Group;
  body: THREE.Mesh;
  head: THREE.Group;
  eyeL: THREE.Group;
  eyeR: THREE.Group;
  browL: THREE.Mesh;
  browR: THREE.Mesh;
  mouth: THREE.Mesh;
  glasses: THREE.Group;
  cap: THREE.Group;
  armL: THREE.Mesh;
  armR: THREE.Mesh;
  legL: THREE.Mesh;
  legR: THREE.Mesh;
  cupInHand: THREE.Mesh;
  badgeSprite: THREE.Sprite;
  badgeCanvas: HTMLCanvasElement;
  badgeCtx: CanvasRenderingContext2D;
  badgeTex: THREE.CanvasTexture;
  badgeRefreshTimer: number;

  walkSpeed: number;
  gaitScale: number;
  animTime: number;
  blinkTimer: number;
  blinkDuration: number;
  talkTimer: number;
  targetYaw: number;
  path: GridPoint[];
  orderId: string | null;
  seatId: string | null;
  drinkTimer: number;
  happyWaveTimer: number;
  expression: FacialExpression;
}

export interface CustomerManagerCallbacks {
  onCustomerEntered: () => void;
  onOrderReadyToTake: (order: ActiveOrder) => void;
  onCustomerWalkout: (order: ActiveOrder) => void;
  onCustomerFinishedDineIn: (tableId: string, order: ActiveOrder) => void;
  onShowToast: (msg: string) => void;
}

export class CustomerManager {
  public readonly group = new THREE.Group();
  public readonly seats: SeatDef[];
  private readonly pool: PooledCustomer[] = [];
  private readonly pathfinder: PathfindingGrid;
  private readonly orders: OrderSystem;
  private readonly callbacks: CustomerManagerCallbacks;
  private readonly doorPos: GridPoint = { x: 0, z: ROOM_CONFIG.depth / 2 + 1.8 };
  private readonly queueBasePos: GridPoint = { x: 1.05, z: -0.35 };
  private readonly pickupPos: GridPoint = { x: -0.05, z: -0.45 };

  private spawnTimer = 3.5;
  private seq = 1;
  private queueList: string[] = [];

  constructor(
    pathfinder: PathfindingGrid,
    orders: OrderSystem,
    callbacks: CustomerManagerCallbacks
  ) {
    this.pathfinder = pathfinder;
    this.orders = orders;
    this.callbacks = callbacks;

    this.seats = [
      { id: 'seat-1a', tableId: 'table-1', x: -2.75, z: 0.77, faceAngle: 0, reservedBy: null },
      { id: 'seat-1b', tableId: 'table-1', x: -2.75, z: 2.33, faceAngle: Math.PI, reservedBy: null },
      { id: 'seat-2a', tableId: 'table-2', x: 2.75, z: 0.77, faceAngle: 0, reservedBy: null },
      { id: 'seat-2b', tableId: 'table-2', x: 2.75, z: 2.33, faceAngle: Math.PI, reservedBy: null },
    ];

    for (let i = 0; i < CUSTOMER_CONFIG.maxActiveCustomers; i++) {
      const npc = this.createPooledCustomer(i);
      this.pool.push(npc);
      this.group.add(npc.root);
    }
  }

  /** Mendaftarkan kursi baru saat pemain memasang meja tambahan dari Store */
  public addDynamicTableSeats(tableId: string, x: number, z: number, rotY: number): void {
    const cos = Math.cos(rotY);
    const sin = Math.sin(rotY);
    const localOffsets: Array<[number, number, number]> = [
      [0, -0.78, 0],
      [0, 0.78, Math.PI],
    ];
    localOffsets.forEach(([lx, lz, faceLocal], idx) => {
      const wx = x + lx * cos + lz * sin;
      const wz = z - lx * sin + lz * cos;
      this.seats.push({
        id: `${tableId}-s${idx}`,
        tableId,
        x: wx,
        z: wz,
        faceAngle: rotY + faceLocal,
        reservedBy: null,
      });
    });
  }

  private createPooledCustomer(index: number): PooledCustomer {
    const root = new THREE.Group();
    root.visible = false;

    const shirtMat = new THREE.MeshStandardMaterial({
      color: SHIRT_COLORS[index % SHIRT_COLORS.length],
      roughness: 0.78,
    });
    const pantsMat = new THREE.MeshStandardMaterial({ color: '#3E312B', roughness: 0.85 });
    const skinMat = new THREE.MeshStandardMaterial({
      color: SKIN_COLORS[index % SKIN_COLORS.length],
      roughness: 0.72,
    });
    const hairMat = new THREE.MeshStandardMaterial({
      color: HAIR_COLORS[index % HAIR_COLORS.length],
      roughness: 0.82,
    });
    const darkInkMat = new THREE.MeshStandardMaterial({ color: '#1E1410', roughness: 0.4 });
    const scleraMat = new THREE.MeshStandardMaterial({ color: '#FAF6F0', roughness: 0.35 });
    const mouthMat = new THREE.MeshStandardMaterial({ color: '#7D3C32', roughness: 0.55 });

    const legGeo = new THREE.BoxGeometry(0.14, 0.56, 0.14);
    const legL = new THREE.Mesh(legGeo, pantsMat);
    legL.position.set(-0.1, 0.28, 0);
    legL.castShadow = true;
    root.add(legL);

    const legR = new THREE.Mesh(legGeo, pantsMat);
    legR.position.set(0.1, 0.28, 0);
    legR.castShadow = true;
    root.add(legR);

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.56, 0.24), shirtMat);
    body.position.set(0, 0.84, 0);
    body.castShadow = true;
    root.add(body);

    const armGeo = new THREE.BoxGeometry(0.11, 0.44, 0.11);
    const armL = new THREE.Mesh(armGeo, shirtMat);
    armL.position.set(-0.27, 0.84, 0);
    root.add(armL);

    const armR = new THREE.Mesh(armGeo, shirtMat);
    armR.position.set(0.27, 0.84, 0);
    root.add(armR);

    const cupInHand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.03, 0.09, 8),
      new THREE.MeshStandardMaterial({ color: PALETTE.ceramic, roughness: 0.4 })
    );
    cupInHand.position.set(0, -0.22, 0.08);
    cupInHand.visible = false;
    armR.add(cupInHand);

    // Kepala & wajah prosedural jelas (maju di sumbu +Z tanpa z-fighting)
    const head = new THREE.Group();
    head.position.set(0, 1.32, 0);
    root.add(head);

    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.3), skinMat);
    skull.castShadow = true;
    head.add(skull);

    const hair = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.32), hairMat);
    hair.position.set(0, 0.14, -0.01);
    head.add(hair);

    // Mata kiri & kanan (sclera di z=0.156, pupil di z=0.165)
    const makeEye = (x: number): THREE.Group => {
      const eg = new THREE.Group();
      eg.position.set(x, 0.03, 0.156);
      const white = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.056, 0.014), scleraMat);
      eg.add(white);
      const pupil = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.036, 0.014), darkInkMat);
      pupil.position.set(0, -0.002, 0.009);
      eg.add(pupil);
      return eg;
    };
    const eyeL = makeEye(-0.072);
    const eyeR = makeEye(0.072);
    head.add(eyeL, eyeR);

    // Alis kiri & kanan
    const browL = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.018, 0.016), hairMat);
    browL.position.set(-0.072, 0.088, 0.158);
    const browR = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.018, 0.016), hairMat);
    browR.position.set(0.072, 0.088, 0.158);
    head.add(browL, browR);

    // Hidung mungil
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.048, 0.045), skinMat);
    nose.position.set(0, -0.018, 0.168);
    head.add(nose);

    // Mulut
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.024, 0.016), mouthMat);
    mouth.position.set(0, -0.086, 0.157);
    head.add(mouth);

    // Aksesoris: kacamata
    const glasses = new THREE.Group();
    const gMat = new THREE.MeshStandardMaterial({ color: '#2B1D16', roughness: 0.3, metalness: 0.5 });
    const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.074, 0.014), gMat);
    frameL.position.set(-0.072, 0.03, 0.172);
    const frameR = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.074, 0.014), gMat);
    frameR.position.set(0.072, 0.03, 0.172);
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.014, 0.014), gMat);
    bridge.position.set(0, 0.036, 0.174);
    glasses.add(frameL, frameR, bridge);
    glasses.visible = index % 3 === 0;
    head.add(glasses);

    // Aksesoris: topi
    const cap = new THREE.Group();
    const capMat = new THREE.MeshStandardMaterial({ color: PALETTE.sage, roughness: 0.8 });
    const crown = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.09, 0.33), capMat);
    crown.position.set(0, 0.2, 0);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.025, 0.16), capMat);
    visor.position.set(0, 0.165, 0.21);
    cap.add(crown, visor);
    cap.visible = index % 4 === 1;
    head.add(cap);

    // Diegetic patience bar + ekspresi
    const badgeCanvas = document.createElement('canvas');
    badgeCanvas.width = 160;
    badgeCanvas.height = 56;
    const badgeCtx = badgeCanvas.getContext('2d')!;
    const badgeTex = new THREE.CanvasTexture(badgeCanvas);
    badgeTex.colorSpace = THREE.SRGBColorSpace;
    const badgeMat = new THREE.SpriteMaterial({ map: badgeTex, transparent: true, depthTest: false });
    const badgeSprite = new THREE.Sprite(badgeMat);
    badgeSprite.position.set(0, 1.98, 0);
    badgeSprite.scale.set(0.75, 0.26, 1);
    badgeSprite.visible = false;
    root.add(badgeSprite);

    return {
      id: `NPC-${index}`,
      name: NAMES[index % NAMES.length],
      type: 'takeaway',
      drink: 'espresso',
      behavior: 'inactive',
      root,
      body,
      head,
      eyeL,
      eyeR,
      browL,
      browR,
      mouth,
      glasses,
      cap,
      armL,
      armR,
      legL,
      legR,
      cupInHand,
      badgeSprite,
      badgeCanvas,
      badgeCtx,
      badgeTex,
      badgeRefreshTimer: 0,
      walkSpeed: 1.5,
      gaitScale: 1.0,
      animTime: 0,
      blinkTimer: 1.5 + Math.random() * 3.5,
      blinkDuration: 0,
      talkTimer: 0,
      targetYaw: 0,
      path: [],
      orderId: null,
      seatId: null,
      drinkTimer: 0,
      happyWaveTimer: 0,
      expression: 'netral',
    };
  }

  private getSpawnInterval(gameHour: number): number {
    const inMorningRush =
      gameHour >= CUSTOMER_CONFIG.morningRushStart && gameHour <= CUSTOMER_CONFIG.morningRushEnd;
    const inAfternoonRush =
      gameHour >= CUSTOMER_CONFIG.afternoonRushStart && gameHour <= CUSTOMER_CONFIG.afternoonRushEnd;
    return inMorningRush || inAfternoonRush
      ? CUSTOMER_CONFIG.rushSpawnIntervalSec
      : CUSTOMER_CONFIG.baseSpawnIntervalSec;
  }

  public getWaitingOrderCustomer(): { customerId: string; order: ActiveOrder } | null {
    for (const c of this.pool) {
      if (c.behavior === 'waiting_to_order' && c.orderId) {
        const order = this.orders.getOrder(c.orderId);
        if (order && order.status === 'menunggu') {
          return { customerId: c.id, order };
        }
      }
    }
    for (const c of this.pool) {
      if (c.behavior === 'sitting_waiting' && c.orderId) {
        const order = this.orders.getOrder(c.orderId);
        if (order && order.status === 'menunggu') {
          return { customerId: c.id, order };
        }
      }
    }
    return null;
  }

  public getPickupReadyCustomer(drink: DrinkId): { customerId: string; order: ActiveOrder } | null {
    for (const c of this.pool) {
      if ((c.behavior === 'waiting_pickup' || c.behavior === 'walking_to_pickup') && c.orderId) {
        const order = this.orders.getOrder(c.orderId);
        if (order && order.type === 'takeaway' && order.drink === drink && !order.drinkServed && order.status !== 'selesai') {
          return { customerId: c.id, order };
        }
      }
    }
    return null;
  }

  public getPickupSnackCustomer(): { customerId: string; order: ActiveOrder } | null {
    for (const c of this.pool) {
      if ((c.behavior === 'waiting_pickup' || c.behavior === 'walking_to_pickup') && c.orderId) {
        const order = this.orders.getOrder(c.orderId);
        if (order && order.type === 'takeaway' && order.wantsSnack && !order.snackServed && order.status !== 'selesai') {
          return { customerId: c.id, order };
        }
      }
    }
    return null;
  }

  public getDineInSnackOrder(tableId: string): ActiveOrder | undefined {
    for (const c of this.pool) {
      if (c.behavior === 'sitting_waiting' && c.orderId) {
        const order = this.orders.getOrder(c.orderId);
        if (order && order.tableId === tableId && order.wantsSnack && !order.snackServed && order.status !== 'selesai') {
          return order;
        }
      }
    }
    return undefined;
  }

  public confirmOrderTaken(customerId: string): void {
    const npc = this.pool.find((c) => c.id === customerId);
    if (!npc || !npc.orderId) return;
    const order = this.orders.getOrder(npc.orderId);
    if (!order) return;

    this.orders.transition(order.id, 'dipesan');
    npc.happyWaveTimer = 0.9;
    npc.talkTimer = 1.1;
    npc.expression = 'senang';

    if (npc.type === 'takeaway') {
      order.paidAtRegister = true;
      this.removeFromQueue(npc.id);
      npc.behavior = 'walking_to_pickup';
      npc.path = this.pathfinder.findPath(
        { x: npc.root.position.x, z: npc.root.position.z },
        this.pickupPos
      );
    }
  }

  public serveTakeaway(customerId: string): void {
    const npc = this.pool.find((c) => c.id === customerId);
    if (!npc || !npc.orderId) return;
    const order = this.orders.getOrder(npc.orderId);
    if (!order) return;

    this.orders.transition(order.id, 'selesai');
    npc.cupInHand.visible = true;
    npc.badgeSprite.visible = false;
    npc.happyWaveTimer = 1.0;
    npc.talkTimer = 0.9;
    npc.expression = 'senang';
    npc.behavior = 'leaving';
    npc.path = this.pathfinder.findPath(
      { x: npc.root.position.x, z: npc.root.position.z },
      this.doorPos
    );
  }

  public serveDineIn(tableId: string, orderId: string): void {
    const npc = this.pool.find((c) => c.orderId === orderId && c.behavior === 'sitting_waiting');
    if (!npc) return;
    this.orders.transition(orderId, 'disajikan');
    npc.drinkTimer = CUSTOMER_CONFIG.drinkDurationSec;
    npc.cupInHand.visible = true;
    npc.badgeSprite.visible = false;
    npc.talkTimer = 0.7;
    npc.expression = 'menikmati';
    npc.behavior = 'drinking';
    this.callbacks.onShowToast(
      `${npc.name} sedang menikmati kopi di ${tableId === 'table-1' ? 'Meja 1' : tableId === 'table-2' ? 'Meja 2' : 'Meja Baru'}.`
    );
  }

  public clearAll(): void {
    for (const c of this.pool) {
      c.behavior = 'inactive';
      c.root.visible = false;
      c.badgeSprite.visible = false;
      c.cupInHand.visible = false;
      c.orderId = null;
      c.seatId = null;
    }
    this.seats.forEach((s) => (s.reservedBy = null));
    this.queueList = [];
    this.spawnTimer = 3.0;
  }

  public countActive(): number {
    let n = 0;
    for (const c of this.pool) {
      if (c.behavior !== 'inactive') n += 1;
    }
    return n;
  }

  private removeFromQueue(npcId: string): void {
    const idx = this.queueList.indexOf(npcId);
    if (idx !== -1) this.queueList.splice(idx, 1);
    this.queueList.forEach((id, slot) => {
      const c = this.pool.find((x) => x.id === id);
      if (c && (c.behavior === 'walking_to_queue' || c.behavior === 'waiting_to_order')) {
        c.behavior = 'walking_to_queue';
        c.path = this.pathfinder.findPath(
          { x: c.root.position.x, z: c.root.position.z },
          { x: this.queueBasePos.x, z: this.queueBasePos.z + slot * 0.92 }
        );
      }
    });
  }

  private spawnCustomer(playerLevel: number): void {
    if (this.countActive() >= CUSTOMER_CONFIG.maxConcurrentByLevel(playerLevel)) return;
    const slot = this.pool.find((c) => c.behavior === 'inactive');
    if (!slot) return;

    const freeSeat = this.seats.find((s) => s.reservedBy === null);
    let type: OrderType = Math.random() < CUSTOMER_CONFIG.takeawayChance ? 'takeaway' : 'dine_in';
    if (type === 'dine_in' && !freeSeat) {
      type = 'takeaway';
    }
    if (type === 'takeaway' && this.queueList.length >= 3) {
      if (freeSeat) type = 'dine_in';
      else return;
    }

    const drink: DrinkId = Math.random() < 0.55 ? 'espresso' : 'americano';
    const wantsSnack = Math.random() < CUSTOMER_CONFIG.snackChance;
    slot.id = `NPC-${this.seq++}`;
    slot.name = NAMES[Math.floor(Math.random() * NAMES.length)];
    slot.type = type;
    slot.drink = drink;
    slot.walkSpeed =
      CUSTOMER_CONFIG.walkSpeedMin +
      Math.random() * (CUSTOMER_CONFIG.walkSpeedMax - CUSTOMER_CONFIG.walkSpeedMin);
    slot.gaitScale = 0.92 + Math.random() * 0.16;
    slot.root.scale.set(1, 0.92 + Math.random() * 0.14, 1);
    slot.root.position.set(this.doorPos.x, 0, this.doorPos.z);
    slot.root.visible = true;
    slot.cupInHand.visible = false;
    slot.happyWaveTimer = 0.6;
    slot.expression = 'netral';
    slot.glasses.visible = Math.random() < 0.35;
    slot.cap.visible = Math.random() < 0.3;

    (slot.body.material as THREE.MeshStandardMaterial).color.set(
      SHIRT_COLORS[Math.floor(Math.random() * SHIRT_COLORS.length)]
    );

    const order = this.orders.createOrder({
      customerId: slot.id,
      customerName: slot.name,
      type,
      drink,
      wantsSnack,
      tableId: type === 'dine_in' && freeSeat ? freeSeat.tableId : null,
      seatId: type === 'dine_in' && freeSeat ? freeSeat.id : null,
    });
    slot.orderId = order.id;

    if (type === 'dine_in' && freeSeat) {
      freeSeat.reservedBy = slot.id;
      slot.seatId = freeSeat.id;
      slot.behavior = 'walking_to_seat';
      slot.path = this.pathfinder.findPath(this.doorPos, { x: freeSeat.x, z: freeSeat.z });
    } else {
      const qSlot = this.queueList.length;
      this.queueList.push(slot.id);
      slot.behavior = 'walking_to_queue';
      slot.path = this.pathfinder.findPath(this.doorPos, {
        x: this.queueBasePos.x,
        z: this.queueBasePos.z + qSlot * 0.92,
      });
    }

    this.callbacks.onCustomerEntered();
  }

  private drawBadge(c: PooledCustomer, ratio: number, drinkLabel: string): void {
    const ctx = c.badgeCtx;
    ctx.clearRect(0, 0, 160, 56);

    ctx.fillStyle = '#2B1D16';
    ctx.fillRect(4, 4, 152, 48);
    ctx.strokeStyle = '#F3E9DC';
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, 152, 48);

    const mood = ratio > 0.55 ? '😊' : ratio > 0.25 ? '😐' : '😠';
    ctx.fillStyle = '#F3E9DC';
    ctx.font = 'bold 16px "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${mood} ${drinkLabel}`, 14, 26);

    ctx.fillStyle = '#4A382E';
    ctx.fillRect(14, 34, 132, 10);
    ctx.fillStyle = ratio > 0.55 ? '#7A8B6F' : ratio > 0.25 ? '#CFA052' : '#C4663F';
    ctx.fillRect(14, 34, Math.max(2, 132 * ratio), 10);

    c.badgeTex.needsUpdate = true;
  }

  public update(
    dt: number,
    cafeOpen: boolean,
    gameHour: number,
    playerLevel = 1,
    playerPos?: THREE.Vector3
  ): void {
    if (cafeOpen) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnCustomer(playerLevel);
        this.spawnTimer = this.getSpawnInterval(gameHour) * (0.85 + Math.random() * 0.3);
      }
    }

    for (const c of this.pool) {
      if (c.behavior === 'inactive') continue;

      let moving = false;
      if (c.path.length > 0) {
        const next = c.path[0];
        const dx = next.x - c.root.position.x;
        const dz = next.z - c.root.position.z;
        const dist = Math.hypot(dx, dz);

        if (dist < 0.08) {
          c.path.shift();
        } else {
          moving = true;
          const step = Math.min(dist, c.walkSpeed * dt);
          c.root.position.x += (dx / dist) * step;
          c.root.position.z += (dz / dist) * step;
          c.targetYaw = Math.atan2(dx, dz);
        }
      }

      let diff = c.targetYaw - c.root.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      c.root.rotation.y += diff * Math.min(1, dt * 8.5);

      if (c.path.length === 0) {
        if (c.behavior === 'walking_to_queue') {
          c.behavior = 'waiting_to_order';
          c.targetYaw = Math.PI;
        } else if (c.behavior === 'walking_to_pickup') {
          c.behavior = 'waiting_pickup';
          c.targetYaw = Math.PI;
        } else if (c.behavior === 'walking_to_seat') {
          const seat = this.seats.find((s) => s.id === c.seatId);
          if (seat) c.targetYaw = seat.faceAngle;
          c.behavior = 'sitting_waiting';
        } else if (c.behavior === 'leaving') {
          if (c.seatId) {
            const seat = this.seats.find((s) => s.id === c.seatId);
            if (seat) seat.reservedBy = null;
          }
          c.behavior = 'inactive';
          c.root.visible = false;
          c.badgeSprite.visible = false;
          c.orderId = null;
          continue;
        }
      }

      if (
        (c.behavior === 'waiting_to_order' ||
          c.behavior === 'waiting_pickup' ||
          c.behavior === 'sitting_waiting') &&
        c.orderId
      ) {
        const order = this.orders.getOrder(c.orderId);
        if (order) {
          order.patienceLeft -= dt;
          const ratio = Math.max(0, order.patienceLeft / order.patienceMax);
          c.expression = ratio < 0.35 ? 'kesal' : ratio < 0.72 ? 'menunggu' : 'netral';

          c.badgeSprite.visible = true;
          c.badgeRefreshTimer -= dt;
          if (c.badgeRefreshTimer <= 0) {
            const tag = order.status === 'menunggu' ? 'Pesan?' : order.drink === 'espresso' ? 'Esp' : 'Ame';
            this.drawBadge(c, ratio, tag);
            c.badgeRefreshTimer = 0.25;
          }

          if (order.patienceLeft <= 0) {
            this.orders.transition(order.id, 'batal');
            this.removeFromQueue(c.id);
            if (c.seatId) {
              const seat = this.seats.find((s) => s.id === c.seatId);
              if (seat) seat.reservedBy = null;
            }
            c.expression = 'kesal';
            c.badgeSprite.visible = false;
            c.behavior = 'leaving';
            c.path = this.pathfinder.findPath(
              { x: c.root.position.x, z: c.root.position.z },
              this.doorPos
            );
            this.callbacks.onCustomerWalkout(order);
          }
        }
      } else {
        c.badgeSprite.visible = false;
      }

      if (c.behavior === 'drinking' && c.orderId) {
        c.drinkTimer -= dt;
        c.expression = 'menikmati';
        if (c.drinkTimer <= 0) {
          const order = this.orders.getOrder(c.orderId);
          if (order) {
            this.callbacks.onCustomerFinishedDineIn(order.tableId ?? 'table-1', order);
          }
          if (c.seatId) {
            const seat = this.seats.find((s) => s.id === c.seatId);
            if (seat) seat.reservedBy = null;
          }
          c.cupInHand.visible = false;
          c.expression = 'senang';
          c.behavior = 'leaving';
          c.path = this.pathfinder.findPath(
            { x: c.root.position.x, z: c.root.position.z },
            this.doorPos
          );
        }
      }

      // Eye blink acak
      c.blinkTimer -= dt;
      if (c.blinkTimer <= 0) {
        c.blinkDuration = 0.13;
        c.blinkTimer = 2.4 + Math.random() * 4.2;
      }
      let eyeScaleY = 1;
      if (c.blinkDuration > 0) {
        c.blinkDuration = Math.max(0, c.blinkDuration - dt);
        eyeScaleY = 0.12;
      } else if (c.expression === 'menikmati') {
        eyeScaleY = 0.45;
      }
      c.eyeL.scale.y = THREE.MathUtils.lerp(c.eyeL.scale.y, eyeScaleY, Math.min(1, dt * 18));
      c.eyeR.scale.y = c.eyeL.scale.y;

      // Facial expression transitions (eyebrows & mouth)
      const browTilt = c.expression === 'kesal' ? 0.38 : c.expression === 'senang' ? -0.14 : c.expression === 'menunggu' ? 0.1 : 0;
      const browY = c.expression === 'kesal' ? 0.072 : c.expression === 'senang' ? 0.098 : 0.088;
      c.browL.rotation.z = THREE.MathUtils.lerp(c.browL.rotation.z, -browTilt, Math.min(1, dt * 8));
      c.browR.rotation.z = THREE.MathUtils.lerp(c.browR.rotation.z, browTilt, Math.min(1, dt * 8));
      c.browL.position.y = THREE.MathUtils.lerp(c.browL.position.y, browY, Math.min(1, dt * 8));
      c.browR.position.y = c.browL.position.y;

      let mouthScaleY = c.expression === 'senang' ? 1.35 : c.expression === 'kesal' ? 0.72 : 1.0;
      if (c.talkTimer > 0) {
        c.talkTimer = Math.max(0, c.talkTimer - dt);
        mouthScaleY = 0.9 + Math.abs(Math.sin(c.animTime * 9)) * 1.1;
      }
      c.mouth.scale.y = THREE.MathUtils.lerp(c.mouth.scale.y, mouthScaleY, Math.min(1, dt * 14));
      c.mouth.scale.x = THREE.MathUtils.lerp(
        c.mouth.scale.x,
        c.expression === 'senang' ? 1.2 : c.expression === 'kesal' ? 0.85 : 1.0,
        Math.min(1, dt * 10)
      );

      // Head look-at ke pemain saat dekat
      if (playerPos) {
        const pdx = playerPos.x - c.root.position.x;
        const pdz = playerPos.z - c.root.position.z;
        const pDist = Math.hypot(pdx, pdz);
        if (pDist < 4.0 && c.behavior !== 'leaving') {
          const desiredWorldYaw = Math.atan2(pdx, pdz);
          let relYaw = desiredWorldYaw - c.root.rotation.y;
          while (relYaw > Math.PI) relYaw -= Math.PI * 2;
          while (relYaw < -Math.PI) relYaw += Math.PI * 2;
          relYaw = THREE.MathUtils.clamp(relYaw, -0.75, 0.75);
          c.head.rotation.y = THREE.MathUtils.lerp(c.head.rotation.y, relYaw, Math.min(1, dt * 5.5));
        } else {
          c.head.rotation.y = THREE.MathUtils.lerp(c.head.rotation.y, 0, Math.min(1, dt * 5.5));
        }
      }

      // Procedural body/limb blending
      c.animTime += dt * (moving ? 8.2 * c.gaitScale : 2.1);
      const sitting = c.behavior === 'sitting_waiting' || c.behavior === 'drinking';
      const targetBodyY = sitting ? -0.26 : 0;
      c.body.position.y = THREE.MathUtils.lerp(c.body.position.y, 0.84 + targetBodyY, Math.min(1, dt * 8));
      c.head.position.y = THREE.MathUtils.lerp(c.head.position.y, 1.32 + targetBodyY, Math.min(1, dt * 8));
      c.legL.rotation.x = THREE.MathUtils.lerp(
        c.legL.rotation.x,
        sitting ? -1.35 : moving ? Math.sin(c.animTime) * 0.55 : 0,
        Math.min(1, dt * 10)
      );
      c.legR.rotation.x = THREE.MathUtils.lerp(
        c.legR.rotation.x,
        sitting ? -1.35 : moving ? -Math.sin(c.animTime) * 0.55 : 0,
        Math.min(1, dt * 10)
      );
      c.armL.position.y = c.body.position.y;
      c.armR.position.y = c.body.position.y;

      if (c.happyWaveTimer > 0) {
        c.happyWaveTimer -= dt;
        c.armR.rotation.x = -2.2 + Math.sin(c.animTime * 4) * 0.25;
      } else if (c.behavior === 'drinking') {
        c.armR.rotation.x = -1.1 + Math.sin(c.animTime * 1.4) * 0.22;
      } else if (moving) {
        c.armL.rotation.x = -Math.sin(c.animTime) * 0.45;
        c.armR.rotation.x = Math.sin(c.animTime) * 0.45;
      } else {
        c.armL.rotation.x = THREE.MathUtils.lerp(c.armL.rotation.x, 0, Math.min(1, dt * 8));
        c.armR.rotation.x = THREE.MathUtils.lerp(c.armR.rotation.x, 0, Math.min(1, dt * 8));
      }
    }
  }
}
