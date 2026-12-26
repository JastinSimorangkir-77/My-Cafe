import { ECONOMY_CONFIG, STOCK_CONFIG } from '../config/balance';

export type DayPhase = 'prep' | 'open' | 'closed';

export type StockKey = keyof typeof STOCK_CONFIG.initial;

export interface DailyReport {
  day: number;
  ordersServed: number;
  ordersMissed: number;
  sales: number;
  tips: number;
  stockCost: number;
  wasteCost: number;
  wages: number;
  unpaidWagesToDebt: number;
  loanRepaid: number;
  rent: number;
  netProfit: number;
  endingMoney: number;
  endingRating: number;
}

export class EconomySystem {
  public money: number = ECONOMY_CONFIG.startingMoney;
  public loanDebt = 0;
  public day = 1;
  public phase: DayPhase = 'prep';

  public stock: Record<StockKey, number> = {
    beans: STOCK_CONFIG.initial.beans,
    water: STOCK_CONFIG.initial.water,
    cupTakeaway: STOCK_CONFIG.initial.cupTakeaway,
    cupCeramic: STOCK_CONFIG.initial.cupCeramic,
    croissant: STOCK_CONFIG.initial.croissant,
  };

  // Statistik hari berjalan
  public dailySales = 0;
  public dailyTips = 0;
  public dailyStockCost = 0;
  public dailyWasteCost = 0;
  public dailyLoanRepaid = 0;
  public dailyOrdersServed = 0;
  public dailyOrdersMissed = 0;

  public startDay(): void {
    this.phase = 'open';
  }

  public closeDay(currentRating: number, totalWages = 0): DailyReport {
    this.phase = 'closed';
    const rent = ECONOMY_CONFIG.dailyRent;
    let unpaidWagesToDebt = 0;

    if (totalWages > 0) {
      if (this.money >= totalWages) {
        this.money = Math.round((this.money - totalWages) * 100) / 100;
      } else {
        unpaidWagesToDebt = Math.round((totalWages - this.money) * 100) / 100;
        this.money = 0;
        this.loanDebt = Math.round((this.loanDebt + unpaidWagesToDebt) * 100) / 100;
      }
    }

    this.money = Math.max(0, Math.round((this.money - rent) * 100) / 100);

    const netProfit =
      this.dailySales +
      this.dailyTips -
      this.dailyStockCost -
      this.dailyWasteCost -
      totalWages -
      this.dailyLoanRepaid -
      rent;

    return {
      day: this.day,
      ordersServed: this.dailyOrdersServed,
      ordersMissed: this.dailyOrdersMissed,
      sales: this.dailySales,
      tips: this.dailyTips,
      stockCost: this.dailyStockCost,
      wasteCost: this.dailyWasteCost,
      wages: totalWages,
      unpaidWagesToDebt,
      loanRepaid: this.dailyLoanRepaid,
      rent,
      netProfit,
      endingMoney: this.money,
      endingRating: currentRating,
    };
  }

  public advanceNextDay(): void {
    this.day += 1;
    this.phase = 'prep';
    this.dailySales = 0;
    this.dailyTips = 0;
    this.dailyStockCost = 0;
    this.dailyWasteCost = 0;
    this.dailyLoanRepaid = 0;
    this.dailyOrdersServed = 0;
    this.dailyOrdersMissed = 0;
  }

  public recordSale(price: number, tip: number): { netReceived: number; loanCut: number } {
    const gross = price + tip;
    let loanCut = 0;
    if (this.loanDebt > 0) {
      loanCut = Math.min(this.loanDebt, Math.round(gross * ECONOMY_CONFIG.loanRepayRate * 100) / 100);
      this.loanDebt = Math.max(0, Math.round((this.loanDebt - loanCut) * 100) / 100);
      this.dailyLoanRepaid += loanCut;
    }

    const netReceived = Math.max(0, Math.round((gross - loanCut) * 100) / 100);
    this.money = Math.round((this.money + netReceived) * 100) / 100;
    this.dailySales += price;
    this.dailyTips += tip;
    this.dailyOrdersServed += 1;
    return { netReceived, loanCut };
  }

  public recordMissedOrder(): void {
    this.dailyOrdersMissed += 1;
  }

  public recordWaste(cost = 2): void {
    this.dailyWasteCost += cost;
  }

  public buyStockPack(key: StockKey): { ok: boolean; message: string } {
    const pack = STOCK_CONFIG.restockPacks[key];
    if (this.money < pack.price) {
      return { ok: false, message: `Uang tidak cukup (butuh $${pack.price}).` };
    }
    this.money = Math.round((this.money - pack.price) * 100) / 100;
    this.stock[key] += pack.amount;
    this.dailyStockCost += pack.price;
    return { ok: true, message: `Restock berhasil: ${pack.label}.` };
  }

  public canTakeEmergencyLoan(): boolean {
    const lowStock = this.stock.beans <= 0 || this.stock.cupTakeaway + this.stock.cupCeramic <= 0;
    return this.money < 20 && lowStock && this.loanDebt < ECONOMY_CONFIG.emergencyLoanAmount * 2;
  }

  public takeEmergencyLoan(): { ok: boolean; message: string } {
    if (!this.canTakeEmergencyLoan()) {
      return { ok: false, message: 'Pinjaman darurat hanya aktif saat uang & stok menipis.' };
    }
    const amt = ECONOMY_CONFIG.emergencyLoanAmount;
    this.money += amt;
    this.loanDebt += amt;
    return {
      ok: true,
      message: `Pinjaman darurat +$${amt} masuk! Cicilan ${Math.round(ECONOMY_CONFIG.loanRepayRate * 100)}% per penjualan.`,
    };
  }
}
