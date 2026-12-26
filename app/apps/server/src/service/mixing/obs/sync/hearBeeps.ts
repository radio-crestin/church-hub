import { detectBeeps } from './detectBeeps'
import { AUDIO_RATE, type SyncClip } from './readSyncClip'

export interface HeardBeeps {
  /** Seconds on the clip's timeline. */
  at: number[]
  snrDb: number
}

/** The beeps in a part of the clip's sound, `from` and `to` in seconds on its timeline (all of it without them). */
export function hearBeeps(
  { audio, audioStart }: SyncClip,
  beepHz: number,
  from = audioStart,
  to = Number.POSITIVE_INFINITY,
): HeardBeeps {
  const start = Math.max(0, Math.round((from - audioStart) * AUDIO_RATE))
  const part = audio.subarray(
    start,
    Math.min(audio.length, (to - audioStart) * AUDIO_RATE),
  )
  const { onsets, snrDb } = detectBeeps(part, AUDIO_RATE, beepHz)
  return {
    at: onsets.map((t) => audioStart + start / AUDIO_RATE + t),
    snrDb: Math.round(snrDb),
  }
}
