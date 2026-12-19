import { gainTarget } from './gainTarget'
import type { GainInput, GainSuggestion } from './gainTypes'

/** The loudest a gain may put a peak. */
export const PEAK_LIMIT_DBFS = -6
/** Loud parts under this are the channel's noise floor, not a source: no gain is suggested from them. */
export const NOISE_P99_DBFS = -60
/** The most one move changes a gain. */
export const MAX_MOVE_DB = 6
const GAIN_RANGE: [number, number] = [-12, 60]

const half = (db: number) => Math.round(db * 2) / 2
const signed = (db: number) => `${db > 0 ? '+' : ''}${db} dB`
const tenth = (db: number) => Math.round(db * 10) / 10

/**
 * The gain for one input from what it recorded: its 99th percentile into the role's target (the middle of it, when
 * outside), lowered when the peak would land above -6 dBFS, relative to the gain at recording time; at most 6 dB from
 * today's gain in one move. Without the recording-time gain, today's is taken (with a warning).
 */
export function suggestGain(input: GainInput): GainSuggestion {
  const target = gainTarget(input.role)
  const warnings: string[] = []
  const then = input.gainThenDb ?? input.gainNowDb ?? null
  const now = input.gainNowDb ?? null
  if (input.gainThenDb === undefined) {
    warnings.push(
      now === null
        ? "Neither the gain when it was recorded nor today's is known: the change is relative to whatever it was then."
        : "The gain when it was recorded isn't known (an imported session): the suggestion assumes it hasn't changed since. Ask the user what it was.",
    )
  }
  let wanted = 0
  let why: string
  if (input.p99Dbfs < NOISE_P99_DBFS) {
    why = `its loud parts (99th percentile) at ${input.p99Dbfs} dBFS, the noise floor: nothing played on it, so its gain can't be judged from this recording`
  } else if (input.p99Dbfs > target[1] || input.p99Dbfs < target[0]) {
    wanted = (target[0] + target[1]) / 2 - input.p99Dbfs
    why = `its loud parts (99th percentile) at ${input.p99Dbfs} dBFS, the target ${target[0]} to ${target[1]}`
  } else {
    why = `its loud parts (99th percentile) at ${input.p99Dbfs} dBFS, in the target ${target[0]} to ${target[1]}`
  }
  if (input.peakDbfs + wanted > PEAK_LIMIT_DBFS) {
    wanted = PEAK_LIMIT_DBFS - input.peakDbfs
    why += `; the peak (${input.peakDbfs} dBFS) may not land above ${PEAK_LIMIT_DBFS}`
  }
  const wantedGain =
    then === null
      ? null
      : Math.min(GAIN_RANGE[1], Math.max(GAIN_RANGE[0], half(then + wanted)))
  const fullMove =
    wantedGain === null || then === null
      ? half(wanted)
      : half(wantedGain - (now ?? then))
  const move =
    Math.abs(fullMove) < 1
      ? 0
      : Math.sign(fullMove) * Math.min(MAX_MOVE_DB, Math.abs(fullMove))
  const remaining = move === 0 ? 0 : half(fullMove - move)
  const base = now ?? then
  const suggested = base === null ? null : half(base + move)
  const peakNow =
    now === null || then === null ? null : tenth(input.peakDbfs + now - then)
  // `then` is null only when no gain at all is known: the change is then relative to the recording.
  const peakAfter = tenth(
    input.peakDbfs +
      (suggested === null || then === null ? move : suggested - then),
  )
  if (
    wantedGain !== null &&
    then !== null &&
    wantedGain !== half(then + wanted)
  ) {
    warnings.push(`The gain stops at ${wantedGain} dB (the preamp's range).`)
  }
  if (remaining) {
    warnings.push(
      `The 6 dB limit: ${signed(remaining)} more after checking this move.`,
    )
  }
  const reason =
    `From ${input.from}: ${why}${then !== null ? ` at ${then} dB gain` : ''}` +
    (peakNow !== null && peakNow !== input.peakDbfs
      ? `; at today's ${now} dB it would peak at ${peakNow} dBFS`
      : '') +
    (move === 0
      ? '. Leave it.'
      : `. ${move < 0 ? 'Lower' : 'Raise'} it ${Math.abs(move)} dB${suggested !== null ? ` to ${suggested} dB` : ''}: the peak lands at ${peakAfter} dBFS.`)
  return {
    channel: input.channel,
    name: input.name,
    role: input.role,
    targetDbfs: target,
    peakDbfs: input.peakDbfs,
    p99Dbfs: input.p99Dbfs,
    gainThenDb: input.gainThenDb ?? null,
    gainNowDb: now,
    peakNowDbfs: peakNow,
    suggestedGainDb: suggested,
    changeDb: move,
    remainingDb: remaining,
    headroomDb: tenth(-peakAfter),
    reason,
    warnings,
  }
}
