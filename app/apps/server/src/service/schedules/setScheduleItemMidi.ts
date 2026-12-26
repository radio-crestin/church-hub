import { and, eq } from 'drizzle-orm'

import type { OperationResult } from './types'
import { getDatabase } from '../../db'
import { scheduleItems } from '../../db/schema'
import { createLogger } from '../../utils/logger'
import type { MusicTiming } from '../song-music'

const logger = createLogger('schedules')

/** A MIDI file for an item, with how it plays repeated until the last slide. */
export interface NewScheduleItemMidi {
  hash: string
  fileName: string
  /** The file's own length. */
  durationSeconds: number
  repeated: MusicTiming | null
}

function updateMidi(
  scheduleId: number,
  itemId: number,
  values: Partial<typeof scheduleItems.$inferInsert>,
): OperationResult {
  const updated = getDatabase()
    .update(scheduleItems)
    .set({ ...values, updatedAt: new Date() })
    .where(
      and(
        eq(scheduleItems.id, itemId),
        eq(scheduleItems.scheduleId, scheduleId),
        eq(scheduleItems.itemType, 'song'),
      ),
    )
    .returning({ id: scheduleItems.id })
    .all()
  if (updated.length > 0) return { success: true }
  logger.warning(`Song item ${itemId} not found in presentation ${scheduleId}`)
  return { success: false, error: 'Schedule item not found' }
}

/**
 * Attaches a MIDI file to a song item of a presentation (null takes it off).
 * It repeats until the last slide when its notes say how. It comes with its
 * own times: ones synced for another file would not fit it.
 */
export function setScheduleItemMidi(
  scheduleId: number,
  itemId: number,
  midi: NewScheduleItemMidi | null,
): OperationResult {
  logger.info(
    midi
      ? `Item ${itemId} plays MIDI ${midi.fileName} (${midi.hash.slice(0, 8)})`
      : `Item ${itemId} has no MIDI anymore`,
  )
  return updateMidi(scheduleId, itemId, {
    midiFile: midi?.hash ?? null,
    midiFileName: midi?.fileName ?? null,
    midiDurationSeconds: midi?.durationSeconds ?? null,
    midiVerseTimes: null,
    midiRepeated: midi?.repeated ? JSON.stringify(midi.repeated) : null,
    midiRepeatsVerses: Boolean(midi?.repeated),
  })
}

/** Saves the second each slide starts at with the file played once. */
export function setScheduleItemMidiVerseTimes(
  scheduleId: number,
  itemId: number,
  verseTimes: number[] | null,
): OperationResult {
  logger.info(
    `Item ${itemId} MIDI verse times: ${verseTimes ? verseTimes.join(', ') : 'split evenly'}`,
  )
  return updateMidi(scheduleId, itemId, {
    midiVerseTimes: verseTimes ? JSON.stringify(verseTimes) : null,
  })
}

/** Saves how the tune plays repeated, and plays it so from now on. */
export function setScheduleItemMidiRepeated(
  scheduleId: number,
  itemId: number,
  repeated: MusicTiming,
): OperationResult {
  logger.info(
    `Item ${itemId} MIDI plays ${repeated.parts.length} parts, verses at ${repeated.times.join(', ')}`,
  )
  return updateMidi(scheduleId, itemId, {
    midiRepeated: JSON.stringify(repeated),
    midiRepeatsVerses: true,
  })
}

/** Plays the tune repeated, or once; the times of both ways are kept. */
export function setScheduleItemMidiRepeatsVerses(
  scheduleId: number,
  itemId: number,
  repeats: boolean,
): OperationResult {
  logger.info(
    `Item ${itemId} MIDI plays ${repeats ? 'until the last slide' : 'once'}`,
  )
  return updateMidi(scheduleId, itemId, { midiRepeatsVerses: repeats })
}
