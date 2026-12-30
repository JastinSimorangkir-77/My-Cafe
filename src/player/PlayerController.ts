import * as THREE from 'three';
import { PLAYER_CONFIG, ROOM_CONFIG } from '../config/balance';
import type { MovementInput } from '../input/InputManager';
import type { Collider2D } from '../world/CafeRoom';

export class PlayerController {
  public readonly camera: THREE.PerspectiveCamera;
  public readonly position = new THREE.Vector3(0, PLAYER_CONFIG.eyeHeight, 2.75);
  public yaw = 0; // Menghadap ke -Z (arah kasir & meja bar)
  public pitch = -0.04;

  public headBobEnabled = true;
  public cameraSwayEnabled = true;
  public microShakeEnabled = true;
  public invertY = false;
  public sensitivity = 1.0;

  /** Opsional: dipanggil tiap langkah kaki sinkron dengan head bob */
  public onFootstep: ((sprinting: boolean) => void) | null = null;

  private readonly velocity = new THREE.Vector3();
  private bobTimer = 0;
  private lastBobSin = 0;
  private currentRoll = 0;
  private prevYaw = 0;
  private shakeTimer = 0;
  private shakeIntensity = 0;
  private verticalVelocity = 0;
  private jumpOffset = 0;
  private seated = false;
  private seatTargetY: number = PLAYER_CONFIG.eyeHeight;
  private active = false;

  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera;
    this.syncCamera(0, 0, 0, 0);
  }

  public jump(): void {
    if (this.seated) {
      this.setSeated(false);
      return;
    }
    if (!this.active || this.jumpOffset > 0.02) return;
    this.verticalVelocity = 4.6;
  }

  public setSeated(seated: boolean, seatPos?: THREE.Vector3): void {
    this.seated = seated;
    if (seated && seatPos) {
      this.position.x = seatPos.x;
      this.position.z = seatPos.z;
      this.seatTargetY = 1.08;
      this.jumpOffset = 0;
      this.verticalVelocity = 0;
      this.velocity.set(0, 0, 0);
    } else {
      this.seatTargetY = PLAYER_CONFIG.eyeHeight;
    }
  }

  public isSeated(): boolean {
    return this.seated;
  }

  public triggerMicroShake(intensity = 0.014, duration = 0.32): void {
    if (!this.microShakeEnabled) return;
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  public setActive(active: boolean): void {
    this.active = active;
    if (!active) {
      this.velocity.set(0, 0, 0);
    }
  }

  public applyMouseLook(deltaX: number, deltaY: number): void {
    if (!this.active) return;
    const sens = PLAYER_CONFIG.mouseSensitivity * this.sensitivity;
    const ySign = this.invertY ? 1 : -1;
    this.yaw -= deltaX * sens;
    this.pitch = THREE.MathUtils.clamp(
      this.pitch + deltaY * sens * ySign,
      -PLAYER_CONFIG.pitchLimit,
      PLAYER_CONFIG.pitchLimit
    );
  }

  public update(
    dt: number,
    input: MovementInput,
    colliders: Collider2D[]
  ): { speedRatio: number; sprinting: boolean } {
    if (!this.active) {
      return { speedRatio: 0, sprinting: false };
    }

    // Touch look stick (kecepatan sudut berkelanjutan)
    if (Math.abs(input.touchLookX) > 0.01 || Math.abs(input.touchLookY) > 0.01) {
      const lookSpeed = PLAYER_CONFIG.touchLookSensitivity * this.sensitivity * dt;
      const ySign = this.invertY ? 1 : -1;
      this.yaw -= input.touchLookX * lookSpeed;
      this.pitch = THREE.MathUtils.clamp(
        this.pitch + input.touchLookY * lookSpeed * ySign,
        -PLAYER_CONFIG.pitchLimit,
        PLAYER_CONFIG.pitchLimit
      );
    }

    // Update tinggi duduk & fisika lompat halus
    this.position.y = THREE.MathUtils.lerp(this.position.y, this.seatTargetY, Math.min(1, dt * 8));
    if (!this.seated && (this.jumpOffset > 0 || this.verticalVelocity > 0)) {
      this.verticalVelocity -= 13.5 * dt;
      this.jumpOffset += this.verticalVelocity * dt;
      if (this.jumpOffset <= 0) {
        this.jumpOffset = 0;
        this.verticalVelocity = 0;
      }
    }

    if (this.seated) {
      this.syncCamera(0, 0, 0, 0);
      return { speedRatio: 0, sprinting: false };
    }

    const { moveX, moveZ, sprint } = input;
    const inputLen = Math.hypot(moveX, moveZ);
    const maxSpeed = sprint ? PLAYER_CONFIG.sprintSpeed : PLAYER_CONFIG.walkSpeed;

    // Basis arah sesuai yaw kamera
    const forwardX = -Math.sin(this.yaw);
    const forwardZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    const targetVx = (forwardX * moveZ + rightX * moveX) * maxSpeed;
    const targetVz = (forwardZ * moveZ + rightZ * moveX) * maxSpeed;

    const rate = inputLen > 0.04 ? PLAYER_CONFIG.accel : PLAYER_CONFIG.decel;
    const alpha = 1 - Math.exp(-rate * dt);

    this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, targetVx, alpha);
    this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, targetVz, alpha);

    // Gerak + collision sliding mulus pada sumbu X lalu Z
    this.position.x += this.velocity.x * dt;
    this.resolveCollisions(colliders);
    this.position.z += this.velocity.z * dt;
    this.resolveCollisions(colliders);

    const speed = Math.hypot(this.velocity.x, this.velocity.z);
    const speedRatio = Math.min(1, speed / PLAYER_CONFIG.walkSpeed);

    // Head bob, footstep sync & camera sway/banking halus
    let bobY = 0;
    if (speedRatio > 0.08) {
      this.bobTimer += dt * PLAYER_CONFIG.headBobFrequency * (sprint ? 1.26 : 1.0);
      const curSin = Math.sin(this.bobTimer);
      // Picu langkah saat melewati titik terendah siklus bob
      if (this.lastBobSin > -0.85 && curSin <= -0.85 && this.onFootstep) {
        this.onFootstep(sprint);
      }
      this.lastBobSin = curSin;
      if (this.headBobEnabled) {
        const amp = sprint ? PLAYER_CONFIG.headBobAmpSprint : PLAYER_CONFIG.headBobAmpWalk;
        bobY = curSin * amp * speedRatio;
      }
    } else {
      this.bobTimer = 0;
      this.lastBobSin = 0;
    }

    // Banking ringan saat strafe atau berbelok cepat
    let yawDelta = this.yaw - this.prevYaw;
    while (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
    while (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
    this.prevYaw = this.yaw;
    const turnLean = THREE.MathUtils.clamp(yawDelta * 1.4, -0.02, 0.02);

    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      const decay = this.shakeTimer > 0 ? this.shakeIntensity * Math.min(1, this.shakeTimer * 4) : 0;
      shakeX = (Math.random() - 0.5) * 2 * decay;
      shakeY = (Math.random() - 0.5) * 2 * decay;
      if (this.shakeTimer <= 0) this.shakeIntensity = 0;
    }

    const targetRoll = this.cameraSwayEnabled
      ? -moveX * PLAYER_CONFIG.cameraSwayRoll * speedRatio + turnLean
      : 0;
    this.currentRoll = THREE.MathUtils.lerp(this.currentRoll, targetRoll, 1 - Math.exp(-10 * dt));

    this.syncCamera(bobY, this.currentRoll, shakeX, shakeY);
    return { speedRatio, sprinting: sprint };
  }

  private resolveCollisions(colliders: Collider2D[]): void {
    const r = PLAYER_CONFIG.radius;
    const frontWallZ = ROOM_CONFIG.depth / 2;
    const backWallZ = -ROOM_CONFIG.depth / 2;
    const halfRoomW = ROOM_CONFIG.width / 2;
    const doorHalfW = 0.62;
    const wallOuterZ = frontWallZ + 0.24;

    // Cek apakah pemain berada di dalam ruang kafe
    if (this.position.z < frontWallZ + 0.04) {
      // Di dalam kafe: batasi dinding kiri, kanan, dan belakang
      this.position.x = THREE.MathUtils.clamp(this.position.x, -halfRoomW + r, halfRoomW - r);
      this.position.z = Math.max(this.position.z, backWallZ + r);
    } else {
      // Di luar kafe: izinkan free-roam luas ke trotoar, taman, & sekitar perempatan
      this.position.x = THREE.MathUtils.clamp(this.position.x, -34.0, 38.0);
      this.position.z = Math.min(this.position.z, frontWallZ + 38.0);
    }

    // Dinding depan kiri/kanan: hanya menghalangi di luar celah pintu (-0.62..+0.62).
    // Melalui celah pintu, pemain bebas keluar MAUPUN masuk kembali ke dalam kafe!
    const inDoorGap = this.position.x > -doorHalfW + r && this.position.x < doorHalfW - r;
    if (!inDoorGap && this.position.z > frontWallZ - r && this.position.z < wallOuterZ + r) {
      if (this.position.z < frontWallZ + 0.12) {
        this.position.z = frontWallZ - r;
      } else {
        this.position.z = wallOuterZ + r;
      }
    }

    for (const box of colliders) {
      const closestX = THREE.MathUtils.clamp(this.position.x, box.minX, box.maxX);
      const closestZ = THREE.MathUtils.clamp(this.position.z, box.minZ, box.maxZ);
      const dx = this.position.x - closestX;
      const dz = this.position.z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < r * r) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = r - dist;
          this.position.x += (dx / dist) * push;
          this.position.z += (dz / dist) * push;
        } else {
          const left = Math.abs(this.position.x - box.minX);
          const right = Math.abs(box.maxX - this.position.x);
          const top = Math.abs(this.position.z - box.minZ);
          const bottom = Math.abs(box.maxZ - this.position.z);
          const minPen = Math.min(left, right, top, bottom);
          if (minPen === left) this.position.x = box.minX - r;
          else if (minPen === right) this.position.x = box.maxX + r;
          else if (minPen === top) this.position.z = box.minZ - r;
          else this.position.z = box.maxZ + r;
        }
      }
    }
  }

  private syncCamera(bobY: number, roll: number, shakeX: number, shakeY: number): void {
    this.camera.position.set(
      this.position.x + shakeX,
      this.position.y + this.jumpOffset + bobY + shakeY,
      this.position.z
    );
    this.camera.rotation.set(this.pitch, this.yaw, roll, 'YXZ');
  }
}
