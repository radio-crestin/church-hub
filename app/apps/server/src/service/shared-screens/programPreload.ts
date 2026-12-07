import { addBlob } from './blobs'
import type { Blobs } from './types'
import { presentedSongSlides } from '../presentation/presentedSongSlides'
import type { PresentationState } from '../presentation/types'
import { stepEntries, stepVerses } from '../schedule-automation/stepContent'
import { flattenScheduleItems } from '../schedules/flattenScheduleItems'
import { getScheduleById } from '../schedules/getSchedules'
import type { ScheduleItem } from '../schedules/types'

/** A program's blobs are built again after this long (a song edited since). */
const FRESH_MS = 60_000

let cached: { key: string; at: number; blobs: Blobs } | null = null

/** The large part an item shows, as the projection will (blobs.ts LARGE_KEYS). */
function itemContent(item: ScheduleItem): unknown[] | null {
  if (item.itemType === 'song' && item.songId) {
    return presentedSongSlides(item.songId)
  }
  if (item.itemType === 'bible_passage') return stepVerses(item)
  if (item.slideType === 'versete_tineri' || item.itemType === 'verses') {
    return stepEntries(item)
  }
  return null
}

function programBlobs(scheduleId: number): Blobs {
  const schedule = getScheduleById(scheduleId)
  const key = `${scheduleId}:${schedule?.updatedAt}`
  if (cached?.key === key && Date.now() - cached.at < FRESH_MS) {
    return cached.blobs
  }
  const blobs: Blobs = new Map()
  for (const item of flattenScheduleItems(schedule?.items ?? [])) {
    const content = itemContent(item)
    if (content && content.length > 0) addBlob(blobs, content)
  }
  cached = { key, at: Date.now(), blobs }
  return blobs
}

/**
 * While a program is on screen, every item's slides, verses and entries,
 * built exactly as they will be shown: viewers fetch them ahead, so the
 * next item comes up from what they hold, even on a poor connection.
 * Adds them to `blobs`; returns their hashes.
 */
export function programPreload(
  state: PresentationState,
  blobs: Blobs,
): string[] {
  const scheduleId = (
    state.temporaryContent?.data as { scheduleId?: number } | undefined
  )?.scheduleId
  if (!scheduleId) return []
  const program = programBlobs(scheduleId)
  for (const [hash, text] of program) blobs.set(hash, text)
  return [...program.keys()]
}
