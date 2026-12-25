import type { ScheduleItemMidi } from './types'
import { wholeFile } from '../midi-audio'
import type { MusicTiming } from '../song-music'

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
  if (record.midiRepeatsVerses && record.midiRepeated) {
    const repeated = JSON.parse(record.midiRepeated) as MusicTiming
    return {
      ...file,
      repeatsVerses: true,
      parts: repeated.parts,
      durationSeconds: repeated.seconds,
      verseTimes: repeated.times,
      timesSource: repeated.source,
    }
  }
  const once = wholeFile(file.hash, record.midiDurationSeconds ?? 0)
  return {
    ...file,
    repeatsVerses: false,
    parts: once.parts,
    durationSeconds: once.seconds,
    verseTimes: record.midiVerseTimes
      ? (JSON.parse(record.midiVerseTimes) as number[])
      : null,
    timesSource: record.midiVerseTimes ? 'ear' : 'even',
  }
}
