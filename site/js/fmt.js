// Display formatting that depends on the profile's units.
import {
  toDisplayWeight, fromDisplayWeight, toDisplayDistance, fromDisplayDistance, toDisplayLength, fromDisplayLength,
} from './calc.js';

const trim = (x, dp) => (x == null ? null : Number(x.toFixed(dp)));

export function units(profile) {
  const wu = profile.weight_unit;
  const du = profile.distance_unit;
  const lu = wu === 'lb' ? 'in' : 'cm';
  return {
    w: wu, d: du, l: lu,
    /** kg → number in the display unit (1 decimal) */
    weight: (kg, dp = 1) => trim(toDisplayWeight(kg, wu), dp),
    weightStr: (kg, dp = 1) => (kg == null ? '—' : `${trim(toDisplayWeight(kg, wu), dp)} ${wu}`),
    toKg: (v) => fromDisplayWeight(v, wu),
    dist: (km, dp = 2) => trim(toDisplayDistance(km, du), dp),
    distStr: (km, dp = 2) => (km == null ? '—' : `${trim(toDisplayDistance(km, du), dp)} ${du}`),
    toKm: (v) => fromDisplayDistance(v, du),
    len: (cm, dp = 1) => trim(toDisplayLength(cm, wu), dp),
    toCm: (v) => fromDisplayLength(v, wu),
    /** Big volume numbers: 12,340 lb or 12.3k lb */
    volumeStr: (kg) => {
      const v = toDisplayWeight(kg || 0, wu);
      return `${v >= 10000 ? `${(v / 1000).toFixed(1)}k` : Math.round(v).toLocaleString()} ${wu}`;
    },
  };
}

export const fmtMin = (m) => {
  if (!m) return '0 min';
  const h = Math.floor(m / 60);
  const r = Math.round(m % 60);
  return h ? `${h}h ${String(r).padStart(2, '0')}m` : `${r} min`;
};

export const GOAL_LABELS = { strength: 'Build strength', endurance: 'Endurance', fat_loss: 'Fat loss', general: 'General health' };
export const ACTIVITY_LABELS = { run: ['Run', '🏃'], bike: ['Bike', '🚴'], walk: ['Walk', '🚶'], swim: ['Swim', '🏊'], other: ['Other', '⏱️'] };
