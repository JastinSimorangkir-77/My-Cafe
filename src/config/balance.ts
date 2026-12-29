/**
 * Konfigurasi terpusat untuk balancing, palet visual, kontrol, resep, stok,
 * spawn pelanggan, dan preset grafis My Cafe.
 */

export type QualityPreset = 'low' | 'medium' | 'high';

export const PALETTE = {
  coffeeDark: '#2B1D16',
  cream: '#F3E9DC',
  terracotta: '#C4663F',
  sage: '#7A8B6F',
  woodWarm: '#8C5E3C',
  woodDark: '#4D3222',
  woodLight: '#C99F76',
  brass: '#CFA052',
  ceramic: '#EFE6DA',
  espresso: '#2A1811',
  crema: '#B97E49',
  glassTint: '#D8E3DF',
  warmBulb: '#FFD7A3',
  streetDark: '#3A302B',
  sidewalk: '#B7AA9A',
  fogWarm: '#E6D6C1',
} as const;

export const ECONOMY_CONFIG = {
  startingMoney: 500,
  startingLevel: 1,
  startingRating: 5.0,
  xpFormulaBase: 100,
  xpFormulaExponent: 1.5,
  levelUpBonusPerLevel: 100,
  dailyRent: 35,
  emergencyLoanAmount: 150,
  loanRepayRate: 0.25, // 25% dari tiap pembayaran dialokasikan mencicil pinjaman
  driveThruUnlockCost: 2500,
  driveThruUnlockLevel: 8,
} as const;

export const DRIVE_THRU_CONFIG = {
  maxQueue: 4,
  spawnIntervalSec: 16.0,
  patienceSec: 120,
  priceMultiplier: 1.15,
  xpReward: 24,
} as const;

export const STOCK_CONFIG = {
  initial: {
    beans: 18,
    water: 18,
    cupTakeaway: 14,
    cupCeramic: 8,
    croissant: 8,
  },
  restockPacks: {
    beans: { label: 'Biji Kopi (+12)', amount: 12, price: 24 },
    water: { label: 'Air Panas (+12)', amount: 12, price: 10 },
    cupTakeaway: { label: 'Gelas Takeaway (+10)', amount: 10, price: 14 },
    cupCeramic: { label: 'Gelas Keramik (+4)', amount: 4, price: 22 },
    croissant: { label: 'Croissant (+6)', amount: 6, price: 18 },
  },
} as const;

export type DrinkId = 'espresso' | 'americano';

export type SnackId = 'croissant';

export const SNACK_CONFIG: Record<SnackId, { name: string; price: number; xp: number }> = {
  croissant: {
    name: 'Croissant',
    price: 3,
    xp: 8,
  },
};

export const RECIPES: Record<
  DrinkId,
  {
    name: string;
    price: number;
    beans: number;
    water: number;
    needsHotWater: boolean;
    xp: number;
  }
> = {
  espresso: {
    name: 'Espresso',
    price: 4,
    beans: 1,
    water: 0,
    needsHotWater: false,
    xp: 14,
  },
  americano: {
    name: 'Americano',
    price: 5,
    beans: 1,
    water: 1,
    needsHotWater: true,
    xp: 18,
  },
};

export const MENU_CONFIG = {
  espresso: { name: 'Espresso', price: 4, unlockLevel: 1, cost: 1 },
  americano: { name: 'Americano', price: 5, unlockLevel: 1, cost: 1.2 },
  latte: { name: 'Latte', price: 7, unlockLevel: 2, cost: 2 },
  cappuccino: { name: 'Cappuccino', price: 7, unlockLevel: 3, cost: 2 },
  esKopiSusu: { name: 'Es Kopi Susu', price: 6, unlockLevel: 4, cost: 1.8 },
  croissant: { name: 'Croissant', price: 5, unlockLevel: 5, cost: 1.5 },
  cake: { name: 'Cake', price: 8, unlockLevel: 6, cost: 2.5 },
} as const;

export const BREW_TIMING = {
  durationSec: 3.4,
  perfectStart: 0.42,
  perfectEnd: 0.72,
  qualityMultiplier: {
    under: 0.85,
    perfect: 1.15,
    over: 0.8,
  },
  tipBonus: {
    under: 0,
    perfect: 2.5,
    over: 0,
  },
} as const;

export const CUSTOMER_CONFIG = {
  maxActiveCustomers: 6,
  /** Batas pelanggan bersamaan agar level awal santai dan tidak kewalahan */
  maxConcurrentByLevel: (level: number): number => {
    if (level <= 1) return 2;
    if (level === 2) return 3;
    if (level <= 4) return 4;
    return 6;
  },
  takeawayChance: 0.5,
  /** Peluang pelanggan memesan makanan ringan (Croissant) pendamping kopi */
  snackChance: 0.45,
  /** Waktu tunggu pelanggan: 5 menit (300 detik) */
  patienceOrderSec: 300,
  patienceWaitDrinkSec: 300,
  drinkDurationSec: 12.0,
  baseSpawnIntervalSec: 22.0,
  rushSpawnIntervalSec: 14.0,
  morningRushStart: 8.5,
  morningRushEnd: 10.5,
  afternoonRushStart: 16.0,
  afternoonRushEnd: 18.5,
  walkSpeedMin: 1.35,
  walkSpeedMax: 1.75,
  ratingLossWalkout: 0.25,
  ratingGainPerfect: 0.08,
  ratingGainOk: 0.02,
} as const;

export const STAFF_CONFIG = {
  kasir: { label: 'Kasir', unlockLevel: 3, hireCost: 180, dailyWage: 45, speed: 1.0, accuracy: 0.92, apronColor: '#7A8B6F' },
  waiter: { label: 'Waiter', unlockLevel: 3, hireCost: 200, dailyWage: 50, speed: 1.05, accuracy: 0.9, apronColor: '#C4663F' },
  barista: { label: 'Barista', unlockLevel: 4, hireCost: 260, dailyWage: 65, speed: 1.05, accuracy: 0.94, apronColor: '#2B1D16' },
  cleaner: { label: 'Cleaner', unlockLevel: 5, hireCost: 150, dailyWage: 40, speed: 1.1, accuracy: 0.95, apronColor: '#5F736B' },
} as const;

export type StaffRoleKey = keyof typeof STAFF_CONFIG;

export const STAFF_AI_CONFIG = {
  upgradeCostBase: 120,
  upgradeCostStep: 80,
  maxStaffLevel: 5,
  staminaDrainWork: 2.2,
  staminaRecoverRest: 10.0,
  restThreshold: 18,
  restResumeThreshold: 72,
  moraleDropUnpaid: 22,
  moraleGainPraise: 14,
  moraleGainGreet: 6,
  interactCooldownSec: 18,
  stuckCheckIntervalSec: 1.4,
  stuckMinMoveMeters: 0.08,
  avoidanceRadius: 0.72,
  lodDistance: 7.5,
  workDuration: {
    takeOrder: 1.8,
    brewDrink: 3.4,
    serve: 1.2,
    cleanTable: 2.2,
    washCup: 1.8,
  },
} as const;

export interface StaffCandidateDef {
  id: string;
  name: string;
  role: StaffRoleKey;
  personality: string;
  speedBonus: number;
  accuracyBonus: number;
  skinColor: string;
  hairColor: string;
  shirtColor: string;
}

export const STAFF_CANDIDATES: StaffCandidateDef[] = [
  { id: 'cand-kasir-1', name: 'Dina', role: 'kasir', personality: 'Ramah & Teliti', speedBonus: 0.05, accuracyBonus: 0.03, skinColor: '#E5B893', hairColor: '#2B1D16', shirtColor: '#F3E9DC' },
  { id: 'cand-kasir-2', name: 'Gilang', role: 'kasir', personality: 'Cepat Tanggap', speedBonus: 0.14, accuracyBonus: -0.02, skinColor: '#D4A17A', hairColor: '#1E1A18', shirtColor: '#EADCC9' },
  { id: 'cand-waiter-1', name: 'Laras', role: 'waiter', personality: 'Gesit & Ceria', speedBonus: 0.12, accuracyBonus: 0.0, skinColor: '#ECC4A3', hairColor: '#462D1F', shirtColor: '#F3E9DC' },
  { id: 'cand-waiter-2', name: 'Bayu', role: 'waiter', personality: 'Tenang & Rapi', speedBonus: 0.0, accuracyBonus: 0.05, skinColor: '#C38D67', hairColor: '#2B1D16', shirtColor: '#DFD0BC' },
  { id: 'cand-barista-1', name: 'Kiki', role: 'barista', personality: 'Perfeksionis Latte', speedBonus: 0.04, accuracyBonus: 0.05, skinColor: '#E5B893', hairColor: '#5B3D2E', shirtColor: '#F3E9DC' },
  { id: 'cand-barista-2', name: 'Reza', role: 'barista', personality: 'Energik Jam Sibuk', speedBonus: 0.16, accuracyBonus: 0.0, skinColor: '#D4A17A', hairColor: '#1E1A18', shirtColor: '#E2D3BE' },
  { id: 'cand-cleaner-1', name: 'Sinta', role: 'cleaner', personality: 'Bersih & Cekatan', speedBonus: 0.1, accuracyBonus: 0.03, skinColor: '#C38D67', hairColor: '#2B1D16', shirtColor: '#F3E9DC' },
  { id: 'cand-cleaner-2', name: 'Doni', role: 'cleaner', personality: 'Sabar & Tekun', speedBonus: 0.02, accuracyBonus: 0.05, skinColor: '#D4A17A', hairColor: '#462D1F', shirtColor: '#E8DAC6' },
];

export const ROOM_CONFIG = {
  width: 10.0, // Sumbu X: -5..+5
  depth: 8.4,  // Sumbu Z: -4.2..+4.2 (depan kaca di +4.2)
  height: 3.6, // Sumbu Y: 0..3.6
  wallThickness: 0.22,
} as const;

export const PLAYER_CONFIG = {
  eyeHeight: 1.62,
  radius: 0.34,
  walkSpeed: 3.2,
  sprintSpeed: 5.0,
  accel: 14.0,
  decel: 16.0,
  mouseSensitivity: 0.0022,
  touchLookSensitivity: 2.4,
  pitchLimit: Math.PI * 0.44,
  headBobFrequency: 9.2,
  headBobAmpWalk: 0.032,
  headBobAmpSprint: 0.052,
  cameraSwayRoll: 0.022,
  interactDistance: 2.1,
} as const;

export interface QualityProfile {
  label: string;
  shadows: boolean;
  shadowMapSize: number;
  bloom: boolean;
  bloomStrength: number;
  bloomRadius: number;
  bloomThreshold: number;
  maxPixelRatioDesktop: number;
  maxPixelRatioMobile: number;
  particleMultiplier: number;
}

export const QUALITY_PROFILES: Record<QualityPreset, QualityProfile> = {
  low: {
    label: 'Rendah',
    shadows: false,
    shadowMapSize: 512,
    bloom: false,
    bloomStrength: 0,
    bloomRadius: 0,
    bloomThreshold: 1,
    maxPixelRatioDesktop: 1.0,
    maxPixelRatioMobile: 1.0,
    particleMultiplier: 0.4,
  },
  medium: {
    label: 'Sedang',
    shadows: true,
    shadowMapSize: 1024,
    bloom: true,
    bloomStrength: 0.14,
    bloomRadius: 0.3,
    bloomThreshold: 0.93,
    maxPixelRatioDesktop: 1.5,
    maxPixelRatioMobile: 1.25,
    particleMultiplier: 0.75,
  },
  high: {
    label: 'Tinggi',
    shadows: true,
    shadowMapSize: 2048,
    bloom: true,
    bloomStrength: 0.2,
    bloomRadius: 0.4,
    bloomThreshold: 0.9,
    maxPixelRatioDesktop: 2.0,
    maxPixelRatioMobile: 1.5,
    particleMultiplier: 1.0,
  },
};

export const OVEN_CONFIG = {
  slots: 3,
  /** Waktu hangat default minuman di oven penghangat (detik) */
  warmDurationSec: 90,
} as const;

export type StoreCategory = 'bahan' | 'perlengkapan' | 'perabotan' | 'dekorasi';

export interface StoreItemDef {
  id: string;
  name: string;
  category: StoreCategory;
  price: number;
  unlockLevel: number;
  description: string;
  /** Jika kategori 'bahan', menambah stok langsung */
  stockKey?: 'beans' | 'water' | 'cupTakeaway' | 'cupCeramic' | 'croissant';
  stockAmount?: number;
  /** Jika dapat dipasang di ruangan */
  placeable?: boolean;
  /** Ukuran footprint untuk validasi grid/pathfinding (meter) */
  sizeX?: number;
  sizeZ?: number;
  previewColor?: string;
}

export const STORE_CATALOG: StoreItemDef[] = [
  // Bahan
  { id: 'mat-beans', name: 'Biji Kopi (+12)', category: 'bahan', price: 24, unlockLevel: 1, description: 'Stok biji kopi segar untuk 12 cangkir.', stockKey: 'beans', stockAmount: 12, previewColor: '#4D3222' },
  { id: 'mat-water', name: 'Air Panas (+12)', category: 'bahan', price: 10, unlockLevel: 1, description: 'Isi ulang air panas untuk Americano.', stockKey: 'water', stockAmount: 12, previewColor: '#8FB5C9' },
  { id: 'mat-cup-ta', name: 'Gelas Takeaway (+10)', category: 'bahan', price: 14, unlockLevel: 1, description: 'Paket 10 gelas kertas untuk pesanan takeaway.', stockKey: 'cupTakeaway', stockAmount: 10, previewColor: '#EDE4D7' },
  { id: 'mat-cup-ce', name: 'Gelas Keramik (+4)', category: 'bahan', price: 22, unlockLevel: 1, description: '4 cangkir keramik tebal untuk dine-in.', stockKey: 'cupCeramic', stockAmount: 4, previewColor: '#F3E9DC' },
  { id: 'mat-croissant', name: 'Croissant (+6)', category: 'bahan', price: 18, unlockLevel: 1, description: '6 croissant mentega hangat pendamping kopi.', stockKey: 'croissant', stockAmount: 6, previewColor: '#D99B52' },
  // Perlengkapan
  { id: 'eq-shelf', name: 'Rak Pajangan Kopi', category: 'perlengkapan', price: 120, unlockLevel: 2, description: 'Rak kayu rendah untuk toples biji kopi & mug.', placeable: true, sizeX: 1.1, sizeZ: 0.5, previewColor: '#8C5E3C' },
  { id: 'eq-sign', name: 'Papan Promo Kayu', category: 'perlengkapan', price: 80, unlockLevel: 3, description: 'Papan menu berdiri yang menarik pelanggan baru.', placeable: true, sizeX: 0.6, sizeZ: 0.5, previewColor: '#2B1D16' },
  // Perabotan
  { id: 'furn-table', name: 'Meja Kayu + 2 Kursi', category: 'perabotan', price: 140, unlockLevel: 1, description: 'Menambah kapasitas 2 pelanggan dine-in baru.', placeable: true, sizeX: 1.2, sizeZ: 1.9, previewColor: '#C99F76' },
  { id: 'furn-sofa', name: 'Kursi Lounge Terakota', category: 'perabotan', price: 95, unlockLevel: 2, description: 'Kursi nyaman bergaya hangat untuk sudut santai.', placeable: true, sizeX: 0.9, sizeZ: 0.8, previewColor: '#C4663F' },
  // Dekorasi
  { id: 'acc-plant', name: 'Tanaman Pot Terakota', category: 'dekorasi', price: 45, unlockLevel: 1, description: 'Dekorasi hijau sage agar cafe makin asri.', placeable: true, sizeX: 0.6, sizeZ: 0.6, previewColor: '#7A8B6F' },
  { id: 'acc-lamp', name: 'Lampu Lantai Hangat', category: 'dekorasi', price: 65, unlockLevel: 1, description: 'Lampu berdiri bernuansa kuning keemasan.', placeable: true, sizeX: 0.5, sizeZ: 0.5, previewColor: '#FFD7A3' },
];

export const TIME_CONFIG = {
  startHour: 8.0,
  dayEndHour: 21.0,
  /** 1 detik nyata = 1.6 menit game (1 hari penuh sekitar 8 menit santai) */
  gameMinutesPerSecond: 1.6,
} as const;

export function xpForNextLevel(level: number): number {
  return Math.round(ECONOMY_CONFIG.xpFormulaBase * Math.pow(level, ECONOMY_CONFIG.xpFormulaExponent));
}
