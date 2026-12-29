import type { InteractionTarget } from '../interaction/InteractionSystem';

interface StickState {
  pointerId: number | null;
  originX: number;
  originY: number;
  dx: number;
  dy: number;
  maxRadius: number;
}

export interface MobileControlCallbacks {
  onMove: (x: number, z: number) => void;
  onLook: (x: number, y: number) => void;
  onSprint: (active: boolean) => void;
  onJump: () => void;
  onInteract: () => void;
}

/**
 * Dual-stick multi-touch untuk perangkat HP mode lanskap.
 * Setiap stick melacak touch/pointer ID terpisah sehingga multi-touch tetap stabil.
 */
export class MobileControls {
  private readonly rootEl = document.getElementById('mobile-controls')!;
  private readonly leftZone = document.getElementById('stick-left-zone')!;
  private readonly leftBase = document.getElementById('stick-left-base')!;
  private readonly rightZone = document.getElementById('stick-right-zone')!;
  private readonly rightBase = document.getElementById('stick-right-base')!;
  private readonly interactBtn = document.getElementById('mobile-interact-btn')!;
  private readonly sprintBtn = document.getElementById('mobile-sprint-btn')!;
  private readonly jumpBtn = document.getElementById('mobile-jump-btn');

  private readonly callbacks: MobileControlCallbacks;
  private sprintActive = false;

  private readonly leftStick: StickState = {
    pointerId: null,
    originX: 0,
    originY: 0,
    dx: 0,
    dy: 0,
    maxRadius: 42,
  };

  private readonly rightStick: StickState = {
    pointerId: null,
    originX: 0,
    originY: 0,
    dx: 0,
    dy: 0,
    maxRadius: 42,
  };

  constructor(callbacks: MobileControlCallbacks) {
    this.callbacks = callbacks;
    this.bindStick(this.leftZone, this.leftBase, this.leftStick, (nx, ny) => {
      // Y layar ke bawah -> maju adalah -ny
      this.callbacks.onMove(nx, -ny);
    });
    this.bindStick(this.rightZone, this.rightBase, this.rightStick, (nx, ny) => {
      this.callbacks.onLook(nx, ny);
    });

    this.interactBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.callbacks.onInteract();
    });

    this.sprintBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.sprintActive = !this.sprintActive;
      this.sprintBtn.classList.toggle('active', this.sprintActive);
      this.callbacks.onSprint(this.sprintActive);
    });

    this.jumpBtn?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.callbacks.onJump();
    });
  }

  public setVisible(visible: boolean): void {
    this.rootEl.classList.toggle('hidden', !visible);
  }

  public setInteractionTarget(target: InteractionTarget | null): void {
    if (!target) {
      this.interactBtn.classList.add('hidden');
      return;
    }
    this.interactBtn.textContent = target.verb;
    this.interactBtn.classList.remove('hidden');
  }

  private bindStick(
    zone: HTMLElement,
    base: HTMLElement,
    state: StickState,
    onChange: (nx: number, ny: number) => void
  ): void {
    const thumb = base.querySelector('.stick-thumb') as HTMLElement;

    const reset = () => {
      state.pointerId = null;
      state.dx = 0;
      state.dy = 0;
      thumb.style.transform = 'translate(0px, 0px)';
      onChange(0, 0);
    };

    const updateFromEvent = (e: PointerEvent) => {
      const rect = base.getBoundingClientRect();
      state.originX = rect.left + rect.width / 2;
      state.originY = rect.top + rect.height / 2;
      state.maxRadius = rect.width * 0.36;

      let dx = e.clientX - state.originX;
      let dy = e.clientY - state.originY;
      const dist = Math.hypot(dx, dy);

      if (dist > state.maxRadius) {
        dx = (dx / dist) * state.maxRadius;
        dy = (dy / dist) * state.maxRadius;
      }

      state.dx = dx;
      state.dy = dy;
      thumb.style.transform = `translate(${dx}px, ${dy}px)`;

      // Deadzone halus
      const nx = Math.abs(dx / state.maxRadius) < 0.08 ? 0 : dx / state.maxRadius;
      const ny = Math.abs(dy / state.maxRadius) < 0.08 ? 0 : dy / state.maxRadius;
      onChange(nx, ny);
    };

    zone.addEventListener('pointerdown', (e) => {
      if (state.pointerId !== null) return;
      e.preventDefault();
      state.pointerId = e.pointerId;
      zone.setPointerCapture(e.pointerId);
      updateFromEvent(e);
    });

    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== state.pointerId) return;
      e.preventDefault();
      updateFromEvent(e);
    });

    zone.addEventListener('pointerup', (e) => {
      if (e.pointerId !== state.pointerId) return;
      reset();
    });

    zone.addEventListener('pointercancel', (e) => {
      if (e.pointerId !== state.pointerId) return;
      reset();
    });
  }
}
