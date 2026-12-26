import { eq } from 'drizzle-orm'

import { getDatabase } from '../../db'
import { scheduleItems } from '../../db/schema'
import type { MusicTiming } from '../song-music'

/** How the item's tune plays repeated, also while it plays once. */
export function getRepeatedMidi(itemId: number): MusicTiming | null {
  const item = getDatabase()
    .select({ repeated: scheduleItems.midiRepeated })
    .from(scheduleItems)
    .where(eq(scheduleItems.id, itemId))
    .get()
  return item?.repeated ? (JSON.parse(item.repeated) as MusicTiming) : null
}
