// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
export const X32_PORT = 10023;

export const X32_TOPOLOGY = {
  channels: 32,
  auxInputs: 8,
  fxReturns: 8,
  buses: 16,
  matrices: 6,
  dcaGroups: 8,
  fxSlots: 8,
  muteGroups: 6,
  eqBands: 4,
  busEqBands: 6,
  mainEqBands: 6,
} as const;

export const COLOR_VALUES = ['OFF', 'RD', 'GN', 'YE', 'BL', 'MG', 'CY', 'WH', 'OFFi', 'RDi', 'GNi', 'YEi', 'BLi', 'MGi', 'CYi', 'WHi'] as const;

export const GATE_MODE_VALUES = ['EXP2', 'EXP3', 'EXP4', 'GATE', 'DUCK'] as const;

export const DYN_MODE_VALUES = ['COMP', 'EXP'] as const;
export const DYN_DET_VALUES = ['PEAK', 'RMS'] as const;
export const DYN_ENV_VALUES = ['LIN', 'LOG'] as const;
export const DYN_RATIO_VALUES = ['1.1', '1.3', '1.5', '2.0', '2.5', '3.0', '4.0', '5.0', '7.0', '10', '20', '100'] as const;
export const DYN_POS_VALUES = ['PRE', 'POST'] as const;

export const EQ_TYPE_VALUES = ['LCut', 'LShv', 'PEQ', 'VEQ', 'HShv', 'HCut'] as const;
export const MAIN_EQ_TYPE_VALUES = ['LCut', 'LShv', 'PEQ', 'VEQ', 'HShv', 'HCut', 'BU6', 'BU12', 'BS12', 'LR12', 'BU18', 'BU24', 'BS24', 'LR24'] as const;

export const SEND_TYPE_VALUES = ['IN/LC', '<-EQ', 'EQ->', 'PRE', 'POST', 'GRP'] as const;
export const BUS_SEND_TYPE_VALUES = ['IN/LC', '<-EQ', 'EQ->', 'PRE', 'POST'] as const;

/**
 * Where an output (XLR, aux, P16) takes its source (`/outputs/{main,aux,p16}/NN/pos`): the send taps, each with a
 * `+M` that goes silent while the channel is muted. IN/LC = the channel's input after its low cut, <-EQ before the
 * EQ, EQ-> after it, PRE after all of its processing before the fader, POST after the fader. Unlike an X Air USB
 * send there is no socket tap. A bus or main source is a mix, taken after its fader. The node is `src pos invert`,
 * as Patrick-Gilles Maillot's X32 scene tools (X32SetScene) read and write it.
 */
export const X32_OUTPUT_TAPS = ['IN/LC', 'IN/LC+M', '<-EQ', '<-EQ+M', 'EQ->', 'EQ->+M', 'PRE', 'PRE+M', 'POST'] as const;

export const INSERT_SEL_VALUES = ['OFF', 'FX1L', 'FX1R', 'FX2L', 'FX2R', 'FX3L', 'FX3R', 'FX4L', 'FX4R', 'FX5L', 'FX5R', 'FX6L', 'FX6R', 'FX7L', 'FX7R', 'FX8L', 'FX8R', 'AUX1', 'AUX2', 'AUX3', 'AUX4', 'AUX5', 'AUX6'] as const;

export const GATE_FILTER_TYPE_VALUES = ['LC6', 'LC12', 'HC6', 'HC12', '1.0', '2.0', '3.0', '5.0', '10.0'] as const;

export const OFF_ON = ['OFF', 'ON'] as const;
export const PRE_POST = ['PRE', 'POST'] as const;

/** FX type enum for slots 1-4 (send/return effects). 61 types, index 0-60. */
export const FX_TYPE_VALUES = [
  'HALL',  // 0  — Hall Reverb
  'AMBI',  // 1  — Ambience Reverb
  'RPLT',  // 2  — Rich Plate Reverb
  'ROOM',  // 3  — Room Reverb
  'CHAM',  // 4  — Chamber Reverb
  'PLAT',  // 5  — Plate Reverb
  'VREV',  // 6  — Vintage Reverb
  'VRM',   // 7  — Vintage Room
  'GATE',  // 8  — Gated Reverb
  'RVRS',  // 9  — Reverse Reverb
  'DLY',   // 10 — Stereo Delay
  '3TAP',  // 11 — 3-Tap Delay
  '4TAP',  // 12 — 4-Tap Delay
  'CRS',   // 13 — Chorus
  'FLNG',  // 14 — Flanger
  'PHAS',  // 15 — Phaser
  'DIMC',  // 16 — Dimensional Chorus
  'FILT',  // 17 — Stereo Filter
  'ROTA',  // 18 — Rotary Speaker
  'PAN',   // 19 — Tremolo/Panner
  'SUB',   // 20 — Suboctaver
  'D/RV',  // 21 — Delay + Reverb
  'CR/R',  // 22 — Chorus + Reverb
  'FL/R',  // 23 — Flanger + Reverb
  'D/CR',  // 24 — Delay + Chorus
  'D/FL',  // 25 — Delay + Flanger
  'MODD',  // 26 — Modulation Delay
  'GEQ2',  // 27 — Dual Graphic EQ
  'GEQ',   // 28 — Stereo Graphic EQ
  'TEQ2',  // 29 — True Dual Graphic EQ
  'TEQ',   // 30 — True Stereo Graphic EQ
  'DES2',  // 31 — Dual De-Esser
  'DES',   // 32 — Stereo De-Esser
  'P1A',   // 33 — Stereo Pultec EQ
  'P1A2',  // 34 — Dual Pultec EQ
  'PQ5',   // 35 — Stereo Midrange EQ
  'PQ5S',  // 36 — Dual Midrange EQ
  'WAVD',  // 37 — Wave Designer
  'LIM',   // 38 — Stereo Precision Limiter
  'CMB',   // 39 — Stereo Combinator
  'CMB2',  // 40 — Dual Combinator
  'FAC',   // 41 — Stereo Fair Compressor
  'FAC1M', // 42 — Mono Fair Compressor
  'FAC2',  // 43 — Dual Fair Compressor
  'LEC',   // 44 — Stereo Leisure Compressor
  'LEC2',  // 45 — Dual Leisure Compressor
  'ULC',   // 46 — Stereo UltiComp
  'ULC2',  // 47 — Dual UltiComp
  'ENH2',  // 48 — Dual Enhancer
  'ENH',   // 49 — Stereo Enhancer
  'EXC2',  // 50 — Dual Exciter
  'EXC',   // 51 — Stereo Exciter
  'IMG',   // 52 — Stereo Imager
  'EDI',   // 53 — Edison EX1
  'SON',   // 54 — Sound Maxer
  'AMP2',  // 55 — Dual Guitar Amp
  'AMP',   // 56 — Stereo Guitar Amp
  'DRV2',  // 57 — Dual Tube Stage
  'DRV',   // 58 — Stereo Tube Stage
  'PIT2',  // 59 — Dual Pitch Shifter
  'PIT',   // 60 — Stereo Pitch Shifter
] as const;

/** FX type enum for X32 slots 5-8 (insert-only effects). 34 types, index 0-33. */
export const FX_INSERT_TYPE_VALUES = [
  'GEQ2',  // 0  — Dual Graphic EQ
  'GEQ',   // 1  — Stereo Graphic EQ
  'TEQ2',  // 2  — True Dual Graphic EQ
  'TEQ',   // 3  — True Stereo Graphic EQ
  'DES2',  // 4  — Dual De-Esser
  'DES',   // 5  — Stereo De-Esser
  'P1A',   // 6  — Stereo Pultec EQ
  'P1A2',  // 7  — Dual Pultec EQ
  'PQ5',   // 8  — Stereo Midrange EQ
  'PQ5S',  // 9  — Dual Midrange EQ
  'WAVD',  // 10 — Wave Designer
  'LIM',   // 11 — Stereo Precision Limiter
  'FAC',   // 12 — Stereo Fair Compressor
  'FAC1M', // 13 — Mono Fair Compressor
  'FAC2',  // 14 — Dual Fair Compressor
  'LEC',   // 15 — Stereo Leisure Compressor
  'LEC2',  // 16 — Dual Leisure Compressor
  'ULC',   // 17 — Stereo UltiComp
  'ULC2',  // 18 — Dual UltiComp
  'ENH2',  // 19 — Dual Enhancer
  'ENH',   // 20 — Stereo Enhancer
  'EXC2',  // 21 — Dual Exciter
  'EXC',   // 22 — Stereo Exciter
  'IMG',   // 23 — Stereo Imager
  'EDI',   // 24 — Edison EX1
  'SON',   // 25 — Sound Maxer
  'AMP2',  // 26 — Dual Guitar Amp
  'AMP',   // 27 — Stereo Guitar Amp
  'DRV2',  // 28 — Dual Tube Stage
  'DRV',   // 29 — Stereo Tube Stage
  'PHAS',  // 30 — Phaser
  'FILT',  // 31 — Stereo Filter
  'PAN',   // 32 — Tremolo/Panner
  'SUB',   // 33 — Suboctaver
] as const;

/** Card (X-USB) output routing is set per block of 8 outputs. */
export const CARD_ROUTING_BLOCKS = ['1-8', '9-16', '17-24', '25-32'] as const;

/** Sources a card output block can carry; "AN" = local XLR inputs before any channel processing. */
export const CARD_ROUTING_SOURCES = [
  'AN1-8', 'AN9-16', 'AN17-24', 'AN25-32',
  'A1-8', 'A9-16', 'A17-24', 'A25-32', 'A33-40', 'A41-48',
  'B1-8', 'B9-16', 'B17-24', 'B25-32', 'B33-40', 'B41-48',
  'CARD1-8', 'CARD9-16', 'CARD17-24', 'CARD25-32',
  'OUT1-8', 'OUT9-16', 'P161-8', 'P169-16', 'AUX1-6/Mon', 'AuxIN1-6/TB',
] as const;

/** Sources an input block (`/config/routing/IN/1-8`, and its PLAY twin) can take: local, AES50 A/B or the card. */
export const INPUT_ROUTING_SOURCES = CARD_ROUTING_SOURCES.slice(0, 20);

/** Which input routing the console uses: IN (record) or PLAY (playback), switched as a whole. */
export const ROUTING_SWITCH_VALUES = ['REC', 'PLAY'] as const;

export function pad2(n: number): string {
  return n.toString().padStart(2, '0');
}

export function pad3(n: number): string {
  return n.toString().padStart(3, '0');
}
