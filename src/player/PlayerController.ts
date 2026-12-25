import * as THREE from 'three';
import { PLAYER_CONFIG, ROOM_CONFIG } from '../config/balance';
import type { Collider2D } from '../world/CafeRoom';

export interface PlayerInputState {
  moveX: number; // -1..1
  moveZ: number; // -1..1 (+1 = maju)
  lookDeltaX: number;
  lookDeltaY: number;
  sprint: boolean;
}

export class PlayerController {
  public readonly camera: THREE.PerspectiveCamera;
  public readonly position = new THREE.Vector3(0, PLAYER_CONFIG.eyeHeight, 2.75);
  public yaw = 0; // Menghadap ke -Z (arah kasir & meja bar)
  public pitch = -0.04;

  public headBobEnabled = true;
  public cameraSwayEnabled = true;
  public invertY = false;
  public sensitivity = 1.0;

  private readonly velocity = new THREE.Vector3();
  private bobTimer = 0;
  private currentRoll = 0;
  private keys = new Set<string>();
  private pointerLocked = false;
  private active = false;

  // Input sentuh dari MobileControls
  private touchMoveX = 0;
  private touchMoveZ = 0;
  private touchLookX = 0;
  private touchLookY = 0;
  private touchSprint = false;

  private readonly onKeyDownBound: (e: KeyboardEvent) => void;
  private readonly onKeyUpBound: (e: KeyboardEvent) => void;
  private readonly onMouseMoveBound: (e: MouseEvent) => void;
  private readonly onInteractKey: () => void;

  constructor(camera: THREE.PerspectiveCamera, onInteractKey: () => void) {
    this.camera = camera;
    this.onInteractKey = onInteractKey;

    this.onKeyDownBound = (e) => {
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'].includes(e.code)) {
        this.keys.add(e.code);
      }
      if (e.code === 'KeyE' && this.active && !e.repeat) {
        this.onInteractKey();
      }
    };
    this.onKeyUpBound = (e) => {
      this.keys.delete(e.code);
    };
    this.onMouseMoveBound = (e) => {
      if (!this.active || !this.pointerLocked) return;
      const sens = PLAYER_CONFIG.mouseSensitivity * this.sensitivity;
      const ySign = this.invertY ? 1 : -1;
      this.yaw -= e.movementX * sens;
      this.pitch = THREE.MathUtils.clamp(
        this.pitch + e.movementY * sens * ySign,
        -PLAYER_CONFIG.pitchLimit,
        PLAYER_CONFIG.pitchLimit
      );
    };

    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('mousemove', this.onMouseMoveBound);

    this.syncCamera(0, 0);
  }

  public setActive(active: boolean): void {
    this.active = active;
    if (!active) {
      this.keys.clear();
      this.velocity.set(0, 0, 0);
      this.touchMoveX = 0;
      this.touchMoveZ = 0;
      this.touchLookX = 0;
      this.touchLookY = 0;
    }
  }

  public setPointerLocked(locked: boolean): void {
    this.pointerLocked = locked;
  }

  public setTouchMove(x: number, z: number): void {
    this.touchMoveX = x;
    this.touchMoveZ = z;
  }

  public setTouchLook(x: number, y: number): void {
    this.touchLookX = x;
    this.touchLookY = y;
  }

  public setTouchSprint(sprint: boolean): void {
    this.touchSprint = sprint;
  }

  public update(dt: number, colliders: Collider2D[]): { speedRatio: number; sprinting: boolean } {
    if (!this.active) {
      return { speedRatio: 0, sprinting: false };
    }

    // Touch look stick (continuous angular velocity)
    if (Math.abs(this.touchLookX) > 0.01 || Math.abs(this.touchLookY) > 0.01) {
      const lookSpeed = PLAYER_CONFIG.touchLookSensitivity * this.sensitivity * dt;
      const ySign = this.invertY ? 1 : -1;
      this.yaw -= this.touchLookX * lookSpeed;
      this.pitch = THREE.MathUtils.clamp(
        this.pitch + this.touchLookY * lookSpeed * ySign,
        -PLAYER_CONFIG.pitchLimit,
        PLAYER_CONFIG.pitchLimit
      );
    }

    // Gather keyboard + touch movement
    let moveX = this.touchMoveX;
    let moveZ = this.touchMoveZ;

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;

    const inputLen = Math.hypot(moveX, moveZ);
    if (inputLen > 1) {
      moveX /= inputLen;
      moveZ /= inputLen;
    }

    const sprinting =
      this.touchSprint || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const maxSpeed = sprinting ? PLAYER_CONFIG.sprintSpeed : PLAYER_CONFIG.walkSpeed;

    // Basis arah sesuai yaw kamera
    const forwardX = -Math.sin(this.yaw);
    const forwardZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    const targetVx = (forwardX * moveZ + rightX * moveX) * maxSpeed;
    const targetVz = (forwardZ * moveZ + rightZ * moveX) * maxSpeed;

    const hasInput = inputLen > 0.04;
    const rate = hasInput ? PLAYER_CONFIG.accel : PLAYER_CONFIG.decel;
    const alpha = 1 - Math.exp(-rate * dt);

    this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, targetVx, alpha);
    this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, targetVz, alpha);

    // Move & resolve collisions smoothly along X and Z
    this.position.x += this.velocity.x * dt;
    this.resolveCollisions(colliders);
    this.position.z += this.velocity.z * dt;
    this.resolveCollisions(colliders);

    const speed = Math.hypot(this.velocity.x, this.velocity.z);
    const speedRatio = Math.min(1, speed / PLAYER_CONFIG.walkSpeed);

    // Head bob & camera sway
    let bobY = 0;
    if (this.headBobEnabled && speedRatio > 0.08) {
      this.bobTimer += dt * PLAYER_CONFIG.headBobFrequency * (sprinting ? 1.26 : 1.0);
      const amp = sprinting ? PLAYER_CONFIG.headBobAmpSprint : PLAYER_CONFIG.headBobAmpWalk;
      bobY = Math.sin(this.bobTimer) * amp * speedRatio;
    } else {
      this.bobTimer = 0;
    }

    const targetRoll = this.cameraSwayEnabled ? -moveX * PLAYER_CONFIG.cameraSwayRoll * speedRatio : 0;
    this.currentRoll = THREE.MathUtils.lerp(this.currentRoll, targetRoll, 1 - Math.exp(-10 * dt));

    this.syncCamera(bobY, this.currentRoll);
    return { speedRatio, sprinting };
  }

  private resolveCollisions(colliders: Collider2D[]): void {
    const r = PLAYER_CONFIG.radius;
    const minRoomX = -ROOM_CONFIG.width / 2 + r;
    const maxRoomX = ROOM_CONFIG.width / 2 - r;
    const minRoomZ = -ROOM_CONFIG.depth / 2 + r;
    // Izinkan melangkah sedikit keluar pintu jika terbuka, batasi di trotoar
    const maxRoomZ = ROOM_CONFIG.depth / 2 + 2.8;

    this.position.x = THREE.MathUtils.clamp(this.position.x, minRoomX, maxRoomX);
    this.position.z = THREE.MathUtils.clamp(this.position.z, minRoomZ, maxRoomZ);

    // Batas dinding depan kiri/kanan selain celah pintu (-0.62..+0.62)
    const frontWallZ = ROOM_CONFIG.depth / 2;
    if (this.position.z > frontWallZ - r && this.position.z < frontWallZ + 0.25 + r) {
      if (this.position.x < -0.62 + r || this.position.x > 0.62 - r) {
        if (this.position.z < frontWallZ + 0.1) {
          this.position.z = frontWallZ - r;
        } else {
          this.position.z = frontWallZ + 0.25 + r;
        }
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
          // Pusat pemain tepat di dalam AABB -> dorong ke sisi terdekat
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

  private syncCamera(bobY: number, roll: number): void {
    this.camera.position.set(this.position.x, this.position.y + bobY, this.position.z);
    this.camera.rotation.set(this.pitch, this.yaw, roll, 'YXZ');
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('mousemove', this.onMouseMoveBound);
  }
}
