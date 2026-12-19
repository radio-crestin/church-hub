/**
 * A dry run's room, as measure_speakers takes it (`simulate`, and per
 * speaker `simulateOverrides`): every field optional, the room's geometry
 * filling in the rest.
 */
export interface SimulationOverrides {
  /** Makes the synthesised noise and reverberation repeatable (default: from the speaker and mic ids). */
  seed?: number
  /** The mic's noise, RMS (dBFS; default -75). */
  noiseDbfs?: number
  /** The room's reverberation time (s; default the room's predicted RT60, else 0.45). */
  rt60?: number
  /** The sound card's latency, in every arrival (ms; default 3). */
  latencyMs?: number
  /** A delay set on this speaker's path, on top of its distance (ms). */
  extraDelayMs?: number
  /** -1: the speaker is wired inverted. */
  polarity?: 1 | -1
  /** This speaker louder or quieter than the others (dB). */
  gainDb?: number
  /** The speaker's distance to the mic (m; default from their positions, else 2.5). */
  distanceM?: number
  /** The speaker's low end (Hz; default 55, a sub's 25); null for none. */
  highpassHz?: number | null
  /** The speaker's top end (Hz; default 110 for a sub, none otherwise); null for none. */
  lowpassHz?: number | null
  /** First-order reflections off the walls, floor and ceiling of the room's dimensions (default true). */
  reflections?: boolean
}

/** One reflection: how much later than t = 0 it arrives and how loud. */
export interface Arrival {
  delayMs: number
  gain: number
}

/** The room as it was synthesised for one speaker at one mic position. */
export interface SimulatedSpeaker {
  seed: number
  distanceM: number
  /** When the direct sound reaches the mic after the sweep starts: latency, distance and extra delay (ms). */
  arrivalMs: number
  polarity: 1 | -1
  gainDb: number
  rt60: number
  noiseDbfs: number
  latencyMs: number
  extraDelayMs: number
  highpassHz: number | null
  lowpassHz: number | null
  /** How many reflections the impulse response has. */
  reflections: number
}
