// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
// Behringer's WING, WING Compact and WING Rack, from "WING Remote Protocols" V3.1.0 (Patrick-Gilles Maillot).

/** OSC: one UDP port on every WING. */
export const WING_PORT = 2223
/** The WING's own protocol (TCP: changes and requests; UDP: "WING?"), one below its OSC port. */
export const WING_NATIVE_PORT = 2222

export const WING_COUNTS = {
  channel: 40,
  auxin: 8,
  bus: 16,
  main: 4,
  matrix: 8,
  dca: 16,
  muteGroup: 8,
  fx: 16,
} as const

/** The strip and scribble colours 1-18, as the document shows them. */
export const WING_COLORS = [
  'Indigo',
  'Blue',
  'Violet',
  'Teal',
  'Green',
  'Lime',
  'Yellow',
  'Brown',
  'Red',
  'Coral',
  'Magenta',
  'Purple',
  'Amber',
  'Sky',
  'Orange',
  'Mint',
  'Grey',
  'White',
] as const

/** What a channel takes: a group of sources, and one of its 1-64. */
export const WING_SOURCE_GROUPS = [
  'OFF',
  'LCL',
  'AUX',
  'A',
  'B',
  'C',
  'SC',
  'USB',
  'CRD',
  'MOD',
  'PLAY',
  'AES',
  'USR',
  'OSC',
  'BUS',
  'MAIN',
  'MTX',
]
/** What an output carries: the same, the effects' sends and the monitors. */
export const WING_OUTPUT_SOURCES = [...WING_SOURCE_GROUPS, 'SEND', 'MON']

/** The gates and compressors a strip's dynamics can load; the EQs; an effect slot's (9-16: without the premium ones). */
export const WING_DYNAMICS_MODELS = [
  'GATE',
  'DUCK',
  'E88',
  '9000G',
  'D241G',
  'DS902',
  'DEQ',
  'DEQ2',
  'WAVE',
  'PSE',
  'CMB',
  'RIDE',
  'WARM',
  'COMP',
  'EXP',
  'B160',
  'B560',
  'D241C',
  'ECL33',
  '9000C',
  'SBUS',
  'RED3',
  '76LA',
  'LA',
  'F670',
  'BLISS',
  'NSTR',
  '2250',
  'L100',
  'E88C',
  'LMT',
  'ONEC',
]
export const WING_EQ_MODELS = [
  'STD',
  'SOUL',
  'E88',
  'E84',
  'F110',
  'PULSAR',
  'MACH4',
]
export const WING_MIX_EQ_MODELS = [
  'STD',
  'SOUL',
  'E88',
  'E84',
  'F110',
  'PULSAR',
  'PIA',
]
export const WING_FILTER_MODELS = ['TILT', 'MAX', 'AP1', 'AP2']
const INSERT_EFFECTS = [
  'NONE',
  'EXT',
  'GEQ',
  'PIA',
  'DOUBLE',
  'PCORR',
  'LIMITER',
  'DE-S2',
  'ENHANCE',
  'EXCITER',
  'P-BASS',
  'ROTARY',
  'PHASER',
  'PANNER',
  'TAPE',
  'MOOD',
  'SUB',
  'RACKAMP',
  'UKROCK',
  'ANGEL',
  'JAZZC',
  'DELUXE',
  'BODY',
  'SOUL',
  'E88',
  'E84',
  'F110',
  'PULSAR',
  'MACH4',
  'C5-CMB',
  'SUB-M',
  'V-IMG',
  'SPKMAN',
  'DEQ3',
  '*EVEN*',
  '*SOUL*',
  '*VINTAGE*',
  '*BUS*',
  '*MASTER*',
]
const PREMIUM_EFFECTS = [
  'HALL',
  'ROOM',
  'CHAMBER',
  'PLATE',
  'CONCERT',
  'AMBI',
  'V-ROOM',
  'V-REV',
  'V-PLATE',
  'GATED',
  'REVERSE',
  'DEL/REV',
  'SHIMMER',
  'SPRING',
  'DIMCRS',
  'CHORUS',
  'FLANGER',
  'ST-DL',
  'TAP-DL',
  'TAPE-DL',
  'OILCAN',
  'BBD-DL',
  'PITCH',
  'D-PITCH',
  'VSS3',
  'BPLATE',
]
/** The effects slot `n` can load: the reverbs, delays and choruses only in 1-8. */
export const wingEffects = (slot: number): string[] =>
  slot > 8
    ? INSERT_EFFECTS
    : [
        ...INSERT_EFFECTS.slice(0, 2),
        ...PREMIUM_EFFECTS,
        ...INSERT_EFFECTS.slice(2),
      ]

export const WING_INSERT_SLOTS = [
  'NONE',
  ...Array.from({ length: WING_COUNTS.fx }, (_, i) => `FX${i + 1}`),
]
export const WING_RATIOS = [
  '1.1',
  '1.2',
  '1.3',
  '1.5',
  '1.7',
  '2.0',
  '2.5',
  '3.0',
  '3.5',
  '4.0',
  '5.0',
  '6.0',
  '8.0',
  '10',
  '20',
  '50',
  '100',
]

/**
 * The preamps by one number (`headamp/001`): the mixer's own 1-24 (8 on the full-size WING), then the stageboxes on
 * AES50 A (101-148), B (201-248) and C (301-348).
 */
export const WING_PREAMPS = [
  { group: 'LCL', from: 1, count: 24 },
  { group: 'A', from: 101, count: 48 },
  { group: 'B', from: 201, count: 48 },
  { group: 'C', from: 301, count: 48 },
] as const

/** The preamp behind a source, or null: USB, a bus or the aux jacks have none. */
export function wingPreampOf(group: string, input: number): number | null {
  const block = WING_PREAMPS.find((p) => p.group === group)
  return block && input >= 1 && input <= block.count
    ? block.from + input - 1
    : null
}

/** The outputs Church Hub shows and patches: `/routing/<name>/NN` ← `io/out/<group>/N`. */
export const WING_OUTPUTS = [
  { name: 'local', group: 'LCL', count: 8, label: 'Local output' },
  { name: 'aux', group: 'AUX', count: 8, label: 'Aux output' },
  { name: 'aes', group: 'AES', count: 2, label: 'AES output' },
  { name: 'usb', group: 'USB', count: 48, label: 'USB send' },
  { name: 'rec', group: 'REC', count: 4, label: 'USB recorder input' },
  { name: 'stage-a', group: 'A', count: 48, label: 'AES50 A output' },
  { name: 'stage-b', group: 'B', count: 48, label: 'AES50 B output' },
  { name: 'stage-c', group: 'C', count: 48, label: 'AES50 C output' },
  {
    name: 'stage-connect',
    group: 'SC',
    count: 32,
    label: 'StageConnect output',
  },
  { name: 'card', group: 'CRD', count: 64, label: 'Card output' },
  { name: 'module', group: 'MOD', count: 64, label: 'Module output' },
] as const

/** The most parameters a swappable block has (an effect's 33, a gate's, EQ's or compressor's 33 on the document's list). */
export const WING_MODEL_PARAMS = 40

export const pad2 = (n: number): string => String(n).padStart(2, '0')
export const pad3 = (n: number): string => String(n).padStart(3, '0')
