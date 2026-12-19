import { biquadFilter } from './biquadFilter'
import { seededNoise } from './seededNoise'
import { DIRECT_AT_1M } from './simulationFor'
import type { Arrival, SimulatedSpeaker } from './types'

/** 60 dB of decay, as a natural log: the amplitude falls by e^(-LN_1000 · t / RT60). */
const LN_1000 = Math.log(1000)
/** The diffuse sound starts at least this long after the direct sound (ms). */
const MIN_TAIL_GAP_MS = 2
/** The echoes grow dense enough to be diffuse over this long after the first reflection (ms). */
const BUILD_UP_MS = 20
/** A room with no dimensions: a small church's volume (m³). */
const UNKNOWN_VOLUME_M3 = 1000
/** A speaker's directivity factor: it sends most of its sound forward. */
const DIRECTIVITY = 4

/**
 * The reverberation's RMS per sample where it starts: its whole energy
 * (σ² · fs · RT60 / (2 · ln 1000)) equals the direct sound's at the room's
 * critical distance (0.057 · √(Q · V / RT60)), so nearer the speaker the
 * direct sound dominates and further away the room does.
 */
function tailRms(
  at1m: number,
  rt60: number,
  volumeM3: number,
  sampleRate: number,
): number {
  const criticalM = 0.057 * Math.sqrt((DIRECTIVITY * volumeM3) / rt60)
  return (at1m / criticalM) * Math.sqrt((2 * LN_1000) / (sampleRate * rt60))
}

/**
 * The room's impulse response for one speaker, `seconds` long from the
 * sweep's start, as a sweep's deconvolution would give it but with no mic
 * noise: the direct sound and the reflections as single samples, the
 * reverberation as noise decaying by 60 dB over the RT60 from the first
 * reflection on (tailRms), all through the speaker's band and its polarity.
 */
export function synthesizeIr(
  spec: SimulatedSpeaker,
  direct: Arrival,
  reflections: Arrival[],
  sampleRate: number,
  seconds: number,
  /** The room's volume (m³), when its dimensions are known. */
  volumeM3: number | null,
): Float32Array {
  const length = Math.ceil(seconds * sampleRate)
  const ir = new Float32Array(length)
  // The diffuse sound starts at the first reflection (never on the direct sound itself) and builds up.
  const tailMs = Math.max(
    direct.delayMs + MIN_TAIL_GAP_MS,
    reflections.length > 0 ? Math.min(...reflections.map((r) => r.delayMs)) : 0,
  )
  const onset = Math.round((tailMs / 1000) * sampleRate)
  const buildUp = (BUILD_UP_MS / 1000) * sampleRate
  const tail = seededNoise(spec.seed, length)
  const tailGain = tailRms(
    DIRECT_AT_1M * 10 ** (spec.gainDb / 20),
    spec.rt60,
    volumeM3 ?? UNKNOWN_VOLUME_M3,
    sampleRate,
  )
  for (let i = onset; i < length; i++) {
    const t = (i - onset) / sampleRate
    const density = Math.min(1, (i - onset) / buildUp)
    ir[i] =
      (tail[i] ?? 0) * tailGain * density * Math.exp((-LN_1000 * t) / spec.rt60)
  }
  for (const arrival of [direct, ...reflections]) {
    const at = Math.round((arrival.delayMs / 1000) * sampleRate)
    if (at < length) ir[at] = (ir[at] ?? 0) + arrival.gain
  }
  if (spec.highpassHz !== null)
    biquadFilter(ir, 'highpass', spec.highpassHz, sampleRate)
  if (spec.lowpassHz !== null)
    biquadFilter(ir, 'lowpass', spec.lowpassHz, sampleRate)
  if (spec.polarity === -1)
    for (let i = 0; i < length; i++) ir[i] = -(ir[i] ?? 0)
  return ir
}
