/** One meter reading: when it was taken (epoch ms) and what it read, dBFS. */
export interface Reading {
  atMs: number
  db: number
}

/** What a window of readings says about a channel. */
export interface LevelStats {
  peakDbfs: number
  /** Mean of the readings that had signal (gated): what the mic gives while the source sounds. */
  activeDbfs: number
  /** The channel with nothing on it: the window's lowest decile, or the readings before the source started. */
  noiseFloorDbfs: number
  /** The floor came from readings before the source started (a pre-roll). */
  floorFromPreRoll: boolean
  /** Share of the window that had signal, 0-1. Under STEADY_FRACTION the source came and went. */
  activeFraction: number
  /** Mean of every reading, pauses included: a secondary number only. */
  averageDbfs: number
}

/** Readings within this much of the window's peak count as signal… */
const ACTIVE_WINDOW_DB = 15
/** …and at least this far above the channel's own floor… */
const ABOVE_FLOOR_DB = 10
/** …but the floor never pushes the gate closer than this to the peak (steady pink noise has no range at all). */
const NEAREST_GATE_DB = 3
/** Under this share of the window with signal, the source came and went. */
export const STEADY_FRACTION = 0.3

/**
 * Gates a window of readings, so the pauses of a voice sample don't pull the
 * level 20 dB under what the mic really gives. `floorDbfs`: the channel's noise
 * floor when known from before the source started.
 */
export function levelStats(dbs: number[], floorDbfs?: number): LevelStats {
  if (dbs.length === 0) {
    return {
      peakDbfs: -90,
      activeDbfs: -90,
      noiseFloorDbfs: -90,
      floorFromPreRoll: floorDbfs !== undefined,
      activeFraction: 0,
      averageDbfs: -90,
    }
  }
  const peakDbfs = Math.max(...dbs)
  const noiseFloorDbfs = floorDbfs ?? lowestDecile(dbs)
  const gate = Math.max(
    peakDbfs - ACTIVE_WINDOW_DB,
    Math.min(noiseFloorDbfs + ABOVE_FLOOR_DB, peakDbfs - NEAREST_GATE_DB),
  )
  const active = dbs.filter((db) => db >= gate)
  return {
    peakDbfs,
    activeDbfs: active.length ? mean(active) : peakDbfs,
    noiseFloorDbfs,
    floorFromPreRoll: floorDbfs !== undefined,
    activeFraction: active.length / dbs.length,
    averageDbfs: mean(dbs),
  }
}

/** The floor from the readings before a moment (before the phone pressed Play); undefined with too few. */
export function floorBefore(
  readings: Reading[],
  beforeMs: number,
): number | undefined {
  const dbs = readings.filter((r) => r.atMs < beforeMs).map((r) => r.db)
  return dbs.length >= 3 ? lowestDecile(dbs) : undefined
}

/** The 10th percentile: the channel with nothing on it, ignoring the odd dropout. */
function lowestDecile(dbs: number[]): number {
  const sorted = [...dbs].sort((a, b) => a - b)
  return (
    sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.1))] ?? -90
  )
}

function mean(dbs: number[]): number {
  return dbs.reduce((sum, db) => sum + db, 0) / dbs.length
}

export function round1(value: number): number {
  return Math.round(value * 10) / 10
}
