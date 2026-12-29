export interface MovementInput {
  moveX: number; // -1 (kiri) .. +1 (kanan)
  moveZ: number; // -1 (mundur) .. +1 (maju)
  sprint: boolean;
  touchLookX: number;
  touchLookY: number;
}

export interface InputManagerCallbacks {
  onMouseLook: (deltaX: number, deltaY: number) => void;
  onInteract: () => void;
  onJump: () => void;
  onPause: () => void;
}

/**
 * Mengelola input keyboard/mouse (desktop) dan input sentuh (HP) di satu tempat
 * agar PlayerController tetap bersih dan mudah diuji.
 */
export class InputManager {
  private readonly keys = new Set<string>();
  private readonly callbacks: InputManagerCallbacks;

  private active = false;
  private pointerLocked = false;
  private touchMoveX = 0;
  private touchMoveZ = 0;
  private touchLookX = 0;
  private touchLookY = 0;
  private touchSprint = false;

  private readonly onKeyDownBound: (e: KeyboardEvent) => void;
  private readonly onKeyUpBound: (e: KeyboardEvent) => void;
  private readonly onMouseMoveBound: (e: MouseEvent) => void;

  constructor(callbacks: InputManagerCallbacks) {
    this.callbacks = callbacks;

    this.onKeyDownBound = (e) => {
      // Input guardrail: jangan telan ketikan saat user fokus di field teks / IME composition
      const target = e.target as HTMLElement | null;
      if (
        e.isComposing ||
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable
      ) {
        return;
      }

      if (
        [
          'KeyW',
          'KeyA',
          'KeyS',
          'KeyD',
          'ArrowUp',
          'ArrowDown',
          'ArrowLeft',
          'ArrowRight',
          'ShiftLeft',
          'ShiftRight',
        ].includes(e.code)
      ) {
        this.keys.add(e.code);
      }

      if (e.code === 'KeyE' && this.active && !e.repeat) {
        this.callbacks.onInteract();
      } else if (e.code === 'Space' && this.active && !e.repeat) {
        e.preventDefault();
        this.callbacks.onJump();
      } else if (e.code === 'Escape' && this.active && !e.repeat) {
        this.callbacks.onPause();
      }
    };

    this.onKeyUpBound = (e) => {
      this.keys.delete(e.code);
    };

    this.onMouseMoveBound = (e) => {
      if (!this.active || !this.pointerLocked) return;
      this.callbacks.onMouseLook(e.movementX, e.movementY);
    };

    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('mousemove', this.onMouseMoveBound);
  }

  public setActive(active: boolean): void {
    this.active = active;
    if (!active) {
      this.keys.clear();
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

  public sampleMovement(): MovementInput {
    let moveX = this.touchMoveX;
    let moveZ = this.touchMoveZ;

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;

    const len = Math.hypot(moveX, moveZ);
    if (len > 1) {
      moveX /= len;
      moveZ /= len;
    }

    const sprint =
      this.touchSprint || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');

    return {
      moveX,
      moveZ,
      sprint,
      touchLookX: this.touchLookX,
      touchLookY: this.touchLookY,
    };
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('mousemove', this.onMouseMoveBound);
  }
}
