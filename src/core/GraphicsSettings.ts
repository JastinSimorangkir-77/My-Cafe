import { QUALITY_PROFILES, type QualityPreset, type QualityProfile } from '../config/balance';

export function isMobileLike(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const hasTouch = navigator.maxTouchPoints > 0;
  return coarse || hasTouch;
}

export function getDefaultQualityPreset(): QualityPreset {
  return isMobileLike() ? 'medium' : 'high';
}

export function getQualityProfile(preset: QualityPreset): QualityProfile {
  return QUALITY_PROFILES[preset];
}

export function getClampedPixelRatio(preset: QualityPreset): number {
  const profile = QUALITY_PROFILES[preset];
  const cap = isMobileLike() ? profile.maxPixelRatioMobile : profile.maxPixelRatioDesktop;
  return Math.min(window.devicePixelRatio || 1, cap);
}

export function triggerHaptic(durationMs = 18): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(durationMs);
    } catch {
      // Abaikan jika browser menolak getaran
    }
  }
}
