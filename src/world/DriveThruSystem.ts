import * as THREE from 'three';
import { DRIVE_THRU_CONFIG, ECONOMY_CONFIG, PALETTE, RECIPES, type DrinkId } from '../config/balance';
import type { Interactable, InteractContext } from '../interaction/Interactable';

interface DriveThruCar {
  id: string;
  drink: DrinkId;
  mesh: THREE.Group;
  body: THREE.Mesh;
  wheels: THREE.Mesh[];
  t: number; // 0..1 along spline
  targetT: number;
  patienceLeft: number;
  patienceMax: number;
  ordered: boolean;
  served: boolean;
  badgeCanvas: HTMLCanvasElement;
  badgeCtx: CanvasRenderingContext2D;
  badgeTex: THREE.CanvasTexture;
  badgeSprite: THREE.Sprite;
  badgeTimer: number;
}

export interface DriveThruCallbacks {
  onUnlockAttempt: () => boolean;
  onOrderServed: (drink: DrinkId, price: number, tip: number) => void;
  onCarTimeout: () => void;
  onShowToast: (msg: string) => void;
}

/**
 * Sistem Drive-Thru Fase 6:
 * - Unlock Lv 8, biaya $2.500
 * - Jendela layanan geser (spring easing), headset pesanan, menu board
 * - Antrean maks 4 mobil mengikuti CatmullRomCurve3 spline path
 * - Roda berputar + suspensi mobil halus + bar kesabaran diegetik (tanpa berkedip)
 */
export class DriveThruSystem {
  public readonly group = new THREE.Group();
  public readonly interactables: Interactable[] = [];

  private unlocked = false;
  private readonly callbacks: DriveThruCallbacks;
  private readonly path: THREE.CatmullRomCurve3;
  private readonly cars: DriveThruCar[] = [];
  private spawnTimer = 6.0;
  private seq = 1;
  private animTime = 0;

  private readonly windowGlass: THREE.Mesh;
  private windowSlide = 0;
  private windowTarget = 0;
  private readonly boothGroup = new THREE.Group();

  constructor(callbacks: DriveThruCallbacks) {
    this.callbacks = callbacks;

    this.path = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-7.6, 0, -14),
      new THREE.Vector3(-7.6, 0, -5),
      new THREE.Vector3(-7.6, 0, 1.2), // jendela layanan
      new THREE.Vector3(-7.6, 0, 7.5),
      new THREE.Vector3(-7.6, 0, 14),
    ]);

    // Jendela layanan & booth di sisi barat kafe
    this.boothGroup.position.set(-5.15, 0, 1.2);
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 2.2, 2.1),
      new THREE.MeshStandardMaterial({ color: PALETTE.coffeeDark, roughness: 0.6 })
    );
    frame.position.y = 1.1;
    this.boothGroup.add(frame);

    this.windowGlass = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 1.0, 1.5),
      new THREE.MeshStandardMaterial({
        color: '#D8E3DF',
        transparent: true,
        opacity: 0.35,
        roughness: 0.1,
      })
    );
    this.windowGlass.position.set(-0.08, 1.35, 0);
    this.boothGroup.add(this.windowGlass);

    // Headset & Menu Board
    const menuPost = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 2.1, 1.2),
      new THREE.MeshStandardMaterial({ color: PALETTE.terracotta, roughness: 0.55 })
    );
    menuPost.position.set(-4.35, 1.05, -4.6);
    this.boothGroup.add(menuPost);

    const menuGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95, 1.15),
      new THREE.MeshStandardMaterial({
        color: '#FFF2DC',
        emissive: '#FFC97A',
        emissiveIntensity: 0.55,
      })
    );
    menuGlow.rotation.y = Math.PI / 2;
    menuGlow.position.set(-4.24, 1.35, -4.6);
    this.boothGroup.add(menuGlow);

    this.boothGroup.visible = false;
    this.group.add(this.boothGroup);

    // Papan kunci/unlock drive-thru di dinding luar barat
    const unlockSign = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 1.3, 1.4),
      new THREE.MeshStandardMaterial({ color: PALETTE.sage, roughness: 0.6 })
    );
    unlockSign.position.set(-5.25, 1.5, 1.2);
    this.group.add(unlockSign);

    this.interactables.push({
      id: 'drive-thru-station',
      label: 'Drive-Thru',
      object: unlockSign,
      getVerb: () => (this.unlocked ? 'Sajikan' : 'Sentuh'),
      interact: (ctx) => this.handleInteract(ctx),
    });
  }

  public isUnlocked(): boolean {
    return this.unlocked;
  }

  public setUnlocked(unlocked: boolean): void {
    this.unlocked = unlocked;
    this.boothGroup.visible = unlocked;
  }

  private handleInteract(ctx: InteractContext): void {
    if (!this.unlocked) {
      const ok = this.callbacks.onUnlockAttempt();
      if (ok) {
        this.setUnlocked(true);
        ctx.playHandAction();
        ctx.triggerHaptic(28);
      } else {
        this.callbacks.onShowToast(
          `Drive-Thru terbuka di Lv ${ECONOMY_CONFIG.driveThruUnlockLevel} ($${ECONOMY_CONFIG.driveThruUnlockCost}).`
        );
      }
      return;
    }

    const frontCar = this.cars.find((c) => !c.served && c.t >= 0.42 && c.t <= 0.62);
    if (!frontCar) {
      ctx.showToast('Belum ada mobil di jendela Drive-Thru.');
      return;
    }

    const isEsp = ctx.holding === 'cup_takeaway_espresso';
    const isAme = ctx.holding === 'cup_takeaway_americano';
    const match =
      (frontCar.drink === 'espresso' && isEsp) || (frontCar.drink === 'americano' && isAme);

    if (!match) {
      const want = frontCar.drink === 'espresso' ? 'Espresso' : 'Americano';
      ctx.showToast(`Pesanan Drive-Thru: ${want} (Gelas Takeaway).`);
      return;
    }

    frontCar.served = true;
    frontCar.badgeSprite.visible = false;
    this.windowTarget = 1;
    ctx.setHolding('none', null);
    ctx.playHandAction();
    ctx.triggerHaptic(24);
    const price = Math.round(RECIPES[frontCar.drink].price * DRIVE_THRU_CONFIG.priceMultiplier);
    const tip = frontCar.patienceLeft / frontCar.patienceMax > 0.5 ? 2.5 : 1.0;
    this.callbacks.onOrderServed(frontCar.drink, price, tip);
  }

  private spawnCar(): void {
    if (this.cars.length >= DRIVE_THRU_CONFIG.maxQueue) return;

    const colors = ['#C4663F', '#5F7462', '#C9A25B', '#D9D0C3'];
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({
      color: colors[Math.floor(Math.random() * colors.length)],
      roughness: 0.38,
      metalness: 0.25,
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.68, 2.75), bodyMat);
    body.position.y = 0.56;
    g.add(body);

    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.24, 0.52, 1.45),
      new THREE.MeshStandardMaterial({ color: '#2B3A42', roughness: 0.16, metalness: 0.55 })
    );
    cabin.position.set(0, 1.12, -0.1);
    body.add(cabin);

    const wheelGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.22, 8);
    wheelGeo.rotateZ(Math.PI / 2);
    const wheelMat = new THREE.MeshStandardMaterial({ color: '#1E1A18', roughness: 0.9 });
    const wheels: THREE.Mesh[] = [];
    [
      [-0.72, 0.28, 0.88],
      [0.72, 0.28, 0.88],
      [-0.72, 0.28, -0.88],
      [0.72, 0.28, -0.88],
    ].forEach(([wx, wy, wz]) => {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(wx, wy, wz);
      g.add(w);
      wheels.push(w);
    });

    const badgeCanvas = document.createElement('canvas');
    badgeCanvas.width = 160;
    badgeCanvas.height = 54;
    const badgeCtx = badgeCanvas.getContext('2d')!;
    const badgeTex = new THREE.CanvasTexture(badgeCanvas);
    badgeTex.colorSpace = THREE.SRGBColorSpace;
    const badgeSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: badgeTex, transparent: true, depthTest: false })
    );
    badgeSprite.position.set(0, 2.1, 0);
    badgeSprite.scale.set(1.1, 0.36, 1);
    g.add(badgeSprite);

    this.group.add(g);
    const drink: DrinkId = Math.random() < 0.5 ? 'espresso' : 'americano';
    this.cars.push({
      id: `DT-${this.seq++}`,
      drink,
      mesh: g,
      body,
      wheels,
      t: 0,
      targetT: 0.5,
      patienceLeft: DRIVE_THRU_CONFIG.patienceSec,
      patienceMax: DRIVE_THRU_CONFIG.patienceSec,
      ordered: true,
      served: false,
      badgeCanvas,
      badgeCtx,
      badgeTex,
      badgeSprite,
      badgeTimer: 0,
    });
  }

  public update(dt: number, cafeOpen: boolean): void {
    this.animTime += dt;
    // Slide jendela drive-thru halus
    this.windowSlide = THREE.MathUtils.lerp(this.windowSlide, this.windowTarget, Math.min(1, dt * 7));
    this.windowGlass.position.z = this.windowSlide * 0.85;
    if (this.windowTarget > 0 && !this.cars.some((c) => !c.served && c.t > 0.45)) {
      this.windowTarget = 0;
    }

    if (!this.unlocked) return;

    if (cafeOpen) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnCar();
        this.spawnTimer = DRIVE_THRU_CONFIG.spawnIntervalSec;
      }
    }

    let unservedIdx = 0;
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i];
      if (!c.served) {
        c.targetT = Math.max(0.1, 0.5 - unservedIdx * 0.16);
        unservedIdx += 1;
      } else {
        c.targetT = 1.05;
      }

      const prevT = c.t;
      if (c.t < c.targetT) {
        c.t = Math.min(c.targetT, c.t + dt * (c.served ? 0.16 : 0.09));
      }
      const movingSpeed = (c.t - prevT) / Math.max(0.001, dt);

      const pos = this.path.getPointAt(Math.min(1, c.t));
      const tan = this.path.getTangentAt(Math.min(1, c.t));
      c.mesh.position.copy(pos);
      c.mesh.rotation.y = Math.atan2(tan.x, tan.z);

      // Roda berputar & suspensi halus
      c.wheels.forEach((w) => (w.rotation.x += movingSpeed * dt * 18));
      c.body.position.y = 0.56 + Math.sin(this.animTime * (movingSpeed > 0.01 ? 14 : 3)) * 0.012;

      // Patience bar sprite
      if (!c.served && c.t >= 0.44) {
        c.patienceLeft -= dt;
        c.badgeTimer -= dt;
        if (c.badgeTimer <= 0) {
          const ratio = Math.max(0, c.patienceLeft / c.patienceMax);
          const ctx = c.badgeCtx;
          ctx.clearRect(0, 0, 160, 54);
          ctx.fillStyle = '#2B1D16';
          ctx.fillRect(4, 4, 152, 46);
          ctx.strokeStyle = '#F3E9DC';
          ctx.lineWidth = 3;
          ctx.strokeRect(4, 4, 152, 46);
          ctx.fillStyle = '#F3E9DC';
          ctx.font = 'bold 15px "Segoe UI", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(c.drink === 'espresso' ? 'DT: Espresso' : 'DT: Americano', 80, 24);
          ctx.fillStyle = '#4A382E';
          ctx.fillRect(14, 32, 132, 10);
          ctx.fillStyle = ratio > 0.5 ? '#7A8B6F' : ratio > 0.2 ? '#CFA052' : '#C4663F';
          ctx.fillRect(14, 32, Math.max(2, 132 * ratio), 10);
          c.badgeTex.needsUpdate = true;
          c.badgeTimer = 0.3;
        }
        if (c.patienceLeft <= 0) {
          c.served = true;
          c.badgeSprite.visible = false;
          this.callbacks.onCarTimeout();
        }
      }

      if (c.t >= 1.0) {
        this.group.remove(c.mesh);
        this.cars.splice(i, 1);
      }
    }
  }
}
