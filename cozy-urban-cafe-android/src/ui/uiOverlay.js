/**
 * Pengelola overlay HUD HTML/CSS ringan.
 */
export class UiOverlay {
  constructor() {
    this.moneyEl = document.getElementById('hud-money');
    this.orderEl = document.getElementById('hud-order');
    this.holdingEl = document.getElementById('hud-holding');
    this.toastEl = document.getElementById('hud-toast');
    this.toastTimer = null;
  }

  update(money, orderText, holdingText) {
    this.moneyEl.textContent = `$${money}`;
    this.orderEl.textContent = orderText;
    this.holdingEl.textContent = holdingText;
  }

  toast(msg) {
    this.toastEl.textContent = msg;
    this.toastEl.classList.add('show');
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.toastEl.classList.remove('show');
    }, 2200);
  }

  dispose() {
    if (this.toastTimer) clearTimeout(this.toastTimer);
  }
}
