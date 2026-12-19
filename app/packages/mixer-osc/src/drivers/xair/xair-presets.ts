// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
// X AIR Edit's module presets and its EQ Reset, as it writes them (X AIR Edit 1.8.1, captured over OSC and turned
// into each parameter's own units with the X Air catalogue). Pure data: the client and the server both use it.

/** A preset: parameter (relative to its strip, e.g. `gate/thr`) → value in its own units or words (a switch: true is ON). */
export type StripPreset = Readonly<Record<string, string | number | boolean>>

/** The Gate page's presets: Kick, Snare, Acoustic, Vocal. */
export const XAIR_GATE_PRESETS = {
  kick: {
    'gate/on': true,
    'gate/mode': 'GATE',
    'gate/thr': -32.5,
    'gate/range': 60,
    'gate/attack': 8,
    'gate/hold': 12.62,
    'gate/release': 115.72,
    'gate/filter/on': true,
    'gate/filter/type': 'HC12',
    'gate/filter/f': 101.4,
  },
  snare: {
    'gate/on': true,
    'gate/mode': 'EXP4',
    'gate/thr': -56,
    'gate/range': 60,
    'gate/attack': 5,
    'gate/hold': 31.7,
    'gate/release': 101.24,
    'gate/filter/on': true,
    'gate/filter/type': '3.0',
    'gate/filter/f': 479.77,
  },
  acoustic: {
    'gate/on': true,
    'gate/mode': 'EXP2',
    'gate/thr': -41,
    'gate/range': 60,
    'gate/attack': 12,
    'gate/hold': 126.19,
    'gate/release': 752.12,
    'gate/filter/on': false,
    'gate/filter/type': '3.0',
    'gate/filter/f': 990.9,
  },
  vocal: {
    'gate/on': true,
    'gate/mode': 'EXP2',
    'gate/thr': -44,
    'gate/range': 60,
    'gate/attack': 16,
    'gate/hold': 126.19,
    'gate/release': 982.68,
    'gate/filter/on': true,
    'gate/filter/type': '3.0',
    'gate/filter/f': 610.98,
  },
} as const satisfies Record<string, StripPreset>

/** The Comp page's presets: Kick, Snare, Bass, Vocal. They leave Auto as it is. */
export const XAIR_DYN_PRESETS = {
  kick: {
    'dyn/on': true,
    'dyn/mode': 'COMP',
    'dyn/det': 'RMS',
    'dyn/env': 'LOG',
    'dyn/thr': -30,
    'dyn/ratio': '4.0',
    'dyn/knee': 2,
    'dyn/mgain': 6,
    'dyn/attack': 16,
    'dyn/hold': 0.32,
    'dyn/release': 115.72,
    'dyn/mix': 100,
    'dyn/filter/on': false,
    'dyn/filter/type': 'HC12',
    'dyn/filter/f': 176.21,
  },
  snare: {
    'dyn/on': true,
    'dyn/mode': 'COMP',
    'dyn/det': 'PEAK',
    'dyn/env': 'LOG',
    'dyn/thr': -26,
    'dyn/ratio': '3.0',
    'dyn/knee': 1,
    'dyn/mgain': 0,
    'dyn/attack': 18,
    'dyn/hold': 3.99,
    'dyn/release': 77.49,
    'dyn/mix': 100,
    'dyn/filter/on': false,
    'dyn/filter/type': '3.0',
    'dyn/filter/f': 610.98,
  },
  bass: {
    'dyn/on': true,
    'dyn/mode': 'COMP',
    'dyn/det': 'PEAK',
    'dyn/env': 'LOG',
    'dyn/thr': -31,
    'dyn/ratio': '3.0',
    'dyn/knee': 2,
    'dyn/mgain': 6,
    'dyn/attack': 24,
    'dyn/hold': 0.63,
    'dyn/release': 17.81,
    'dyn/mix': 100,
    'dyn/filter/on': false,
    'dyn/filter/type': '2.0',
    'dyn/filter/f': 532.14,
  },
  vocal: {
    'dyn/on': true,
    'dyn/mode': 'COMP',
    'dyn/det': 'PEAK',
    'dyn/env': 'LOG',
    'dyn/thr': -25.5,
    'dyn/ratio': '3.0',
    'dyn/knee': 2,
    'dyn/mgain': 6,
    'dyn/attack': 10,
    'dyn/hold': 10.02,
    'dyn/release': 151.2,
    'dyn/mix': 100,
    'dyn/filter/on': true,
    'dyn/filter/type': '3.0',
    'dyn/filter/f': 610.98,
  },
} as const satisfies Record<string, StripPreset>

const flatBand = (band: number, type: string, f: number): StripPreset => ({
  [`eq/${band}/type`]: type,
  [`eq/${band}/f`]: f,
  [`eq/${band}/g`]: 0,
  [`eq/${band}/q`]: 1.96,
})

/** EQ Reset on a channel, aux or FX return (4 bands); it leaves the EQ's on switch as it is. */
export const XAIR_EQ_RESET_4: StripPreset = {
  ...flatBand(1, 'PEQ', 124.75),
  ...flatBand(2, 'PEQ', 496.63),
  ...flatBand(3, 'PEQ', 1977.11),
  ...flatBand(4, 'HShv', 10023.74),
}

/** EQ Reset on a bus or the main LR (6 bands). */
export const XAIR_EQ_RESET_6: StripPreset = {
  ...flatBand(1, 'LShv', 79.62),
  ...flatBand(2, 'PEQ', 158.87),
  ...flatBand(3, 'PEQ', 496.63),
  ...flatBand(4, 'PEQ', 1977.11),
  ...flatBand(5, 'PEQ', 5023.77),
  ...flatBand(6, 'HShv', 10023.74),
}

export type GatePresetName = keyof typeof XAIR_GATE_PRESETS
export type DynPresetName = keyof typeof XAIR_DYN_PRESETS
export const GATE_PRESET_NAMES = Object.keys(
  XAIR_GATE_PRESETS,
) as GatePresetName[]
export const DYN_PRESET_NAMES = Object.keys(XAIR_DYN_PRESETS) as DynPresetName[]

/** The EQ Reset for a strip with this many bands. */
export const eqResetOf = (bands: number): StripPreset =>
  bands > 4 ? XAIR_EQ_RESET_6 : XAIR_EQ_RESET_4

/** Every preset by its id: `gate:kick`, `dyn:vocal`, `eq:reset`. */
export const STRIP_PRESET_IDS = [
  ...GATE_PRESET_NAMES.map((name) => `gate:${name}` as const),
  ...DYN_PRESET_NAMES.map((name) => `dyn:${name}` as const),
  'eq:reset',
] as const
export type StripPresetId = (typeof STRIP_PRESET_IDS)[number]

/** A preset's values by its id; the EQ Reset for a strip with `eqBands` bands. */
export function stripPreset(id: StripPresetId, eqBands: number): StripPreset {
  if (id === 'eq:reset') return eqResetOf(eqBands)
  const [device, name] = id.split(':')
  return device === 'gate'
    ? XAIR_GATE_PRESETS[name as GatePresetName]
    : XAIR_DYN_PRESETS[name as DynPresetName]
}
