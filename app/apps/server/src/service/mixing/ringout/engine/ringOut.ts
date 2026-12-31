import { safeLimits } from './safeLimits'
import type {
  LoopProbe,
  RingOutEvent,
  RingOutLimits,
  RingOutOptions,
  RingOutResult,
  RingOutStep,
  StopReason,
} from './types'
import { cameBack } from '../detect/cameBack'
import { detectFeedback } from '../detect/detectFeedback'
import { fellWithGain } from '../detect/fellWithGain'
import { loopRings } from '../detect/loopRings'
import { levelAt, medianOf } from '../detect/spectrumMath'
import type {
  FeedbackCandidate,
  SpectrumFrame,
  StandingPeak,
} from '../detect/types'
import { planNotch } from '../notches/planNotch'
import type { Notch } from '../notches/types'

/** Half the coarsest fader step (0.47 dB below -60 dB), so a level asked under the ceiling stays under it. */
const GRID_MARGIN_DB = 0.25
/** Frames read after a back-off (and after the gain goes up again for a moment), to hear whether a ring follows it. */
const CONFIRM_FRAMES = 3
/** A run never takes more steps than this, whatever happens. */
const MAX_STEPS = 400

const round1 = (value: number) => Math.round(value * 10) / 10

class SafetyAtStart extends Error {}

const STOP_REASONS: StopReason[] = [
  'stopped',
  'live',
  'timeout',
  'meters-stale',
]

/** Why an aborted run ended: the abort's reason when it names one. */
const abortedBecause = (signal: AbortSignal | undefined): StopReason =>
  STOP_REASONS.find((r) => r === signal?.reason) ?? 'stopped'

/**
 * Rings out one mic into one speaker mix: raise the gain in small steps, listen after each, and when a frequency rings
 * pull the gain back at once and notch it; stop at the limit, at too many notches, on the safety stop (the mic's meter
 * too high: the gain goes straight back to the start) or when aborted. Hardware-free: the console comes in as a probe.
 * Whatever happens, the gain ends at the safe level found or back at the start.
 */
export async function ringOut(
  probe: LoopProbe,
  requested: Partial<RingOutLimits> & { startDb: number },
  options: RingOutOptions = {},
): Promise<RingOutResult> {
  const limits = safeLimits(requested)
  const notches: Notch[] = []
  const events: RingOutEvent[] = []
  const steps: RingOutStep[] = []
  const standing: StandingPeak[] = []
  /** What the mic hears before the first raise: hum, a fan, the room. */
  const before: SpectrumFrame[] = []
  let level = limits.startDb
  let firstRingDb: number | null = null
  let stableDb = limits.startDb
  let safetyStops = 0
  let stoppedBecause: StopReason = 'reached-max'
  let error: string | undefined

  const result = (): RingOutResult => ({
    startDb: limits.startDb,
    firstRingDb,
    stableDb,
    finalDb: level,
    gainedDb:
      firstRingDb === null
        ? null
        : round1(stableDb - (firstRingDb - limits.stepDb)),
    notches,
    events,
    steps,
    standing,
    stoppedBecause,
    ...(error !== undefined && { error }),
    limits,
  })
  if (limits.startDb > limits.maxDb) {
    stoppedBecause = 'error'
    error = `The gain is already at ${limits.startDb} dB, above the limit of ${limits.maxDb} dB: nothing was changed`
    return result()
  }

  const set = async (db: number) => {
    // A fader's grid rounds to its nearest step, up as often as down: the ceiling is asked for a little under it.
    const asked = Math.min(db, limits.maxDb - GRID_MARGIN_DB)
    level = await probe.setLevel(asked)
    if (level > limits.maxDb + 1e-9)
      level = await probe.setLevel(asked - (level - asked) - 0.05)
  }
  const keepStanding = (peaks: StandingPeak[]) => {
    for (const p of peaks) {
      if (!standing.some((s) => Math.abs(Math.log2(s.hz / p.hz)) <= 1 / 12))
        standing.push(p)
    }
  }
  const readFrames = async (count: number) => {
    const frames: SpectrumFrame[] = []
    for (let i = 0; i < count; i++) {
      const reading = await probe.read()
      frames.push(reading.frame)
      if (reading.levelDbfs >= limits.maxLevelDbfs) break
    }
    return frames
  }
  /**
   * The rings that are the loop's: they fell once the gain came down (to where it is now) and, with `retryDb`, came
   * back when it went up there again for a moment, the gain then going down once more. The rest (a note sung or
   * played near the mic, a word) are kept as not the loop, and not notched.
   */
  const loopOnly = async (rings: FeedbackCandidate[], retryDb?: number) => {
    const backTo = level
    const after = await readFrames(CONFIRM_FRAMES)
    let loop = rings.filter((r) => fellWithGain(r, after))
    if (loop.length > 0 && retryDb !== undefined) {
      await set(retryDb)
      const again = await readFrames(CONFIRM_FRAMES)
      await set(backTo)
      loop = loop.filter((r) => cameBack(r, after, again))
    }
    keepStanding(
      rings
        .filter((r) => !loop.includes(r))
        .map((r) => ({
          hz: Math.round(r.hz),
          levelDb: round1(r.levelDb),
          beforeDb: round1(
            medianOf(before.map((f) => levelAt(f.hz, f.db, r.hz))),
          ),
          why: 'not the loop' as const,
        })),
    )
    return loop
  }
  /** Notches a ring (deepening the one there); false when it would need one more notch than allowed, or none deeper. */
  const addNotch = async (candidate: FeedbackCandidate, atDb: number) => {
    const { notch, deepened } = planNotch(candidate.hz, notches, options.notch)
    if (!deepened && notches.length >= limits.maxNotches) return false
    if (
      deepened &&
      notches.some((n) => n.band === notch.band && n.gainDb === notch.gainDb)
    )
      return false
    const written = await probe.notch(notch)
    const index = notches.findIndex((n) => n.band === written.band)
    if (index >= 0) notches[index] = written
    else notches.push(written)
    const event: RingOutEvent = {
      kind: 'ring',
      atDb,
      candidate,
      notch: written,
      deepened,
    }
    events.push(event)
    options.onProgress?.({ levelDb: level, event })
    return true
  }

  try {
    for (let i = 0; i < limits.framesPerStep; i++) {
      const reading = await probe.read()
      before.push(reading.frame)
      if (reading.levelDbfs >= limits.maxLevelDbfs) {
        events.push({
          kind: 'safety-stop',
          atDb: level,
          levelDbfs: round1(reading.levelDbfs),
          reason: `the mic is at ${reading.levelDbfs.toFixed(1)} dBFS before any raise (limit ${limits.maxLevelDbfs})`,
        })
        throw new SafetyAtStart()
      }
    }
    while (true) {
      if (options.signal?.aborted) {
        stoppedBecause = abortedBecause(options.signal)
        break
      }
      if (steps.length >= MAX_STEPS) {
        stoppedBecause = 'max-notches'
        break
      }
      const next = Math.round((level + limits.stepDb) * 100) / 100
      if (next > limits.maxDb + 1e-9) break
      await set(next)

      const frames: SpectrumFrame[] = []
      let peakDbfs = -Infinity
      let tripped: string | null = null
      for (let i = 0; i < limits.framesPerStep; i++) {
        if (options.signal?.aborted) break
        const reading = await probe.read()
        frames.push(reading.frame)
        peakDbfs = Math.max(peakDbfs, reading.levelDbfs)
        if (reading.levelDbfs >= limits.maxLevelDbfs) {
          tripped = `the mic reached ${reading.levelDbfs.toFixed(1)} dBFS (limit ${limits.maxLevelDbfs})`
          break
        }
        // A runaway shows within a few frames: don't wait for the rest of the step.
        if (
          i >= 2 &&
          loopRings(detectFeedback(frames, options.detect), before).rings.some(
            (c) => c.verdict === 'feedback',
          )
        )
          break
      }
      const heard = loopRings(detectFeedback(frames, options.detect), before)
      keepStanding(heard.standing)
      const rings = heard.rings
      const step = { levelDb: level, peakDbfs: round1(peakDbfs), rings }
      steps.push(step)
      options.onProgress?.({ levelDb: level, step })

      if (tripped) {
        const atDb = level
        await set(limits.startDb)
        safetyStops++
        const event: RingOutEvent = {
          kind: 'safety-stop',
          atDb,
          levelDbfs: round1(peakDbfs),
          reason: tripped,
        }
        events.push(event)
        options.onProgress?.({ levelDb: level, event })
        if (safetyStops >= limits.maxSafetyStops) {
          stoppedBecause = 'safety'
          break
        }
        // Notch what ran away, if it was heard and fell with the gain, then climb again from the start.
        // Not raised again to check: that level just tripped the safety stop.
        const [worst] = await loopOnly(rings.slice(0, 1))
        if (worst) firstRingDb ??= atDb
        if (worst && !(await addNotch(worst, atDb))) {
          stoppedBecause = 'max-notches'
          break
        }
        continue
      }
      if (rings.length === 0) {
        // Notches only lower the loop gain: a level that was stable stays stable.
        stableDb = Math.max(stableDb, level)
        continue
      }
      const atDb = level
      await set(atDb - limits.backOffDb)
      const loop = await loopOnly(rings, atDb)
      step.rings = loop
      if (loop.length === 0) {
        // Nothing the loop made: this level held, and the climb goes on from it.
        stableDb = Math.max(stableDb, atDb)
        await set(atDb)
        continue
      }
      firstRingDb ??= atDb
      let full = false
      for (const ring of loop) if (!(await addNotch(ring, atDb))) full = true
      if (full) {
        stoppedBecause = 'max-notches'
        break
      }
      if (limits.stopAtFirstRing) {
        stoppedBecause = 'first-ring'
        break
      }
    }
  } catch (e) {
    if (e instanceof SafetyAtStart) stoppedBecause = 'safety'
    else if (options.signal?.aborted)
      stoppedBecause = abortedBecause(options.signal)
    else {
      stoppedBecause = 'error'
      error = e instanceof Error ? e.message : String(e)
    }
  }

  const backToStart =
    limits.finish === 'start' ||
    ['error', 'safety', 'stopped', 'live', 'timeout', 'meters-stale'].includes(
      stoppedBecause,
    )
  const finalDb = backToStart
    ? limits.startDb
    : Math.max(limits.startDb, stableDb - limits.marginDb)
  try {
    await set(finalDb)
  } catch (e) {
    error ??= e instanceof Error ? e.message : String(e)
  }
  return result()
}
