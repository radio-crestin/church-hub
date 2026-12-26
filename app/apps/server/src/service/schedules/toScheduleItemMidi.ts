import type { ScheduleItemMidi } from './types'
import { wholeFile } from '../midi-audio'
import type { MusicTiming } from '../song-music'
import { timesPlayedOnce } from '../verse-timing'

interface MidiColumns {
  midiFile: string | null
  midiFileName: string | null
  midiDurationSeconds: number | null
  midiVerseTimes: string | null
  midiRepeated: string | null
  midiRepeatsVerses: boolean
}

/** An item's MIDI columns as the API sends them; null without a file. */
export function toScheduleItemMidi(
  record: MidiColumns,
): ScheduleItemMidi | null {
  if (!record.midiFile) return null
  const file = { hash: record.midiFile, fileName: record.midiFileName ?? '' }
  const repeated = record.midiRepeated
    ? (JSON.parse(record.midiRepeated) as MusicTiming)
    : null
  if (record.midiRepeatsVerses && repeated) {
    return {
      ...file,
      repeatsVerses: true,
      parts: repeated.parts,
      durationSeconds: repeated.seconds,
      verseTimes: repeated.times,
      timesSource: repeated.source,
    }
  }
  const { parts, seconds } = wholeFile(
    file.hash,
    record.midiDurationSeconds ?? 0,
  )
  const once = {
    ...file,
    repeatsVerses: false,
    parts,
    durationSeconds: seconds,
  }
  if (record.midiVerseTimes) {
    const byEar = JSON.parse(record.midiVerseTimes) as number[]
    return { ...once, verseTimes: byEar, timesSource: 'ear' }
  }
  // Known from how it repeats, unless that was a guess.
  if (repeated && repeated.source !== 'even') {
    const found = timesPlayedOnce(repeated, seconds)
    return { ...once, verseTimes: found, timesSource: 'found' }
  }
  return { ...once, verseTimes: null, timesSource: 'even' }
}
