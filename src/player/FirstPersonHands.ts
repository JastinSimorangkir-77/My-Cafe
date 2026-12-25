import * as THREE from 'three';
import { PALETTE } from '../config/balance';
import type { HeldItemType } from '../interaction/Interactable';

/**
 * Tangan first-person low-poly bergaya barista dengan animasi idle breathing,
 * ayunan langkah, anticipation, dan follow-through saat berinteraksi.
 */
export class FirstPersonHands {
  public readonly group = new THREE.Group();

  private readonly leftHand = new THREE.Group();
  private readonly rightHand = new THREE.Group();
  private readonly heldCupEmpty: THREE.Group;
  private readonly heldCupCoffee: THREE.Group;
  private readonly heldCupDirty: THREE.Group;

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

    this.heldCupEmpty = this.makeCup('cup_empty');
    this.heldCupCoffee = this.makeCup('cup_coffee');
    this.heldCupDirty = this.makeCup('cup_dirty');

    [this.heldCupEmpty, this.heldCupCoffee, this.heldCupDirty].forEach((cup) => {
      cup.position.set(-0.02, 0.06, -0.07);
      cup.visible = false;
      this.rightHand.add(cup);
    });
  }

  private makeCup(type: HeldItemType): THREE.Group {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.032, 0.095, 10),
      new THREE.MeshStandardMaterial({
        color: type === 'cup_dirty' ? '#9B8977' : PALETTE.ceramic,
        roughness: 0.42,
      })
    );
    g.add(body);

    const sleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.039, 0.035, 0.038, 10),
      new THREE.MeshStandardMaterial({ color: PALETTE.terracotta, roughness: 0.78 })
    );
    sleeve.position.y = -0.005;
    g.add(sleeve);

    if (type === 'cup_coffee') {
      const coffee = new THREE.Mesh(
        new THREE.CylinderGeometry(0.038, 0.038, 0.01, 10),
        new THREE.MeshStandardMaterial({ color: PALETTE.espresso, roughness: 0.18 })
      );
      coffee.position.y = 0.044;
      g.add(coffee);
    }
    return g;
  }

  public setHolding(item: HeldItemType): void {
    this.currentHolding = item;
    this.heldCupEmpty.visible = item === 'cup_empty';
    this.heldCupCoffee.visible = item === 'cup_coffee';
    this.heldCupDirty.visible = item === 'cup_dirty';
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

    // Animasi anticipation -> reach -> follow-through
    let reachZ = 0;
    let reachY = 0;
    let reachPitch = 0;

    if (this.actionTimer > 0) {
      this.actionTimer = Math.max(0, this.actionTimer - dt);
      const p = 1 - this.actionTimer / this.actionDuration;
      if (p < 0.28) {
        const a = p / 0.28;
        reachZ = a * 0.055; // anticipation tarik mundur
        reachY = -a * 0.02;
        reachPitch = a * 0.18;
      } else if (p < 0.62) {
        const b = (p - 0.28) / 0.34;
        const ease = 1 - Math.pow(1 - b, 3);
        reachZ = THREE.MathUtils.lerp(0.055, -0.14, ease); // dorong ke depan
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
