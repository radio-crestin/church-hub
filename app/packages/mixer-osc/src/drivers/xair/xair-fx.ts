// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
// An X-Air effect's parameters (/fx/N/par/NN) in real units. What a parameter means depends on the slot's
// effect (/fx/N/type): the OSC value is a 0..1 position on that effect's scale (linear or logarithmic, in
// fixed steps), or an index for a choice such as a delay's note value. Scenes write the real value ("3k07").
import { parseScnNumber } from '../../scene/scn-format.js';
import { XAIR_FX_CHOICES } from './xair-fx-choices.js';
import { XAIR_FX_TABLE } from './xair-fx-table.js';

export interface FxParamDef {
  /** 1-based, as in /fx/N/par/NN. */
  index: number;
  name: string;
  min: number;
  max: number;
  /** Positions on the scale. */
  steps: number;
  log: boolean;
  unit: string;
  /** What the effect starts from; unknown for a WING's, which doesn't say. */
  default?: number;
  /** A choice: sent and read as an integer index, written as a word in scenes. */
  choice: boolean;
  /** A choice's word for each index, as the mixer writes it ("1/4", "ON", "LIM"). */
  choices?: readonly string[];
}

/** The effect's parameters in /fx/N/par order; empty for an unknown effect. */
export function fxParams(type: string): FxParamDef[] {
  return (XAIR_FX_TABLE[type] ?? []).map(([name, min, max, steps, unit, def], i) => ({
    index: i + 1, name, min, max, steps: Math.abs(steps), log: steps < 0, unit, default: def,
    // The parameters the XR18 answers as ,i, with their words (read off the mixer).
    choice: Boolean(XAIR_FX_CHOICES[type]?.[i + 1]),
    ...(XAIR_FX_CHOICES[type]?.[i + 1] && { choices: XAIR_FX_CHOICES[type][i + 1] }),
  }));
}

export function fxParam(type: string, index: number): FxParamDef | undefined {
  return fxParams(type)[index - 1];
}

/** The real value of a 0..1 OSC position, on the nearest step. A choice's integer is its index. */
export function fxFromWire(def: FxParamDef, wire: number): number {
  if (def.choice) return Math.round(Math.min(def.max, Math.max(0, wire)));
  const position = Math.round(Math.min(1, Math.max(0, wire)) * (def.steps - 1)) / (def.steps - 1);
  const value = def.log ? def.min * (def.max / def.min) ** position : def.min + (def.max - def.min) * position;
  return roundTo(value);
}

/** The OSC position of a real value (clamped to the scale), or a choice's index. */
export function fxToWire(def: FxParamDef, value: number): number {
  if (def.choice) return Math.round(Math.min(def.max, Math.max(0, value)));
  const v = Math.min(def.max, Math.max(def.min, value));
  const position = def.log ? Math.log(v / def.min) / Math.log(def.max / def.min) : (v - def.min) / (def.max - def.min);
  return Math.round(position * (def.steps - 1)) / (def.steps - 1);
}

/** A scene token ("3k07", "-30", "1.38") as a real value; a choice's word ("1/4") as its index. */
export function fxFromToken(def: FxParamDef, token: string): number | undefined {
  if (def.choice) {
    const index = def.choices?.indexOf(token) ?? -1;
    return index >= 0 ? index : undefined;
  }
  const n = parseScnNumber(token);
  return Number.isFinite(n) ? n : undefined;
}

/**
 * A real value as a scene token, in the mixer's own notation: frequencies in kHz with "k" for the point ("3k08"), a
 * choice as its word ("1/4"), else the value.
 */
export function fxToken(def: FxParamDef, value: number): string | undefined {
  if (!Number.isFinite(value)) return undefined;
  if (def.choice) return def.choices?.[Math.round(value)];
  const v = Math.min(def.max, Math.max(def.min, value));
  if (def.unit === 'Hz' && v >= 1000) {
    const [whole, frac = ''] = String(roundTo(v / 1000)).split('.');
    return `${whole}k${(frac + '00').slice(0, Math.max(1, 3 - whole!.length))}`;
  }
  return String(roundTo(v));
}

/** An effect's default for each of its parameters, on its scale's steps, as scene tokens: what a slot holds once it loads the effect. */
export function fxDefaultTokens(type: string): string[] {
  return fxParams(type).map((def) => fxToken(def, fxFromWire(def, fxToWire(def, def.default ?? def.min)))!);
}

/** "Damping 3.07 kHz", "Pattern 1/4". */
export function fxDisplay(def: FxParamDef, value: number | string): string {
  if (typeof value === 'string') return `${def.name} ${value}`;
  if (def.choice) return `${def.name} ${def.choices?.[value] ?? `#${value}`}`;
  if (def.unit === 'Hz' && value >= 1000) return `${def.name} ${roundTo(value / 1000)} kHz`;
  return `${def.name} ${value}${def.unit ? ` ${def.unit}` : ''}`;
}

/** Three significant digits, as the mixer shows them (whole numbers stay whole). */
function roundTo(value: number): number {
  if (value === 0 || Number.isInteger(value)) return value;
  const digits = Math.max(0, 2 - Math.floor(Math.log10(Math.abs(value))));
  return Number(value.toFixed(digits));
}
