// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
import type { ParameterMetadata, ParameterType } from '../../device/device-driver.js';

/**
 * X32/X-Air fader law: pseudo-logarithmic mapping from dB to 0.0-1.0.
 *
 * 4 linear segments:
 *   0.0   .. 0.0625  → -90 .. -60 dB  (oo to -60)
 *   0.0625.. 0.25    → -60 .. -30 dB
 *   0.25  .. 0.5     → -30 .. -10 dB
 *   0.5   .. 1.0     → -10 .. +10 dB
 */
export function dbToFloat(db: number): number {
  if (db <= -90) return 0.0;
  if (db >= 10) return 1.0;

  if (db < -60) {
    return (db + 90) / 480; // 0..0.0625
  } else if (db < -30) {
    return (db + 60) / 160 + 0.0625; // 0.0625..0.25
  } else if (db < -10) {
    return (db + 30) / 80 + 0.25; // 0.25..0.5
  } else {
    return (db + 10) / 40 + 0.5; // 0.5..1.0
  }
}

export function floatToDb(f: number): number {
  if (f <= 0) return -90;
  if (f >= 1.0) return 10;

  if (f < 0.0625) {
    return f * 480 - 90;
  } else if (f < 0.25) {
    return (f - 0.0625) * 160 - 60;
  } else if (f < 0.5) {
    return (f - 0.25) * 80 - 30;
  } else {
    return (f - 0.5) * 40 - 10;
  }
}

export function linearToFloat(value: number, min: number, max: number): number {
  if (max === min) return 0;
  return Math.max(0, Math.min(1, (value - min) / (max - min)));
}

export function floatToLinear(f: number, min: number, max: number): number {
  return min + f * (max - min);
}

export function logToFloat(value: number, min: number, max: number, steps: number): number {
  if (min <= 0 || max <= 0 || value <= 0) {
    return linearToFloat(value, min, max);
  }
  const logMin = Math.log(min);
  const logMax = Math.log(max);
  const lo = Math.min(min, max);
  const hi = Math.max(min, max);
  const logVal = Math.log(Math.max(lo, Math.min(hi, value)));
  const f = (logVal - logMin) / (logMax - logMin);
  // `steps` counts the values (201 EQ frequencies): the mixer's grid is k / (steps - 1). On k / steps a value
  // landed between two of its positions and the mixer took the one below (240.5 Hz → 232.3 Hz on an XR18, OSC-057).
  const intervals = Math.max(1, steps - 1);
  return Math.round(f * intervals) / intervals;
}

export function floatToLog(f: number, min: number, max: number, _steps: number): number {
  if (min <= 0 || max <= 0) {
    return floatToLinear(f, min, max);
  }
  const logMin = Math.log(min);
  const logMax = Math.log(max);
  return Math.exp(logMin + f * (logMax - logMin));
}

export function enumToInt(value: string, values: string[]): number {
  const idx = values.indexOf(value);
  if (idx === -1) {
    throw new Error(`Invalid enum value "${value}". Allowed: ${values.join(', ')}`);
  }
  return idx;
}

export function intToEnum(i: number, values: string[]): string {
  if (!Number.isInteger(i) || i < 0 || i >= values.length) {
    throw new Error(`Enum index ${i} out of range [0, ${values.length - 1}]`);
  }
  return values[i]!;
}

export function validateValue(value: string | number, type: ParameterType): string | number {
  switch (type.kind) {
    case 'string':
      return String(value);

    case 'enum': {
      if (typeof value === 'string') {
        if (!type.values.includes(value)) {
          throw new Error(`Invalid enum value "${value}". Allowed: ${type.values.join(', ')}`);
        }
        return value;
      }
      return intToEnum(Number(value), type.values);
    }

    case 'int': {
      const n = Number(value);
      if (!Number.isInteger(n) || n < type.min || n > type.max) {
        throw new Error(`Value ${value} out of range [${type.min}, ${type.max}]`);
      }
      return n;
    }

    case 'linf': {
      const n = Number(value);
      if (!Number.isFinite(n) || n < type.min || n > type.max) {
        throw new Error(`Value ${value} out of range [${type.min}, ${type.max}]`);
      }
      return n;
    }

    case 'logf': {
      const n = Number(value);
      const lo = Math.min(type.min, type.max);
      const hi = Math.max(type.min, type.max);
      if (!Number.isFinite(n) || n < lo || n > hi) {
        throw new Error(`Value ${value} out of range [${lo}, ${hi}]`);
      }
      return n;
    }

    case 'level': {
      const n = Number(value);
      if (!Number.isFinite(n) || n < type.minDb || n > type.maxDb) {
        throw new Error(`Value ${value} out of range [${type.minDb}, ${type.maxDb}] dB`);
      }
      return n;
    }

    case 'bitmap': {
      const n = Number(value);
      const maxVal = (1 << type.bits) - 1;
      if (!Number.isInteger(n) || n < 0 || n > maxVal) {
        throw new Error(`Bitmap value ${value} out of range [0, ${maxVal}]`);
      }
      return n;
    }

    default:
      return value;
  }
}

export function humanToWireValue(value: string | number, meta: ParameterMetadata): number | string | number {
  const validated = validateValue(value, meta.type);

  switch (meta.type.kind) {
    case 'level':
      return dbToFloat(Number(validated));

    case 'linf':
      return linearToFloat(Number(validated), meta.type.min, meta.type.max);

    case 'logf':
      return logToFloat(Number(validated), meta.type.min, meta.type.max, meta.type.steps);

    case 'enum': {
      if (typeof validated === 'string') {
        return enumToInt(validated, meta.type.values);
      }
      return Number(validated);
    }

    case 'int':
    case 'bitmap':
      return Number(validated);

    case 'string':
      return String(validated);

    default:
      return validated;
  }
}

/**
 * Rounds half away from zero, as the mixer writes its own scene text: -1.25 dB is "-1.3" there. Math.round's
 * half-up gave -1.2, so every read of such a value looked like a change on the mixer.
 */
function roundAway(value: number, decimals: number): number {
  const scale = 10 ** decimals;
  // The tiny nudge keeps a half that floating point stores just under .5 (-1.25 * 10 = -12.499…) a half.
  const rounded = Math.sign(value) * Math.round(Math.abs(value) * scale + 1e-9) / scale;
  return rounded === 0 ? 0 : rounded;
}

export function wireToHumanValue(wireValue: number | string, meta: ParameterMetadata): string | number {
  switch (meta.type.kind) {
    case 'level':
      return roundAway(floatToDb(Number(wireValue)), 1);

    case 'linf':
      return roundAway(floatToLinear(Number(wireValue), meta.type.min, meta.type.max), 3);

    case 'logf':
      return roundAway(floatToLog(Number(wireValue), meta.type.min, meta.type.max, meta.type.steps), 2);

    case 'enum':
      if (typeof wireValue === 'string') return wireValue;
      return intToEnum(Number(wireValue), meta.type.values);

    case 'int':
    case 'bitmap':
      return Number(wireValue);

    case 'string':
      return String(wireValue);

    default:
      return wireValue;
  }
}

export function formatDisplayValue(value: string | number, meta: ParameterMetadata): string {
  if (meta.unit) {
    return `${value} ${meta.unit}`;
  }
  return String(value);
}
