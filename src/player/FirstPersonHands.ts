import * as THREE from 'three';
import { PALETTE } from '../config/balance';
import type { HeldItemType } from '../interaction/Interactable';

/**
 * Tangan first-person low-poly bergaya barista dengan animasi idle breathing,
 * ayunan langkah, anticipation, action, dan follow-through saat mengambil/menggiling/menyeduh.
 */
export class FirstPersonHands {
  public readonly group = new THREE.Group();

  private readonly leftHand = new THREE.Group();
  private readonly rightHand = new THREE.Group();

  private readonly cupGroup = new THREE.Group();
  private readonly cupBody: THREE.Mesh;
  private readonly cupSleeve: THREE.Mesh;
  private readonly cupLiquid: THREE.Mesh;
  private readonly croissantGroup = new THREE.Group();

  private bobTime = 0;
  private actionTimer = 0;
  private readonly actionDuration = 0.38;
  private currentHolding: HeldItemType = 'none';

  constructor() {
    const skinMat = new THREE.MeshStandardMaterial({ color: '#D9A782', roughness: 0.72 });
    const sleeveMat = new THREE.MeshStandardMaterial({ color: PALETTE.terracotta, roughness: 0.8 });

    const buildArm = (isRight: boolean): THREE.Group => {
      const arm = new THREE.Group();
      const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.08, 0.3), sleeveMat);
      forearm.position.set(0, 0, 0.14);
      arm.add(forearm);

      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.064, 0.1), skinMat);
      palm.position.set(0, 0.005, -0.04);
      arm.add(palm);

      const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.032, 0.05), skinMat);
      thumb.position.set(isRight ? -0.045 : 0.045, 0.02, -0.02);
      arm.add(thumb);
      return arm;
    };

    this.leftHand.add(buildArm(false));
    this.leftHand.position.set(-0.28, -0.27, -0.42);
    this.leftHand.rotation.set(0.16, 0.24, 0.08);
    this.group.add(this.leftHand);

    this.rightHand.add(buildArm(true));
    this.rightHand.position.set(0.28, -0.26, -0.42);
    this.rightHand.rotation.set(0.18, -0.22, -0.08);
    this.group.add(this.rightHand);

    this.cupBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.032, 0.098, 10),
      new THREE.MeshStandardMaterial({ color: PALETTE.ceramic, roughness: 0.42 })
    );
    this.cupGroup.add(this.cupBody);

    this.cupSleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.039, 0.035, 0.038, 10),
      new THREE.MeshStandardMaterial({ color: PALETTE.terracotta, roughness: 0.78 })
    );
    this.cupSleeve.position.y = -0.006;
    this.cupGroup.add(this.cupSleeve);

    this.cupLiquid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.037, 0.037, 0.012, 10),
      new THREE.MeshStandardMaterial({ color: PALETTE.espresso, roughness: 0.22 })
    );
    this.cupLiquid.position.y = 0.044;
    this.cupGroup.add(this.cupLiquid);

    this.cupGroup.position.set(-0.02, 0.06, -0.07);
    this.cupGroup.visible = false;
    this.rightHand.add(this.cupGroup);

    // Croissant hangat di piring kecil kertas
    const plate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.058, 0.008, 12),
      new THREE.MeshStandardMaterial({ color: PALETTE.cream, roughness: 0.7 })
    );
    this.croissantGroup.add(plate);
    const pastry = new THREE.Mesh(
      new THREE.TorusGeometry(0.036, 0.019, 7, 10, Math.PI * 1.25),
      new THREE.MeshStandardMaterial({ color: '#D99B52', roughness: 0.68 })
    );
    pastry.rotation.x = Math.PI / 2;
    pastry.position.y = 0.018;
    this.croissantGroup.add(pastry);
    this.croissantGroup.position.set(-0.02, 0.045, -0.075);
    this.croissantGroup.visible = false;
    this.rightHand.add(this.croissantGroup);
  }

  public setHolding(item: HeldItemType): void {
    this.currentHolding = item;
    if (item === 'none') {
      this.cupGroup.visible = false;
      this.croissantGroup.visible = false;
      return;
    }

    if (item === 'croissant') {
      this.cupGroup.visible = false;
      this.croissantGroup.visible = true;
      return;
    }

    this.croissantGroup.visible = false;
    this.cupGroup.visible = true;
    const isTakeaway = item.startsWith('cup_takeaway_');
    const bodyMat = this.cupBody.material as THREE.MeshStandardMaterial;
    const sleeveMat = this.cupSleeve.material as THREE.MeshStandardMaterial;
    const liqMat = this.cupLiquid.material as THREE.MeshStandardMaterial;

    bodyMat.color.set(item === 'cup_dirty' ? '#9C8B7A' : isTakeaway ? '#EDE4D7' : '#F8F2EA');
    this.cupSleeve.visible = isTakeaway;
    sleeveMat.color.set(PALETTE.terracotta);

    if (item.endsWith('_empty')) {
      this.cupLiquid.visible = false;
    } else if (item.endsWith('_ground')) {
      this.cupLiquid.visible = true;
      liqMat.color.set('#3E2618');
      this.cupLiquid.position.y = 0.012;
    } else if (item.endsWith('_espresso')) {
      this.cupLiquid.visible = true;
      liqMat.color.set(PALETTE.crema);
      this.cupLiquid.position.y = 0.032;
    } else if (item.endsWith('_americano')) {
      this.cupLiquid.visible = true;
      liqMat.color.set(PALETTE.espresso);
      this.cupLiquid.position.y = 0.045;
    } else if (item === 'cup_dirty') {
      this.cupLiquid.visible = true;
      liqMat.color.set('#5C4332');
      this.cupLiquid.position.y = 0.008;
    }
  }

  public triggerAction(): void {
    this.actionTimer = this.actionDuration;
  }

  public update(dt: number, moveSpeedRatio: number, isSprinting: boolean): void {
    const freq = isSprinting ? 11.2 : 7.4;
    this.bobTime += dt * (moveSpeedRatio > 0.05 ? freq : 1.7);

    const bobAmp = moveSpeedRatio > 0.05 ? 0.018 * moveSpeedRatio : 0.005;
    const breathY = Math.sin(this.bobTime) * bobAmp;
    const swayX = Math.cos(this.bobTime * 0.5) * bobAmp * 0.75;

    let reachZ = 0;
    let reachY = 0;
    let reachPitch = 0;

    if (this.actionTimer > 0) {
      this.actionTimer = Math.max(0, this.actionTimer - dt);
      const p = 1 - this.actionTimer / this.actionDuration;
      if (p < 0.28) {
        const a = p / 0.28;
        reachZ = a * 0.055;
        reachY = -a * 0.02;
        reachPitch = a * 0.18;
      } else if (p < 0.62) {
        const b = (p - 0.28) / 0.34;
        const ease = 1 - Math.pow(1 - b, 3);
        reachZ = THREE.MathUtils.lerp(0.055, -0.14, ease);
        reachY = THREE.MathUtils.lerp(-0.02, 0.06, ease);
        reachPitch = THREE.MathUtils.lerp(0.18, -0.22, ease);
      } else {
        const c = (p - 0.62) / 0.38;
        const spring = Math.sin(c * Math.PI * 0.5);
        reachZ = THREE.MathUtils.lerp(-0.14, 0, spring);
        reachY = THREE.MathUtils.lerp(0.06, 0, spring);
        reachPitch = THREE.MathUtils.lerp(-0.22, 0, spring);
      }
    }

    const holdingLift = this.currentHolding !== 'none' ? 0.035 : 0;

    this.leftHand.position.set(-0.28 + swayX, -0.27 + breathY, -0.42);
    this.rightHand.position.set(0.28 + swayX, -0.26 - breathY * 0.8 + holdingLift + reachY, -0.42 + reachZ);
    this.rightHand.rotation.set(0.18 + reachPitch, -0.22, -0.08);
  }
}
