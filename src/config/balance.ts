/**
 * Konfigurasi terpusat untuk balancing, palet visual, kontrol, dan preset grafis My Cafe.
 * Semua angka gameplay dan tampilan diatur di sini agar mudah disetel di fase berikutnya.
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
  emergencyLoanAmount: 150,
  driveThruUnlockCost: 2500,
  driveThruUnlockLevel: 8,
} as const;

export const MENU_CONFIG = {
  espresso: { name: 'Espresso', price: 4, unlockLevel: 1, cost: 1 },
  americano: { name: 'Americano', price: 5, unlockLevel: 1, cost: 1.2 },
  latte: { name: 'Latte', price: 7, unlockLevel: 2, cost: 2 },
  cappuccino: { name: 'Cappuccino', price: 7, unlockLevel: 3, cost: 2 },
  esKopiSusu: { name: 'Es Kopi Susu', price: 6, unlockLevel: 4, cost: 1.8 },
  croissant: { name: 'Croissant', price: 5, unlockLevel: 5, cost: 1.5 },
  cake: { name: 'Cake', price: 8, unlockLevel: 6, cost: 2.5 },
} as const;

export const STAFF_CONFIG = {
  kasir: { unlockLevel: 3, hireCost: 180, dailyWage: 45, speed: 1.0, accuracy: 0.92 },
  waiter: { unlockLevel: 3, hireCost: 200, dailyWage: 50, speed: 1.0, accuracy: 0.9 },
  barista: { unlockLevel: 4, hireCost: 260, dailyWage: 65, speed: 1.05, accuracy: 0.94 },
  cleaner: { unlockLevel: 5, hireCost: 150, dailyWage: 40, speed: 1.1, accuracy: 0.95 },
} as const;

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
  interactDistance: 2.0,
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
    particleMultiplier: 0.45,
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

export const TIME_CONFIG = {
  startHour: 8.0,
  dayEndHour: 22.0,
  /** Detik nyata per menit dalam game (fase 1 lambat & nyaman untuk eksplorasi) */
  gameMinutesPerSecond: 1.2,
} as const;

export function xpForNextLevel(level: number): number {
  return Math.round(ECONOMY_CONFIG.xpFormulaBase * Math.pow(level, ECONOMY_CONFIG.xpFormulaExponent));
}
