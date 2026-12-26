/**
 * Gameplay inti ringan: ambil gelas -> seduh kopi di mesin -> sajikan di meja jendela.
 */
export class CafeGameplay {
  constructor(ui) {
    this.ui = ui;
    this.money = 120;
    this.holding = 'none'; // 'none' | 'cup_empty' | 'cup_coffee'
    this.targetTable = 'table-1';
    this.syncUi();
  }

  interactWith(interactId) {
    if (interactId === 'cups') {
      if (this.holding === 'none') {
        this.holding = 'cup_empty';
        this.ui.toast('Mengambil gelas kosong.');
      } else {
        this.holding = 'none';
        this.ui.toast('Gelas diletakkan kembali.');
      }
    } else if (interactId === 'espresso') {
      if (this.holding === 'cup_empty') {
        this.holding = 'cup_coffee';
        this.ui.toast('Kopi hangat siap disajikan!');
      } else {
        this.ui.toast('Ambil gelas kosong dulu di Rak Gelas.');
      }
    } else if (interactId === 'table-1' || interactId === 'table-2') {
      if (this.holding === 'cup_coffee' && interactId === this.targetTable) {
        this.holding = 'none';
        this.money += 8;
        this.targetTable = this.targetTable === 'table-1' ? 'table-2' : 'table-1';
        this.ui.toast('Pesanan tersaji! +$8');
      } else if (this.holding === 'cup_coffee') {
        this.ui.toast(`Antarkan ke ${this.targetTable === 'table-1' ? 'Meja Jendela 1' : 'Meja Jendela 2'}.`);
      } else {
        this.ui.toast('Seduh kopi dulu di Mesin Espresso.');
      }
    }
    this.syncUi();
  }

  syncUi() {
    const holdLabel =
      this.holding === 'cup_empty'
        ? 'Membawa: Gelas Kosong'
        : this.holding === 'cup_coffee'
        ? 'Membawa: Kopi Panas'
        : 'Tangan kosong';
    const orderLabel =
      this.targetTable === 'table-1'
        ? 'Pesanan: Meja Jendela 1'
        : 'Pesanan: Meja Jendela 2';
    this.ui.update(this.money, orderLabel, holdLabel);
  }
}
