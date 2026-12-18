import { byTime } from './byTime'
import { changeLine } from './changeLine'
import { getTimeline } from './getTimeline'
import { stateOverview } from './stateOverview'
import { summarizeChanges } from './summarizeChanges'

const MAX_LINES = 200

export interface TimelineDigest {
  /** Each named strip at the start: mute, fader, pan, gate, comp, EQ, low cut. */
  initialState: string[]
  changeCount: number
  /** Each change in the range, at its time. */
  changes: string[]
  /** Per parameter: first → last value, how many times. */
  summary: string[]
  more: string
}

/**
 * How the console was set while a recording ran, in words: the start, each change in the range at its time, a
 * summary per parameter. Null when the recording has no mixer timeline (an import, or the console couldn't be read).
 * What recording_analyze's `mixer` shows.
 */
export function timelineDigest(
  recordingId: string,
  range: { fromMs?: number; toMs?: number } = {},
): TimelineDigest | null {
  const { state, changes } = getTimeline(recordingId)
  if (!state) return null
  const inRange = byTime(changes).filter(
    (c) =>
      (range.fromMs === undefined || c.t >= range.fromMs) &&
      (range.toMs === undefined || c.t <= range.toMs),
  )
  const lines = inRange.map(changeLine)
  return {
    initialState: stateOverview(state.lines, state.family),
    changeCount: inRange.length,
    changes:
      lines.length > MAX_LINES
        ? [
            ...lines.slice(0, MAX_LINES),
            `… ${lines.length - MAX_LINES} more: ask for a shorter stretch (fromMs/toMs), or format "data"`,
          ]
        : lines,
    summary: summarizeChanges(inRange).lines,
    more: 'recording_mixer_state gives the whole state at any moment; recording_mixer_diff compares two recordings.',
  }
}
