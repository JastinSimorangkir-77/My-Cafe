import * as THREE from 'three';
import { PALETTE, ROOM_CONFIG } from '../config/balance';
import type { Collider2D } from './CafeRoom';
import type { Interactable } from '../interaction/Interactable';
import { createContactShadowTexture } from './ProceduralTextures';

type LightPhase = 'ns_green' | 'ns_yellow' | 'ew_green' | 'ew_yellow';

interface VehicleAgent {
  mesh: THREE.Group;
  brakeGlowMat: THREE.MeshBasicMaterial;
  axis: 'ew' | 'ns';
  dir: 1 | -1;
  speed: number;
  baseSpeed: number;
  laneOffset: number;
  braking: boolean;
}

interface PedestrianAgent {
  mesh: THREE.Group;
  head: THREE.Group;
  eyeL: THREE.Group;
  eyeR: THREE.Group;
  legL: THREE.Mesh;
  legR: THREE.Mesh;
  dir: 1 | -1;
  speed: number;
  zLine: number;
  phase: number;
  blinkTimer: number;
  blinkDur: number;
}

/**
 * Lingkungan kota simpang perempatan 4 arah yang luas dan realistis di sekitar My Cafe:
 * - Hamparan tanah/taman hijau luas, trotoar berpinggir curb, zebra cross, garis lajur putus-putus
 * - Area patio depan kafe dengan kanopi garis terakota & lampu gantung hangat
 * - Gedung-gedung bertingkat dengan grid jendela bernuansa hangat
 * - Taman kota dengan pohon rindang (wind sway lembut), bangku, lampu jalan, bollards, & planter
 * - Traffic Light FSM (Merah -> Kuning -> Hijau) sinkron dengan emissive bulb
 * - Kendaraan low-poly realistis (tanpa wajah): lampu depan LED, kaca, spion, bumper, lampu rem
 * - Pejalan kaki di trotoar dengan wajah jelas & kedip mata acak
 */
export class CityIntersection {
  public readonly group = new THREE.Group();
  public readonly interactables: Interactable[] = [];
  public onBenchSit: ((seatPos: THREE.Vector3) => void) | null = null;
  public onGreetCitizen: ((msg: string) => void) | null = null;
  public onToggleOpenSign: (() => void) | null = null;

  private phase: LightPhase = 'ew_green';
  private phaseTimer = 0;
  private ambientTime = 0;

  private readonly ewRedMat: THREE.MeshBasicMaterial;
  private readonly ewYellowMat: THREE.MeshBasicMaterial;
  private readonly ewGreenMat: THREE.MeshBasicMaterial;
  private readonly nsRedMat: THREE.MeshBasicMaterial;
  private readonly nsYellowMat: THREE.MeshBasicMaterial;
  private readonly nsGreenMat: THREE.MeshBasicMaterial;

  private readonly lampBulbs: THREE.MeshBasicMaterial[] = [];
  private readonly neonSigns: THREE.MeshStandardMaterial[] = [];
  private readonly puddles: THREE.Mesh[] = [];
  private readonly birds: THREE.Group[] = [];
  private readonly rainLines: THREE.Points;
  private isRaining = false;
  private readonly swayFoliage: THREE.Object3D[] = [];
  private readonly vehicles: VehicleAgent[] = [];
  private readonly pedestrians: PedestrianAgent[] = [];
  private readonly vehicleColliders: Collider2D[] = [];
  private readonly shadowMat: THREE.MeshBasicMaterial;

  private readonly roadCenterZ = ROOM_CONFIG.depth / 2 + 12.6;
  private readonly roadCenterX = 14.5;

  constructor() {
    this.ewRedMat = new THREE.MeshBasicMaterial({ color: '#4A1F1F' });
    this.ewYellowMat = new THREE.MeshBasicMaterial({ color: '#4A3F1A' });
    this.ewGreenMat = new THREE.MeshBasicMaterial({ color: '#39D97A' });
    this.nsRedMat = new THREE.MeshBasicMaterial({ color: '#FF4E42' });
    this.nsYellowMat = new THREE.MeshBasicMaterial({ color: '#4A3F1A' });
    this.nsGreenMat = new THREE.MeshBasicMaterial({ color: '#1A4A2E' });

    this.shadowMat = new THREE.MeshBasicMaterial({
      map: createContactShadowTexture(),
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    });

    this.buildGroundAndRoads();
    this.buildCafePatioAndAwning();
    this.buildDriveThruLaneReserve();
    this.buildRealisticBuildings();
    this.buildIndonesianPropsAndPowerLines();
    this.buildParkAndStreetProps();
    this.buildDistantSkyline();
    this.buildTrafficLights();
    this.spawnBirds();
    this.rainLines = this.buildRainSystem();
    this.spawnVehicles();
    this.spawnPedestrians();
    this.syncLightColors();
  }

  public setRaining(active: boolean): void {
    this.isRaining = active;
    this.rainLines.visible = active;
    this.puddles.forEach((p) => (p.visible = active));
  }

  public setNightNeon(isNight: boolean): void {
    this.neonSigns.forEach((m) => {
      m.emissiveIntensity = isNight ? 0.95 : 0.14;
    });
  }

  private buildDriveThruLaneReserve(): void {
    // Jalur drive-thru yang disiapkan di sisi barat kafe untuk Fase 6
    const laneMat = new THREE.MeshStandardMaterial({ color: '#3E3936', roughness: 0.94 });
    const lane = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 16.5), laneMat);
    lane.rotation.x = -Math.PI / 2;
    lane.position.set(-7.6, -0.04, 1.5);
    this.group.add(lane);

    const arrowMat = new THREE.MeshBasicMaterial({ color: '#E8C56C' });
    [-2.5, 2.0, 6.2].forEach((az) => {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 1.4), arrowMat);
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(-7.6, -0.032, az);
      this.group.add(strip);
    });
  }

  private makeSignTexture(text: string, bg: string, fg: string): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 64);
    ctx.strokeStyle = fg;
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 248, 56);
    ctx.fillStyle = fg;
    ctx.font = 'bold 26px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 32);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private buildIndonesianPropsAndPowerLines(): void {
    const names: Array<[number, number, number, string, string, string]> = [
      [-13.5, 5.3, 4.4, 'NusaMart', '#C44233', '#FFF6EA'],
      [-26.0, 6.3, 4.8, 'Bank Nusantara', '#24476E', '#F3E9DC'],
      [-12.0, this.roadCenterZ + 9.6, 4.2, 'Bengkel Maju', '#2B1D16', '#FFD166'],
      [1.0, this.roadCenterZ + 10.4, 3.8, 'Warung Bu Sari', '#7A8B6F', '#FFF6EA'],
      [29.5, this.roadCenterZ - 8.2, 5.2, 'PT Cakrawala (Ex)', '#3E464C', '#D8E0E2'],
    ];

    names.forEach(([x, z, y, label, bg, fg]) => {
      const mat = new THREE.MeshStandardMaterial({
        map: this.makeSignTexture(label, bg, fg),
        emissive: new THREE.Color(fg),
        emissiveIntensity: 0.15,
        roughness: 0.5,
      });
      this.neonSigns.push(mat);
      const board = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.05), mat);
      board.position.set(x, y, z);
      this.group.add(board);
    });

    // Halte bus kota kecil di trotoar timur
    const shelter = new THREE.Group();
    shelter.position.set(8.2, 0, ROOM_CONFIG.depth / 2 + 5.2);
    const sMat = new THREE.MeshStandardMaterial({ color: '#3F4B4A', roughness: 0.55 });
    const sRoof = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, 1.4), sMat);
    sRoof.position.y = 2.4;
    const sBack = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.8, 0.1), sMat);
    sBack.position.set(0, 1.2, -0.55);
    shelter.add(sRoof, sBack);
    this.group.add(shelter);

    // SPBU Mini & area parkir di sisi timur laut
    const spbu = new THREE.Group();
    spbu.position.set(27.5, 0, -2.5);
    const spbuCanopy = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 0.45, 5.4),
      new THREE.MeshStandardMaterial({ color: '#C44233', roughness: 0.55 })
    );
    spbuCanopy.position.y = 3.8;
    spbu.add(spbuCanopy);
    [-2.5, 2.5].forEach((px) => {
      const col = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 3.8, 0.45),
        new THREE.MeshStandardMaterial({ color: '#EFE5D6', roughness: 0.6 })
      );
      col.position.set(px, 1.9, 0);
      spbu.add(col);
    });
    this.group.add(spbu);

    // Genangan air reflektif saat hujan
    const puddleMat = new THREE.MeshStandardMaterial({
      color: '#6C8491',
      roughness: 0.08,
      metalness: 0.72,
      transparent: true,
      opacity: 0.6,
    });
    [
      [-3.5, ROOM_CONFIG.depth / 2 + 8.5],
      [4.2, ROOM_CONFIG.depth / 2 + 9.2],
      [11.0, ROOM_CONFIG.depth / 2 + 12.0],
    ].forEach(([px, pz]) => {
      const puddle = new THREE.Mesh(new THREE.CircleGeometry(1.4, 14), puddleMat);
      puddle.rotation.x = -Math.PI / 2;
      puddle.position.set(px, -0.04, pz);
      puddle.visible = false;
      this.group.add(puddle);
      this.puddles.push(puddle);
    });

    // Kabel listrik di antara tiang jalan
    const cableMat = new THREE.LineBasicMaterial({ color: '#211B18' });
    const polesX = [-11.0, -4.5, 4.8, 22.0];
    for (let i = 0; i < polesX.length - 1; i++) {
      const pts = [
        new THREE.Vector3(polesX[i], 4.35, ROOM_CONFIG.depth / 2 + 6.4),
        new THREE.Vector3((polesX[i] + polesX[i + 1]) / 2, 3.85, ROOM_CONFIG.depth / 2 + 6.4),
        new THREE.Vector3(polesX[i + 1], 4.35, ROOM_CONFIG.depth / 2 + 6.4),
      ];
      const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
      this.group.add(new THREE.Line(lineGeo, cableMat));
    }

    // Batas peta alami (barrier proyek di ujung jalan barat & timur)
    const coneMat = new THREE.MeshStandardMaterial({ color: '#E07A2F', roughness: 0.65 });
    [-33.5, 37.5].forEach((bx) => {
      for (let i = -2; i <= 2; i++) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.65, 6), coneMat);
        cone.position.set(bx, 0.32, this.roadCenterZ + i * 1.9);
        this.group.add(cone);
      }
    });
  }

  private spawnBirds(): void {
    const birdMat = new THREE.MeshBasicMaterial({ color: '#2B1D16' });
    for (let i = 0; i < 6; i++) {
      const b = new THREE.Group();
      const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.14), birdMat);
      wingL.position.x = -0.16;
      const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.14), birdMat);
      wingR.position.x = 0.16;
      b.add(wingL, wingR);
      b.position.set(-20 + i * 8, 9.5 + (i % 3) * 1.4, this.roadCenterZ - 4 + (i % 2) * 8);
      this.group.add(b);
      this.birds.push(b);
    }
  }

  private buildRainSystem(): THREE.Points {
    const count = 420;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 42;
      pos[i * 3 + 1] = Math.random() * 14;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 34 + 8;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: '#C8DCE6',
      size: 0.09,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.visible = false;
    this.group.add(pts);
    return pts;
  }

  /** Collider dinamis kendaraan agar pemain tidak menembus bodi mobil saat free-roam */
  public getVehicleColliders(): Collider2D[] {
    this.vehicleColliders.length = 0;
    for (const v of this.vehicles) {
      const hx = v.axis === 'ew' ? 1.48 : 0.86;
      const hz = v.axis === 'ew' ? 0.86 : 1.48;
      this.vehicleColliders.push({
        minX: v.mesh.position.x - hx,
        maxX: v.mesh.position.x + hx,
        minZ: v.mesh.position.z - hz,
        maxZ: v.mesh.position.z + hz,
      });
    }
    return this.vehicleColliders;
  }

  private createWindowGridTexture(baseHex: string): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 256);

    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 4; c++) {
        const lit = (r * 7 + c * 3) % 3 !== 0;
        ctx.fillStyle = lit ? '#F7D9A6' : '#53626A';
        ctx.fillRect(18 + c * 58, 18 + r * 46, 38, 28);
        ctx.strokeStyle = '#382B23';
        ctx.lineWidth = 3;
        ctx.strokeRect(18 + c * 58, 18 + r * 46, 38, 28);
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  private buildGroundAndRoads(): void {
    // Hamparan tanah kota / rumput taman luas agar dunia tidak terasa sempit
    const worldGround = new THREE.Mesh(
      new THREE.PlaneGeometry(140, 140),
      new THREE.MeshStandardMaterial({ color: '#7D8E6D', roughness: 0.96 })
    );
    worldGround.rotation.x = -Math.PI / 2;
    worldGround.position.set(4, -0.09, 16);
    worldGround.receiveShadow = true;
    this.group.add(worldGround);

    // Trotoar lebar sepanjang sisi kafe dan sisi jalan
    const sidewalkMat = new THREE.MeshStandardMaterial({ color: '#C2B7A7', roughness: 0.94 });
    const curbMat = new THREE.MeshStandardMaterial({ color: '#9D9385', roughness: 0.92 });

    const northSidewalk = new THREE.Mesh(new THREE.BoxGeometry(86, 0.08, 12.5), sidewalkMat);
    northSidewalk.position.set(4, -0.04, ROOM_CONFIG.depth / 2 + 1.8);
    northSidewalk.receiveShadow = true;
    this.group.add(northSidewalk);

    const southSidewalk = new THREE.Mesh(new THREE.BoxGeometry(86, 0.08, 8.5), sidewalkMat);
    southSidewalk.position.set(4, -0.04, this.roadCenterZ + 9.2);
    southSidewalk.receiveShadow = true;
    this.group.add(southSidewalk);

    const eastSidewalk = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.08, 66), sidewalkMat);
    eastSidewalk.position.set(this.roadCenterX + 9.6, -0.04, this.roadCenterZ);
    eastSidewalk.receiveShadow = true;
    this.group.add(eastSidewalk);

    const curbNorth = new THREE.Mesh(new THREE.BoxGeometry(86, 0.11, 0.25), curbMat);
    curbNorth.position.set(4, -0.02, this.roadCenterZ - 5.1);
    this.group.add(curbNorth);

    const roadMat = new THREE.MeshStandardMaterial({ color: '#332D29', roughness: 0.96 });
    const stripeMat = new THREE.MeshBasicMaterial({ color: '#F0E6D8' });
    const yellowLineMat = new THREE.MeshBasicMaterial({ color: '#E2B657' });

    // Jalan utama Timur-Barat (depan kafe)
    const ewRoad = new THREE.Mesh(new THREE.PlaneGeometry(110, 10.2), roadMat);
    ewRoad.rotation.x = -Math.PI / 2;
    ewRoad.position.set(4, -0.055, this.roadCenterZ);
    this.group.add(ewRoad);

    // Jalan Utara-Selatan (perempatan 4 arah di timur kafe)
    const nsRoad = new THREE.Mesh(new THREE.PlaneGeometry(10.2, 92), roadMat);
    nsRoad.rotation.x = -Math.PI / 2;
    nsRoad.position.set(this.roadCenterX, -0.054, this.roadCenterZ);
    this.group.add(nsRoad);

    // Garis lajur putus-putus
    for (let x = -38; x <= 44; x += 4.2) {
      if (Math.abs(x - this.roadCenterX) < 6.4) continue;
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.16), yellowLineMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(x, -0.048, this.roadCenterZ);
      this.group.add(dash);
    }
    for (let z = this.roadCenterZ - 36; z <= this.roadCenterZ + 36; z += 4.2) {
      if (Math.abs(z - this.roadCenterZ) < 6.4) continue;
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 2.1), yellowLineMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(this.roadCenterX, -0.048, z);
      this.group.add(dash);
    }

    // Zebra cross di 4 sisi simpang
    for (let i = -3; i <= 3; i++) {
      const zBar1 = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 2.4), stripeMat);
      zBar1.rotation.x = -Math.PI / 2;
      zBar1.position.set(this.roadCenterX - 6.8, -0.046, this.roadCenterZ + i * 1.28);
      this.group.add(zBar1);

      const zBar2 = zBar1.clone();
      zBar2.position.x = this.roadCenterX + 6.8;
      this.group.add(zBar2);

      const xBar1 = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.58), stripeMat);
      xBar1.rotation.x = -Math.PI / 2;
      xBar1.position.set(this.roadCenterX + i * 1.28, -0.046, this.roadCenterZ - 6.8);
      this.group.add(xBar1);

      const xBar2 = xBar1.clone();
      xBar2.position.z = this.roadCenterZ + 6.8;
      this.group.add(xBar2);
    }
  }

  private buildCafePatioAndAwning(): void {
    // Kanopi bergaris terakota & krem di atas fasad depan kafe
    const stripeCount = 10;
    const awningW = ROOM_CONFIG.width / stripeCount;
    for (let i = 0; i < stripeCount; i++) {
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(awningW, 0.08, 1.5),
        new THREE.MeshStandardMaterial({
          color: i % 2 === 0 ? PALETTE.terracotta : PALETTE.cream,
          roughness: 0.78,
        })
      );
      stripe.position.set(
        -ROOM_CONFIG.width / 2 + awningW * (i + 0.5),
        ROOM_CONFIG.height - 0.55,
        ROOM_CONFIG.depth / 2 + 0.85
      );
      stripe.rotation.x = 0.24;
      stripe.castShadow = true;
      this.group.add(stripe);
    }

    // Exterior cafe terrace tables di sisi kiri & kanan depan
    const woodLight = new THREE.MeshStandardMaterial({ color: PALETTE.woodLight, roughness: 0.65 });
    const ironMat = new THREE.MeshStandardMaterial({ color: PALETTE.coffeeDark, roughness: 0.55 });
    [-3.1, 3.1].forEach((tx) => {
      const tg = new THREE.Group();
      tg.position.set(tx, 0, ROOM_CONFIG.depth / 2 + 2.15);
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.05, 14), woodLight);
      top.position.y = 0.72;
      top.castShadow = true;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.7, 8), ironMat);
      pole.position.y = 0.35;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.04, 10), ironMat);
      base.position.y = 0.02;
      tg.add(top, pole, base);
      this.group.add(tg);

      const sh = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.2), this.shadowMat);
      sh.rotation.x = -Math.PI / 2;
      sh.position.set(tx, 0.01, ROOM_CONFIG.depth / 2 + 2.15);
      this.group.add(sh);
    });
  }

  private buildRealisticBuildings(): void {
    const configs: Array<[number, number, number, number, number, string]> = [
      // Sisi barat kafe
      [-13.5, 0.5, 10.5, 9.2, 9.5, '#C9AE93'],
      [-26.0, 1.0, 11.5, 12.0, 10.5, '#A99684'],
      // Seberang selatan jalan utama
      [-12.0, this.roadCenterZ + 14.5, 12.0, 10.2, 9.5, '#B98C74'],
      [1.0, this.roadCenterZ + 15.0, 10.5, 8.6, 9.0, '#D4B99B'],
      [-25.5, this.roadCenterZ + 14.8, 12.0, 13.5, 9.5, '#8F9B8B'],
      // Timur perempatan
      [29.5, this.roadCenterZ - 13.5, 12.0, 11.5, 10.5, '#C2A387'],
      [29.5, this.roadCenterZ + 14.8, 12.5, 9.8, 10.0, '#9FA69A'],
      [30.5, 0.0, 11.0, 13.0, 9.5, '#B58970'],
    ];

    configs.forEach(([x, z, w, h, d, colorHex]) => {
      const winTex = this.createWindowGridTexture(colorHex);
      const b = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshStandardMaterial({ map: winTex, roughness: 0.88 })
      );
      b.position.set(x, h / 2 - 0.05, z);
      b.castShadow = true;
      b.receiveShadow = true;
      this.group.add(b);

      // Roof cornice trim for realism
      const roof = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.45, 0.35, d + 0.45),
        new THREE.MeshStandardMaterial({ color: '#4A382E', roughness: 0.85 })
      );
      roof.position.set(x, h + 0.08, z);
      this.group.add(roof);
    });
  }

  private addTree(x: number, z: number, scale = 1): void {
    const tGroup = new THREE.Group();
    tGroup.position.set(x, 0, z);
    tGroup.scale.setScalar(scale);

    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.24, 1.85, 7),
      new THREE.MeshStandardMaterial({ color: '#5E402B', roughness: 0.92 })
    );
    trunk.position.y = 0.92;
    trunk.castShadow = true;
    tGroup.add(trunk);

    const crown = new THREE.Group();
    crown.position.y = 2.4;
    const leafMat1 = new THREE.MeshStandardMaterial({ color: '#5F7752', roughness: 0.85 });
    const leafMat2 = new THREE.MeshStandardMaterial({ color: PALETTE.sage, roughness: 0.85 });
    const puff1 = new THREE.Mesh(new THREE.IcosahedronGeometry(1.05, 0), leafMat1);
    puff1.castShadow = true;
    const puff2 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.75, 0), leafMat2);
    puff2.position.set(0.55, 0.35, 0.2);
    const puff3 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.7, 0), leafMat2);
    puff3.position.set(-0.5, 0.25, -0.25);
    crown.add(puff1, puff2, puff3);
    tGroup.add(crown);

    this.swayFoliage.push(crown);
    this.group.add(tGroup);

    const sh = new THREE.Mesh(new THREE.PlaneGeometry(2.8 * scale, 2.8 * scale), this.shadowMat);
    sh.rotation.x = -Math.PI / 2;
    sh.position.set(x, 0.01, z);
    this.group.add(sh);
  }

  private buildParkAndStreetProps(): void {
    // Pohon rindang di sekitar kafe, trotoar, & taman seberang
    const treeCoords: Array<[number, number, number]> = [
      [-6.8, ROOM_CONFIG.depth / 2 + 4.8, 1.05],
      [6.2, ROOM_CONFIG.depth / 2 + 4.8, 1.15],
      [-18.5, ROOM_CONFIG.depth / 2 + 4.5, 1.25],
      [22.5, ROOM_CONFIG.depth / 2 + 4.6, 1.1],
      [-5.2, this.roadCenterZ + 9.2, 1.2],
      [7.2, this.roadCenterZ + 9.2, 1.1],
      [23.2, this.roadCenterZ + 9.5, 1.3],
    ];
    treeCoords.forEach(([x, z, s]) => this.addTree(x, z, s));

    // Streetlamps dengan glow hangat
    const poleMat = new THREE.MeshStandardMaterial({ color: PALETTE.coffeeDark, roughness: 0.45 });
    [-11.0, -4.5, 4.8, 22.0].forEach((lx) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 4.5, 6), poleMat);
      pole.position.set(lx, 2.2, ROOM_CONFIG.depth / 2 + 6.4);
      this.group.add(pole);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.9), poleMat);
      arm.position.set(lx, 4.45, ROOM_CONFIG.depth / 2 + 6.85);
      this.group.add(arm);

      const bulbMat = new THREE.MeshBasicMaterial({ color: '#FFE0A6' });
      this.lampBulbs.push(bulbMat);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), bulbMat);
      bulb.position.set(lx, 4.35, ROOM_CONFIG.depth / 2 + 7.25);
      this.group.add(bulb);
    });

    // Bollards pembatas trotoar depan kafe
    const bollardMat = new THREE.MeshStandardMaterial({ color: '#3C322D', roughness: 0.5 });
    for (let bx = -4.2; bx <= 4.2; bx += 2.1) {
      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.65, 8), bollardMat);
      bollard.position.set(bx, 0.32, ROOM_CONFIG.depth / 2 + 6.1);
      this.group.add(bollard);
    }

    // Bangku & planter box depan kafe (interaktif: duduk di bangku)
    const bench = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.45, 0.5),
      new THREE.MeshStandardMaterial({ color: PALETTE.woodWarm, roughness: 0.78 })
    );
    bench.position.set(-1.9, 0.22, ROOM_CONFIG.depth / 2 + 5.2);
    this.group.add(bench);
    this.interactables.push({
      id: 'outdoor-bench',
      label: 'Bangku Trotoar',
      object: bench,
      getVerb: () => 'Sentuh',
      interact: () => {
        this.onBenchSit?.(new THREE.Vector3(-1.9, 0, ROOM_CONFIG.depth / 2 + 5.2));
      },
    });

    // Papan Buka/Tutup di samping pintu kafe
    const openSign = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.6, 0.08),
      new THREE.MeshStandardMaterial({ color: PALETTE.sage, roughness: 0.55 })
    );
    openSign.position.set(1.15, 1.35, ROOM_CONFIG.depth / 2 + 0.35);
    this.group.add(openSign);
    this.interactables.push({
      id: 'outdoor-open-sign',
      label: 'Tanda Buka/Tutup',
      object: openSign,
      getVerb: () => 'Sentuh',
      interact: () => {
        this.onToggleOpenSign?.();
      },
    });

    const hydrant = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.17, 0.62, 8),
      new THREE.MeshStandardMaterial({ color: '#C44233', roughness: 0.6 })
    );
    hydrant.position.set(4.1, 0.3, ROOM_CONFIG.depth / 2 + 5.1);
    this.group.add(hydrant);

    [-4.3, 4.3].forEach((px) => {
      const planter = new THREE.Mesh(
        new THREE.BoxGeometry(0.85, 0.48, 0.85),
        new THREE.MeshStandardMaterial({ color: PALETTE.terracotta, roughness: 0.8 })
      );
      planter.position.set(px, 0.24, ROOM_CONFIG.depth / 2 + 3.2);
      this.group.add(planter);
      const bush = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.45, 0),
        new THREE.MeshStandardMaterial({ color: PALETTE.sage, roughness: 0.85 })
      );
      bush.position.set(px, 0.72, ROOM_CONFIG.depth / 2 + 3.2);
      this.group.add(bush);
      this.swayFoliage.push(bush);
    });
  }

  private buildDistantSkyline(): void {
    const skyMat = new THREE.MeshBasicMaterial({ color: '#A59588', transparent: true, opacity: 0.48 });
    for (let i = -8; i <= 8; i++) {
      const w = 6 + (Math.abs(i * 3) % 5);
      const h = 14 + (Math.abs(i * 7) % 18);
      const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, 4), skyMat);
      tower.position.set(i * 8.2 + 4, h / 2 - 1, this.roadCenterZ + 44);
      this.group.add(tower);
    }
  }

  private buildTrafficLights(): void {
    const poleMat = new THREE.MeshStandardMaterial({ color: '#241B17', roughness: 0.5 });
    const makePost = (x: number, z: number, axis: 'ew' | 'ns') => {
      const post = new THREE.Group();
      post.position.set(x, 0, z);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 3.9, 6), poleMat);
      pole.position.y = 1.95;
      post.add(pole);

      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.05, 0.32), poleMat);
      housing.position.y = 3.5;
      post.add(housing);

      const rMat = axis === 'ew' ? this.ewRedMat : this.nsRedMat;
      const yMat = axis === 'ew' ? this.ewYellowMat : this.nsYellowMat;
      const gMat = axis === 'ew' ? this.ewGreenMat : this.nsGreenMat;

      [
        [3.79, rMat],
        [3.5, yMat],
        [3.21, gMat],
      ].forEach(([ly, mat]) => {
        const light = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), mat as THREE.Material);
        light.position.set(axis === 'ew' ? -0.16 : 0, ly as number, axis === 'ns' ? -0.16 : 0);
        post.add(light);
      });
      this.group.add(post);
    };

    makePost(this.roadCenterX - 5.6, this.roadCenterZ - 5.6, 'ew');
    makePost(this.roadCenterX + 5.6, this.roadCenterZ + 5.6, 'ns');
  }

  private syncLightColors(): void {
    this.ewRedMat.color.set(this.phase === 'ns_green' || this.phase === 'ns_yellow' ? '#FF4E42' : '#4A1F1F');
    this.ewYellowMat.color.set(this.phase === 'ew_yellow' ? '#FFD447' : '#4A3F1A');
    this.ewGreenMat.color.set(this.phase === 'ew_green' ? '#39D97A' : '#1A4A2E');

    this.nsRedMat.color.set(this.phase === 'ew_green' || this.phase === 'ew_yellow' ? '#FF4E42' : '#4A1F1F');
    this.nsYellowMat.color.set(this.phase === 'ns_yellow' ? '#FFD447' : '#4A3F1A');
    this.nsGreenMat.color.set(this.phase === 'ns_green' ? '#39D97A' : '#1A4A2E');
  }

  /** Mobil low-poly realistis TANPA muka */
  private createRealisticCar(colorHex: string): { mesh: THREE.Group; brakeGlowMat: THREE.MeshBasicMaterial } {
    const g = new THREE.Group();

    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 1.9), this.shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = -0.025;
    g.add(shadow);

    const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.35, metalness: 0.25 });
    const glassMat = new THREE.MeshStandardMaterial({ color: '#2B3A42', roughness: 0.12, metalness: 0.65 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#1F1B18', roughness: 0.8 });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.68, 1.44), bodyMat);
    chassis.position.y = 0.56;
    chassis.castShadow = true;
    g.add(chassis);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.54, 1.28), glassMat);
    cabin.position.set(-0.12, 1.15, 0);
    cabin.castShadow = true;
    g.add(cabin);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.08, 1.22), bodyMat);
    roof.position.set(-0.12, 1.44, 0);
    g.add(roof);

    // Front & rear bumpers
    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 1.46), darkMat);
    frontBumper.position.set(1.44, 0.34, 0);
    const rearBumper = frontBumper.clone();
    rearBumper.position.x = -1.44;
    g.add(frontBumper, rearBumper);

    // Side mirrors
    [-0.78, 0.78].forEach((mz) => {
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.18), bodyMat);
      mirror.position.set(0.45, 0.96, mz);
      g.add(mirror);
    });

    // Clean LED headlights (bukan mata)
    const headlightMat = new THREE.MeshBasicMaterial({ color: '#FFF4D6' });
    [-0.46, 0.46].forEach((lz) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 0.28), headlightMat);
      hl.position.set(1.43, 0.62, lz);
      g.add(hl);
    });

    // Grille horizontal sederhana
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.56), darkMat);
    grille.position.set(1.43, 0.48, 0);
    g.add(grille);

    // Rear taillights / brake bar
    const brakeGlowMat = new THREE.MeshBasicMaterial({ color: '#7A1F1A' });
    [-0.46, 0.46].forEach((lz) => {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 0.28), brakeGlowMat);
      tl.position.set(-1.43, 0.62, lz);
      g.add(tl);
    });

    // Roda
    const wheelGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.22, 10);
    wheelGeo.rotateX(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.24, 8);
    rimGeo.rotateX(Math.PI / 2);
    const rimMat = new THREE.MeshStandardMaterial({ color: '#D4CFC8', roughness: 0.35, metalness: 0.7 });

    [
      [-0.92, 0.3, 0.72],
      [0.92, 0.3, 0.72],
      [-0.92, 0.3, -0.72],
      [0.92, 0.3, -0.72],
    ].forEach(([wx, wy, wz]) => {
      const w = new THREE.Mesh(wheelGeo, darkMat);
      w.position.set(wx, wy, wz);
      const rim = new THREE.Mesh(rimGeo, rimMat);
      rim.position.set(wx, wy, wz);
      g.add(w, rim);
    });

    return { mesh: g, brakeGlowMat };
  }

  private spawnVehicles(): void {
    const colors = ['#B85D3B', '#5F7462', '#C9A25B', '#E5DDD0', '#51626D'];
    for (let i = 0; i < 3; i++) {
      const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
      const laneOffset = dir === 1 ? 2.4 : -2.4;
      const { mesh, brakeGlowMat } = this.createRealisticCar(colors[i]);
      mesh.position.set(dir === 1 ? -24 + i * 12 : 34, 0, this.roadCenterZ + laneOffset);
      mesh.rotation.y = dir === 1 ? 0 : Math.PI;
      this.group.add(mesh);
      this.vehicles.push({
        mesh,
        brakeGlowMat,
        axis: 'ew',
        dir,
        speed: 6.8,
        baseSpeed: 6.8,
        laneOffset,
        braking: false,
      });
    }
    for (let i = 0; i < 2; i++) {
      const dir: 1 | -1 = i === 0 ? 1 : -1;
      const laneOffset = dir === 1 ? -2.4 : 2.4;
      const { mesh, brakeGlowMat } = this.createRealisticCar(colors[i + 3]);
      mesh.position.set(this.roadCenterX + laneOffset, 0, this.roadCenterZ + (dir === 1 ? -22 : 22));
      mesh.rotation.y = dir === 1 ? -Math.PI / 2 : Math.PI / 2;
      this.group.add(mesh);
      this.vehicles.push({
        mesh,
        brakeGlowMat,
        axis: 'ns',
        dir,
        speed: 6.0,
        baseSpeed: 6.0,
        laneOffset,
        braking: false,
      });
    }
  }

  private spawnPedestrians(): void {
    const shirtColors = ['#C4663F', '#7A8B6F', '#CFA052', '#8E6244', '#5D6E73'];
    const inkMat = new THREE.MeshBasicMaterial({ color: '#1E1410' });
    const whiteMat = new THREE.MeshBasicMaterial({ color: '#FAF6F0' });

    for (let i = 0; i < 5; i++) {
      const root = new THREE.Group();
      const legGeo = new THREE.BoxGeometry(0.13, 0.54, 0.13);
      const pants = new THREE.MeshStandardMaterial({ color: '#3B2E27' });
      const legL = new THREE.Mesh(legGeo, pants);
      legL.position.set(-0.09, 0.27, 0);
      const legR = new THREE.Mesh(legGeo, pants);
      legR.position.set(0.09, 0.27, 0);
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.38, 0.54, 0.22),
        new THREE.MeshStandardMaterial({ color: shirtColors[i % shirtColors.length] })
      );
      body.position.y = 0.82;

      const head = new THREE.Group();
      head.position.y = 1.26;
      const skull = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.28, 0.28),
        new THREE.MeshStandardMaterial({ color: '#E1B491' })
      );
      head.add(skull);

      const makePedEye = (x: number): THREE.Group => {
        const eg = new THREE.Group();
        eg.position.set(x, 0.025, 0.145);
        eg.add(
          new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.048, 0.01), whiteMat),
          new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.03, 0.014), inkMat)
        );
        return eg;
      };
      const eyeL = makePedEye(-0.062);
      const eyeR = makePedEye(0.062);
      const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.018, 0.012), inkMat);
      mouth.position.set(0, -0.065, 0.146);
      head.add(eyeL, eyeR, mouth);

      root.add(legL, legR, body, head);

      const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
      const zLine = ROOM_CONFIG.depth / 2 + (i < 3 ? 3.8 : 5.7);
      root.position.set(-20 + i * 10, 0, zLine);
      root.rotation.y = dir === 1 ? Math.PI / 2 : -Math.PI / 2;
      this.group.add(root);

      const citizenNames = ['Pak Adi', 'Bu Tuti', 'Riko', 'Dina', 'Mas Hendra'];
      this.interactables.push({
        id: `citizen-${i}`,
        label: citizenNames[i % citizenNames.length],
        object: root,
        getVerb: () => 'Sentuh',
        interact: () => {
          this.onGreetCitizen?.(`${citizenNames[i % citizenNames.length]}: “Halo! Semangat ya buka kafenya!”`);
        },
      });

      this.pedestrians.push({
        mesh: root,
        head,
        eyeL,
        eyeR,
        legL,
        legR,
        dir,
        speed: 1.15 + (i % 3) * 0.22,
        zLine,
        phase: i * 1.4,
        blinkTimer: 1.8 + Math.random() * 3.5,
        blinkDur: 0,
      });
    }
  }

  public update(dt: number): void {
    this.ambientTime += dt;

    // 1. Traffic Light FSM
    this.phaseTimer += dt;
    const dur = this.phase === 'ew_green' || this.phase === 'ns_green' ? 8.0 : 2.2;
    if (this.phaseTimer >= dur) {
      this.phaseTimer = 0;
      if (this.phase === 'ew_green') this.phase = 'ew_yellow';
      else if (this.phase === 'ew_yellow') this.phase = 'ns_green';
      else if (this.phase === 'ns_green') this.phase = 'ns_yellow';
      else this.phase = 'ew_green';
      this.syncLightColors();
    }

    // 2. Wind sway pada pohon & planter, glow halus lampu jalan
    this.swayFoliage.forEach((f, idx) => {
      f.rotation.z = Math.sin(this.ambientTime * 1.6 + idx * 0.9) * 0.055;
    });
    const lampPulse = 0.96 + Math.sin(this.ambientTime * 4.2) * 0.04;
    this.lampBulbs.forEach((m) => m.color.setRGB(1 * lampPulse, 0.88 * lampPulse, 0.65 * lampPulse));

    // Burung terbang melingkar pelan
    this.birds.forEach((b, idx) => {
      b.position.x += dt * (1.8 + (idx % 3) * 0.45);
      if (b.position.x > 36) b.position.x = -32;
      const flap = Math.sin(this.ambientTime * 8 + idx) * 0.45;
      b.children[0].rotation.z = flap;
      b.children[1].rotation.z = -flap;
    });

    // Hujan deras turun
    if (this.isRaining) {
      const attr = this.rainLines.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < attr.count; i++) {
        let y = attr.getY(i) - dt * 16;
        if (y < 0) y = 13 + Math.random() * 2;
        attr.setY(i, y);
      }
      attr.needsUpdate = true;
    }

    // 3. Kendaraan mematuhi garis stop & lampu rem
    const ewCanGo = this.phase === 'ew_green';
    const nsCanGo = this.phase === 'ns_green';

    for (const v of this.vehicles) {
      let shouldStop = false;
      if (v.axis === 'ew') {
        const stopLineX = v.dir === 1 ? this.roadCenterX - 8.4 : this.roadCenterX + 8.4;
        const distToLine = (stopLineX - v.mesh.position.x) * v.dir;
        if (!ewCanGo && distToLine > 0 && distToLine < 4.0) shouldStop = true;
      } else {
        const stopLineZ = v.dir === 1 ? this.roadCenterZ - 8.4 : this.roadCenterZ + 8.4;
        const distToLine = (stopLineZ - v.mesh.position.z) * v.dir;
        if (!nsCanGo && distToLine > 0 && distToLine < 4.0) shouldStop = true;
      }

      v.braking = shouldStop;
      const targetSpeed = shouldStop ? 0 : v.baseSpeed;
      v.speed = THREE.MathUtils.lerp(v.speed, targetSpeed, Math.min(1, dt * 6));
      v.brakeGlowMat.color.set(v.braking ? '#FF3B30' : '#6A1F1A');

      if (v.axis === 'ew') {
        v.mesh.position.x += v.dir * v.speed * dt;
        if (v.dir === 1 && v.mesh.position.x > 46) v.mesh.position.x = -38;
        if (v.dir === -1 && v.mesh.position.x < -38) v.mesh.position.x = 46;
      } else {
        v.mesh.position.z += v.dir * v.speed * dt;
        if (v.dir === 1 && v.mesh.position.z > this.roadCenterZ + 38) v.mesh.position.z = this.roadCenterZ - 36;
        if (v.dir === -1 && v.mesh.position.z < this.roadCenterZ - 36) v.mesh.position.z = this.roadCenterZ + 38;
      }
    }

    // 4. Pejalan kaki di trotoar
    for (const p of this.pedestrians) {
      p.phase += dt * 7.2;
      p.mesh.position.x += p.dir * p.speed * dt;
      p.legL.rotation.x = Math.sin(p.phase) * 0.45;
      p.legR.rotation.x = -Math.sin(p.phase) * 0.45;
      p.blinkTimer -= dt;
      if (p.blinkTimer <= 0) {
        p.blinkDur = 0.12;
        p.blinkTimer = 2.5 + Math.random() * 4.0;
      }
      const pEyeY = p.blinkDur > 0 ? ((p.blinkDur = Math.max(0, p.blinkDur - dt)), 0.15) : 1;
      p.eyeL.scale.y = pEyeY;
      p.eyeR.scale.y = pEyeY;
      if (p.dir === 1 && p.mesh.position.x > 28) p.mesh.position.x = -24;
      if (p.dir === -1 && p.mesh.position.x < -24) p.mesh.position.x = 28;
    }
  }
}
