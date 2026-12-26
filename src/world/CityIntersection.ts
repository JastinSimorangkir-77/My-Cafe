import * as THREE from 'three';
import { PALETTE, ROOM_CONFIG } from '../config/balance';

type LightPhase = 'ns_green' | 'ns_yellow' | 'ew_green' | 'ew_yellow';

interface VehicleAgent {
  mesh: THREE.Group;
  axis: 'ew' | 'ns';
  dir: 1 | -1;
  speed: number;
  baseSpeed: number;
  laneOffset: number;
}

interface PedestrianAgent {
  mesh: THREE.Group;
  legL: THREE.Mesh;
  legR: THREE.Mesh;
  dir: 1 | -1;
  speed: number;
  zLine: number;
  phase: number;
}

/**
 * Lingkungan kota simpang perempatan 4 arah di luar kafe:
 * - Trotoar, zebra cross, gedung stylized, lampu jalan, bangku, hidran, planter
 * - Traffic Light FSM (Merah -> Kuning -> Hijau) sinkron dengan emissive bulb
 * - Kendaraan low-poly otonom (berhenti di garis stop saat lampu merah)
 * - NPC pejalan kaki di trotoar
 */
export class CityIntersection {
  public readonly group = new THREE.Group();

  private phase: LightPhase = 'ew_green';
  private phaseTimer = 0;

  private readonly ewRedMat: THREE.MeshBasicMaterial;
  private readonly ewYellowMat: THREE.MeshBasicMaterial;
  private readonly ewGreenMat: THREE.MeshBasicMaterial;
  private readonly nsRedMat: THREE.MeshBasicMaterial;
  private readonly nsYellowMat: THREE.MeshBasicMaterial;
  private readonly nsGreenMat: THREE.MeshBasicMaterial;

  private readonly vehicles: VehicleAgent[] = [];
  private readonly pedestrians: PedestrianAgent[] = [];
  private readonly roadCenterZ = ROOM_CONFIG.depth / 2 + 12.2;
  private readonly roadCenterX = 10.5;

  constructor() {
    this.ewRedMat = new THREE.MeshBasicMaterial({ color: '#4A1F1F' });
    this.ewYellowMat = new THREE.MeshBasicMaterial({ color: '#4A3F1A' });
    this.ewGreenMat = new THREE.MeshBasicMaterial({ color: '#39D97A' });
    this.nsRedMat = new THREE.MeshBasicMaterial({ color: '#FF4E42' });
    this.nsYellowMat = new THREE.MeshBasicMaterial({ color: '#4A3F1A' });
    this.nsGreenMat = new THREE.MeshBasicMaterial({ color: '#1A4A2E' });

    this.buildRoadsAndCrosswalks();
    this.buildBuildingsAndProps();
    this.buildTrafficLights();
    this.spawnVehicles();
    this.spawnPedestrians();
    this.syncLightColors();
  }

  private buildRoadsAndCrosswalks(): void {
    const roadMat = new THREE.MeshStandardMaterial({ color: '#322B27', roughness: 0.96 });
    const stripeMat = new THREE.MeshBasicMaterial({ color: '#EFE5D6' });

    // East-West Road (depan kafe)
    const ewRoad = new THREE.Mesh(new THREE.PlaneGeometry(66, 9.2), roadMat);
    ewRoad.rotation.x = -Math.PI / 2;
    ewRoad.position.set(0, -0.045, this.roadCenterZ);
    this.group.add(ewRoad);

    // North-South Road (di sisi timur kafe membentuk perempatan 4 arah)
    const nsRoad = new THREE.Mesh(new THREE.PlaneGeometry(9.2, 54), roadMat);
    nsRoad.rotation.x = -Math.PI / 2;
    nsRoad.position.set(this.roadCenterX, -0.044, this.roadCenterZ);
    this.group.add(nsRoad);

    // Zebra Crosses (4 sisi perempatan)
    for (let i = -3; i <= 3; i++) {
      const zBar1 = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 2.2), stripeMat);
      zBar1.rotation.x = -Math.PI / 2;
      zBar1.position.set(this.roadCenterX - 6.0, -0.038, this.roadCenterZ + i * 1.15);
      this.group.add(zBar1);

      const zBar2 = zBar1.clone();
      zBar2.position.x = this.roadCenterX + 6.0;
      this.group.add(zBar2);

      const xBar1 = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.55), stripeMat);
      xBar1.rotation.x = -Math.PI / 2;
      xBar1.position.set(this.roadCenterX + i * 1.15, -0.038, this.roadCenterZ - 6.0);
      this.group.add(xBar1);

      const xBar2 = xBar1.clone();
      xBar2.position.z = this.roadCenterZ + 6.0;
      this.group.add(xBar2);
    }
  }

  private buildBuildingsAndProps(): void {
    const bColors = ['#D4B99B', '#B89A82', '#8FA08A', '#C87F5F', '#B5A18F'];
    const placements: Array<[number, number, number, number, number]> = [
      [-10.5, this.roadCenterZ - 12.5, 8.5, 7.2, 7.5],
      [-8.5, this.roadCenterZ + 12.5, 11.0, 8.8, 7.5],
      [22.5, this.roadCenterZ - 11.5, 9.5, 9.5, 8.0],
      [22.5, this.roadCenterZ + 12.0, 10.5, 7.8, 8.0],
      [0.5, this.roadCenterZ + 12.8, 9.0, 6.8, 7.0],
    ];
    placements.forEach(([x, z, w, h, d], i) => {
      const b = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshStandardMaterial({ color: bColors[i % bColors.length], roughness: 0.9 })
      );
      b.position.set(x, h / 2 - 0.05, z);
      this.group.add(b);
    });

    // Street lamps, bench, hydrant, planter
    const poleMat = new THREE.MeshStandardMaterial({ color: PALETTE.coffeeDark, roughness: 0.5 });
    const lampBulbMat = new THREE.MeshBasicMaterial({ color: '#FFE0A6' });
    [-4.8, 4.6, 16.5].forEach((lx) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 4.2, 6), poleMat);
      pole.position.set(lx, 2.05, ROOM_CONFIG.depth / 2 + 5.8);
      this.group.add(pole);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), lampBulbMat);
      bulb.position.set(lx, 4.2, ROOM_CONFIG.depth / 2 + 5.8);
      this.group.add(bulb);
    });

    // Sidewalk bench
    const bench = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.45, 0.5),
      new THREE.MeshStandardMaterial({ color: PALETTE.woodWarm, roughness: 0.78 })
    );
    bench.position.set(-3.2, 0.22, ROOM_CONFIG.depth / 2 + 4.9);
    this.group.add(bench);

    // Fire hydrant
    const hydrant = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.17, 0.62, 8),
      new THREE.MeshStandardMaterial({ color: '#C44233', roughness: 0.6 })
    );
    hydrant.position.set(4.1, 0.3, ROOM_CONFIG.depth / 2 + 4.6);
    this.group.add(hydrant);

    // Planter box
    const planter = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 0.48, 0.85),
      new THREE.MeshStandardMaterial({ color: PALETTE.terracotta, roughness: 0.8 })
    );
    planter.position.set(-1.5, 0.24, ROOM_CONFIG.depth / 2 + 4.8);
    this.group.add(planter);
    const bush = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.45, 0),
      new THREE.MeshStandardMaterial({ color: PALETTE.sage, roughness: 0.85 })
    );
    bush.position.set(-1.5, 0.72, ROOM_CONFIG.depth / 2 + 4.8);
    this.group.add(bush);
  }

  private buildTrafficLights(): void {
    const poleMat = new THREE.MeshStandardMaterial({ color: '#241B17', roughness: 0.5 });
    const makePost = (x: number, z: number, axis: 'ew' | 'ns') => {
      const post = new THREE.Group();
      post.position.set(x, 0, z);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 3.8, 6), poleMat);
      pole.position.y = 1.9;
      post.add(pole);

      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.05, 0.32), poleMat);
      housing.position.y = 3.45;
      post.add(housing);

      const rMat = axis === 'ew' ? this.ewRedMat : this.nsRedMat;
      const yMat = axis === 'ew' ? this.ewYellowMat : this.nsYellowMat;
      const gMat = axis === 'ew' ? this.ewGreenMat : this.nsGreenMat;

      [
        [3.74, rMat],
        [3.45, yMat],
        [3.16, gMat],
      ].forEach(([ly, mat]) => {
        const light = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), mat as THREE.Material);
        light.position.set(axis === 'ew' ? -0.16 : 0, ly as number, axis === 'ns' ? -0.16 : 0);
        post.add(light);
      });
      this.group.add(post);
    };

    makePost(this.roadCenterX - 5.2, this.roadCenterZ - 5.2, 'ew');
    makePost(this.roadCenterX + 5.2, this.roadCenterZ + 5.2, 'ns');
  }

  private syncLightColors(): void {
    this.ewRedMat.color.set(this.phase === 'ns_green' || this.phase === 'ns_yellow' ? '#FF4E42' : '#4A1F1F');
    this.ewYellowMat.color.set(this.phase === 'ew_yellow' ? '#FFD447' : '#4A3F1A');
    this.ewGreenMat.color.set(this.phase === 'ew_green' ? '#39D97A' : '#1A4A2E');

    this.nsRedMat.color.set(this.phase === 'ew_green' || this.phase === 'ew_yellow' ? '#FF4E42' : '#4A1F1F');
    this.nsYellowMat.color.set(this.phase === 'ns_yellow' ? '#FFD447' : '#4A3F1A');
    this.nsGreenMat.color.set(this.phase === 'ns_green' ? '#39D97A' : '#1A4A2E');
  }

  private createCarMesh(colorHex: string): THREE.Group {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.72, 1.35),
      new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.45 })
    );
    body.position.y = 0.56;
    g.add(body);

    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.58, 1.18),
      new THREE.MeshStandardMaterial({ color: '#E8F0ED', roughness: 0.25 })
    );
    cabin.position.set(-0.1, 1.18, 0);
    g.add(cabin);

    const wheelGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.22, 8);
    wheelGeo.rotateX(Math.PI / 2);
    const wheelMat = new THREE.MeshStandardMaterial({ color: '#1E1A18', roughness: 0.9 });
    [
      [-0.85, 0.28, 0.68],
      [0.85, 0.28, 0.68],
      [-0.85, 0.28, -0.68],
      [0.85, 0.28, -0.68],
    ].forEach(([wx, wy, wz]) => {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(wx, wy, wz);
      g.add(w);
    });
    return g;
  }

  private spawnVehicles(): void {
    const colors = ['#C4663F', '#7A8B6F', '#D9A760', '#F3E9DC', '#5D6E73'];
    // 2 East-West vehicles
    for (let i = 0; i < 2; i++) {
      const dir: 1 | -1 = i === 0 ? 1 : -1;
      const laneOffset = dir === 1 ? 2.1 : -2.1;
      const mesh = this.createCarMesh(colors[i]);
      mesh.position.set(dir === 1 ? -18 : 26, 0, this.roadCenterZ + laneOffset);
      mesh.rotation.y = dir === 1 ? 0 : Math.PI;
      this.group.add(mesh);
      this.vehicles.push({ mesh, axis: 'ew', dir, speed: 6.5, baseSpeed: 6.5, laneOffset });
    }
    // 2 North-South vehicles
    for (let i = 0; i < 2; i++) {
      const dir: 1 | -1 = i === 0 ? 1 : -1;
      const laneOffset = dir === 1 ? -2.1 : 2.1;
      const mesh = this.createCarMesh(colors[i + 2]);
      mesh.position.set(this.roadCenterX + laneOffset, 0, this.roadCenterZ + (dir === 1 ? -18 : 18));
      mesh.rotation.y = dir === 1 ? -Math.PI / 2 : Math.PI / 2;
      this.group.add(mesh);
      this.vehicles.push({ mesh, axis: 'ns', dir, speed: 5.8, baseSpeed: 5.8, laneOffset });
    }
  }

  private spawnPedestrians(): void {
    const shirtColors = ['#C4663F', '#7A8B6F', '#CFA052', '#8E6244'];
    for (let i = 0; i < 4; i++) {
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
      const head = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.28, 0.28),
        new THREE.MeshStandardMaterial({ color: '#E1B491' })
      );
      head.position.y = 1.26;
      root.add(legL, legR, body, head);

      const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
      const zLine = ROOM_CONFIG.depth / 2 + (i < 2 ? 3.2 : 5.4);
      root.position.set(-14 + i * 8, 0, zLine);
      root.rotation.y = dir === 1 ? Math.PI / 2 : -Math.PI / 2;
      this.group.add(root);

      this.pedestrians.push({
        mesh: root,
        legL,
        legR,
        dir,
        speed: 1.1 + (i % 3) * 0.25,
        zLine,
        phase: i * 1.4,
      });
    }
  }

  public update(dt: number): void {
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

    // 2. Vehicles obeying stop lines
    const ewCanGo = this.phase === 'ew_green';
    const nsCanGo = this.phase === 'ns_green';

    for (const v of this.vehicles) {
      let shouldStop = false;
      if (v.axis === 'ew') {
        const stopLineX = v.dir === 1 ? this.roadCenterX - 7.8 : this.roadCenterX + 7.8;
        const distToLine = (stopLineX - v.mesh.position.x) * v.dir;
        if (!ewCanGo && distToLine > 0 && distToLine < 3.6) shouldStop = true;
      } else {
        const stopLineZ = v.dir === 1 ? this.roadCenterZ - 7.8 : this.roadCenterZ + 7.8;
        const distToLine = (stopLineZ - v.mesh.position.z) * v.dir;
        if (!nsCanGo && distToLine > 0 && distToLine < 3.6) shouldStop = true;
      }

      const targetSpeed = shouldStop ? 0 : v.baseSpeed;
      v.speed = THREE.MathUtils.lerp(v.speed, targetSpeed, Math.min(1, dt * 6));

      if (v.axis === 'ew') {
        v.mesh.position.x += v.dir * v.speed * dt;
        if (v.dir === 1 && v.mesh.position.x > 28) v.mesh.position.x = -24;
        if (v.dir === -1 && v.mesh.position.x < -24) v.mesh.position.x = 28;
      } else {
        v.mesh.position.z += v.dir * v.speed * dt;
        if (v.dir === 1 && v.mesh.position.z > this.roadCenterZ + 24) v.mesh.position.z = this.roadCenterZ - 24;
        if (v.dir === -1 && v.mesh.position.z < this.roadCenterZ - 24) v.mesh.position.z = this.roadCenterZ + 24;
      }
    }

    // 3. Sidewalk Pedestrians
    for (const p of this.pedestrians) {
      p.phase += dt * 7.2;
      p.mesh.position.x += p.dir * p.speed * dt;
      p.legL.rotation.x = Math.sin(p.phase) * 0.45;
      p.legR.rotation.x = -Math.sin(p.phase) * 0.45;
      if (p.dir === 1 && p.mesh.position.x > 16) p.mesh.position.x = -16;
      if (p.dir === -1 && p.mesh.position.x < -16) p.mesh.position.x = 16;
    }
  }
}
