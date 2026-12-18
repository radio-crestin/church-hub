import type { SourceKind } from './types'

export interface StartingPoint {
  /** Where to start the channel's high-pass filter, Hz. */
  hpfHz: [number, number]
  watch: string
}

/** Where to start a channel's high-pass filter and what to listen for, by source kind. */
export const SOURCE_STARTING_POINTS: Record<SourceKind, StartingPoint> = {
  vocalist: {
    hpfHz: [80, 120],
    watch:
      'proximity boom 150-250 Hz, harshness 2-5 kHz, sibilance 5-8 kHz; compress 3:1 for an even level',
  },
  'guitar-amp': {
    hpfHz: [80, 100],
    watch:
      'mud 200-400 Hz, fizz above 6 kHz; a close dynamic on the cone edge is darker than on the centre',
  },
  'bass-amp': {
    hpfHz: [30, 40],
    watch:
      'boom 80-120 Hz, mud 200-300 Hz, definition 700 Hz-1.5 kHz; blend with the DI',
  },
  'acoustic-guitar': {
    hpfHz: [80, 120],
    watch:
      'body resonance 100-250 Hz feeds back first; notch it rather than boosting elsewhere',
  },
  piano: {
    hpfHz: [40, 60],
    watch:
      'boxiness 300-600 Hz from a closed lid; two mics need a polarity and time check',
  },
  keys: {
    hpfHz: [30, 40],
    watch: 'usually DI: keep it flat, check stereo pairs (L/R on two channels)',
  },
  'drum-kit': {
    hpfHz: [100, 200],
    watch: 'overheads: cymbal harshness 3-6 kHz; time-align to the snare',
  },
  drum: {
    hpfHz: [40, 100],
    watch:
      'kick 30-40 Hz HPF, snare and toms 60-100 Hz; gate toms, check top/bottom and in/out mic polarity',
  },
  'di-box': {
    hpfHz: [30, 40],
    watch: 'hum or buzz means a ground loop: try the DI ground lift',
  },
  playback: {
    hpfHz: [20, 30],
    watch: 'keep it flat; set the level from the playback device first',
  },
  other: { hpfHz: [60, 100], watch: 'start flat and listen' },
}
