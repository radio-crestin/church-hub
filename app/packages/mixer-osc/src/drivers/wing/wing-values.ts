// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
import type { ParameterType } from '../../device/device-driver.js'

/** The WING's -∞: its faders and sends end at -144 dB, Church Hub's at -90. */
const WING_SILENCE = -144

/** A number as the WING writes it: "-oo", "10k02" (10 020), "3k99", "-3.0". */
export function parseWingNumber(text: string): number {
  if (text === '-oo') return WING_SILENCE
  const kilo = /^(-?\d+)k(\d*)$/.exec(text)
  return kilo ? Number(`${kilo[1]}.${kilo[2] || '0'}`) * 1000 : Number(text)
}

/** 0 for -0, so a value reads the same however it was rounded. */
const plain = (value: number) => (value === 0 ? 0 : value)

/** The nearest of a scale's steps: the WING keeps no value between them, and its text replies round what they say. */
export function onWingStep(value: number, type: ParameterType): number {
  switch (type.kind) {
    case 'level':
      return value <= type.minDb
        ? type.minDb
        : plain(Math.min(type.maxDb, Math.round(value * 10) / 10))
    case 'linf': {
      const steps = Math.round((value - type.min) / type.step)
      return plain(Number((type.min + steps * type.step).toFixed(3)))
    }
    case 'logf': {
      const span = Math.log(type.max / type.min)
      const step = Math.round(
        (Math.log(value / type.min) / span) * (type.steps - 1),
      )
      const at = type.min * Math.exp((span * step) / (type.steps - 1))
      return Number(at.toPrecision(4))
    }
    case 'int':
    case 'bitmap':
      return Math.round(value)
    default:
      return value
  }
}

/** A level as the WING takes it: Church Hub's -90 dB is its -∞. */
export const wingLevel = (db: number): number => (db <= -90 ? WING_SILENCE : db)

/** A linear scale of `steps` positions. */
export function linear(min: number, max: number, steps: number): ParameterType {
  return {
    kind: 'linf',
    min,
    max,
    step: Number(((max - min) / (steps - 1)).toFixed(4)),
  }
}

export const logarithmic = (
  min: number,
  max: number,
  steps: number,
): ParameterType => ({ kind: 'logf', min, max, steps })
