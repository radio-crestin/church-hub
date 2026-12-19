import { intoLabel, micLabel } from './ringOutLabels'
import type { RingOutRecord } from './types'

/** One line for the notes and the agent: what rang, what was set, the gain before feedback. */
export function summarizeRingOut(record: RingOutRecord): string {
  const { result } = record
  const what = `Ring-out of ${micLabel(record.micChannel)} into ${intoLabel(record.into)}`
  if (!result) return `${what}: running`
  const notches =
    result.notches
      .map((n) => `${n.hz} Hz ${n.gainDb} dB Q${n.q} (band ${n.band})`)
      .join(', ') || 'none'
  const standing = result.standing.length
    ? ` (not rings: ${result.standing.map((p) => `${p.hz} Hz ${p.why}`).join(', ')})`
    : ''
  const first =
    (result.firstRingDb === null
      ? 'nothing rang'
      : `first ring at ${result.firstRingDb} dB`) + standing
  const gained =
    result.gainedDb === null
      ? ''
      : `, ${result.gainedDb} dB more gain before feedback`
  return `${what} (raising the ${record.raise === 'send' ? "mic's send" : "mix's fader"}): ${first}; notches: ${notches}; stable to ${result.stableDb} dB${gained}; left at ${result.finalDb} dB (${result.stoppedBecause}${result.error ? `: ${result.error}` : ''}).`
}
