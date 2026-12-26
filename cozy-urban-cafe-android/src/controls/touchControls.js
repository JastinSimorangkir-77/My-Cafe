/**
 * Kontrol multi-touch berbasis touch.identifier:
 * - Sisi kiri: virtual joystick gerak
 * - Sisi kanan: usap (swipe) untuk melihat sekeliling
 * - Tap singkat pada sisi kanan: raycast pilih meja/mesin
 */
export class TouchControls {
  constructor(canvas, joyBaseEl, joyThumbEl, interactBtnEl, callbacks) {
    this.canvas = canvas;
    this.joyBase = joyBaseEl;
    this.joyThumb = joyThumbEl;
    this.interactBtn = interactBtnEl;
    this.callbacks = callbacks;

    this.joyTouchId = null;
    this.lookTouchId = null;
    this.lastLookX = 0;
    this.lastLookY = 0;
    this.lookMoved = false;

    this.moveX = 0;
    this.moveZ = 0;

    this.onTouchStartBound = (e) => this.handleTouchStart(e);
    this.onTouchMoveBound = (e) => this.handleTouchMove(e);
    this.onTouchEndBound = (e) => this.handleTouchEnd(e);
    this.onInteractClickBound = (e) => {
      e.preventDefault();
      this.callbacks.onInteract();
    };

    window.addEventListener('touchstart', this.onTouchStartBound, { passive: false });
    window.addEventListener('touchmove', this.onTouchMoveBound, { passive: false });
    window.addEventListener('touchend', this.onTouchEndBound, { passive: false });
    window.addEventListener('touchcancel', this.onTouchEndBound, { passive: false });
    this.interactBtn.addEventListener('click', this.onInteractClickBound);
  }

  handleTouchStart(e) {
    const midX = window.innerWidth * 0.45;
    for (const t of e.changedTouches) {
      if (t.target === this.interactBtn) continue;
      if (t.clientX < midX && this.joyTouchId === null) {
        this.joyTouchId = t.identifier;
        this.updateJoy(t.clientX, t.clientY);
        e.preventDefault();
      } else if (t.clientX >= midX && this.lookTouchId === null) {
        this.lookTouchId = t.identifier;
        this.lastLookX = t.clientX;
        this.lastLookY = t.clientY;
        this.lookMoved = false;
        e.preventDefault();
      }
    }
  }

  handleTouchMove(e) {
    for (const t of e.changedTouches) {
      if (t.identifier === this.joyTouchId) {
        this.updateJoy(t.clientX, t.clientY);
        e.preventDefault();
      } else if (t.identifier === this.lookTouchId) {
        const dx = t.clientX - this.lastLookX;
        const dy = t.clientY - this.lastLookY;
        this.lastLookX = t.clientX;
        this.lastLookY = t.clientY;
        if (Math.hypot(dx, dy) > 2) this.lookMoved = true;
        this.callbacks.onLookDelta(dx, dy);
        e.preventDefault();
      }
    }
  }

  handleTouchEnd(e) {
    for (const t of e.changedTouches) {
      if (t.identifier === this.joyTouchId) {
        this.joyTouchId = null;
        this.moveX = 0;
        this.moveZ = 0;
        this.joyThumb.style.transform = 'translate(0px, 0px)';
      } else if (t.identifier === this.lookTouchId) {
        if (!this.lookMoved) {
          this.callbacks.onTapWorld(t.clientX, t.clientY);
        }
        this.lookTouchId = null;
      }
    }
  }

  updateJoy(clientX, clientY) {
    const rect = this.joyBase.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;

    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }

    this.joyThumb.style.transform = `translate(${dx}px, ${dy}px)`;
    this.moveX = Math.abs(dx / maxR) < 0.08 ? 0 : dx / maxR;
    this.moveZ = Math.abs(dy / maxR) < 0.08 ? 0 : -dy / maxR;
  }

  dispose() {
    window.removeEventListener('touchstart', this.onTouchStartBound);
    window.removeEventListener('touchmove', this.onTouchMoveBound);
    window.removeEventListener('touchend', this.onTouchEndBound);
    window.removeEventListener('touchcancel', this.onTouchEndBound);
    this.interactBtn.removeEventListener('click', this.onInteractClickBound);
  }
}
