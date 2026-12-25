import { CUSTOMER_CONFIG, RECIPES, SNACK_CONFIG, type DrinkId } from '../config/balance';

export type OrderStatus =
  | 'menunggu'
  | 'dipesan'
  | 'diseduh'
  | 'siap'
  | 'disajikan'
  | 'dibayar'
  | 'selesai'
  | 'batal';

export type OrderType = 'takeaway' | 'dine_in';

export type BrewQuality = 'under' | 'perfect' | 'over';

export interface ActiveOrder {
  id: string;
  customerId: string;
  customerName: string;
  type: OrderType;
  drink: DrinkId;
  wantsSnack: boolean;
  snackServed: boolean;
  drinkServed: boolean;
  status: OrderStatus;
  tableId: string | null;
  seatId: string | null;
  patienceMax: number;
  patienceLeft: number;
  brewQuality: BrewQuality | null;
  paidAtRegister: boolean;
  price: number;
  tip: number;
  createdAt: number;
}

/**
 * State machine pesanan lengkap:
 * menunggu -> dipesan -> diseduh -> siap -> disajikan -> dibayar -> selesai | batal
 */
export class OrderSystem {
  private readonly orders = new Map<string, ActiveOrder>();
  private seq = 1;

  public createOrder(params: {
    customerId: string;
    customerName: string;
    type: OrderType;
    drink: DrinkId;
    wantsSnack?: boolean;
    tableId?: string | null;
    seatId?: string | null;
  }): ActiveOrder {
    const id = `ORD-${String(this.seq++).padStart(3, '0')}`;
    const wantsSnack = params.wantsSnack ?? false;
    const recipe = RECIPES[params.drink];
    const order: ActiveOrder = {
      id,
      customerId: params.customerId,
      customerName: params.customerName,
      type: params.type,
      drink: params.drink,
      wantsSnack,
      snackServed: !wantsSnack,
      drinkServed: false,
      status: 'menunggu',
      tableId: params.tableId ?? null,
      seatId: params.seatId ?? null,
      patienceMax: CUSTOMER_CONFIG.patienceOrderSec,
      patienceLeft: CUSTOMER_CONFIG.patienceOrderSec,
      brewQuality: null,
      paidAtRegister: false,
      price: recipe.price + (wantsSnack ? SNACK_CONFIG.croissant.price : 0),
      tip: 0,
      createdAt: performance.now(),
    };
    this.orders.set(id, order);
    return order;
  }

  public getOrder(id: string): ActiveOrder | undefined {
    return this.orders.get(id);
  }

  public getByCustomer(customerId: string): ActiveOrder | undefined {
    for (const o of this.orders.values()) {
      if (o.customerId === customerId && o.status !== 'selesai' && o.status !== 'batal') {
        return o;
      }
    }
    return undefined;
  }

  public getActiveOrders(): ActiveOrder[] {
    const list: ActiveOrder[] = [];
    for (const o of this.orders.values()) {
      if (o.status !== 'selesai' && o.status !== 'batal') {
        list.push(o);
      }
    }
    return list;
  }

  public transition(orderId: string, next: OrderStatus): boolean {
    const order = this.orders.get(orderId);
    if (!order) return false;
    order.status = next;
    if (next === 'dipesan') {
      order.patienceMax = CUSTOMER_CONFIG.patienceWaitDrinkSec;
      order.patienceLeft = CUSTOMER_CONFIG.patienceWaitDrinkSec;
    }
    return true;
  }

  public findMatchingForDelivery(
    type: OrderType,
    drink: DrinkId,
    tableId?: string | null
  ): ActiveOrder | undefined {
    for (const o of this.orders.values()) {
      if (o.type !== type || o.drink !== drink) continue;
      if (o.status !== 'dipesan' && o.status !== 'diseduh' && o.status !== 'siap') continue;
      if (type === 'dine_in' && tableId && o.tableId !== tableId) continue;
      return o;
    }
    return undefined;
  }

  public markBrewing(drink: DrinkId): void {
    for (const o of this.orders.values()) {
      if (o.status === 'dipesan' && o.drink === drink) {
        o.status = 'diseduh';
        return;
      }
    }
  }

  public clearAll(): void {
    this.orders.clear();
  }
}
