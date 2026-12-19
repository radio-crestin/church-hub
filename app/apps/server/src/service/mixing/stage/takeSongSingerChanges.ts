import { readStage } from './readStage'
import type { SingerChange } from './types'
import { upsertStage } from './upsertStage'
import { getDatabase } from '../../../db'
import { mixingStages } from '../../../db/schema/mixing-stage'
import { emitMixingEvent } from '../mixingEvents'

/** The singer changes a room's stage had for some songs. */
export interface RoomSingerChanges {
  roomId: string
  changes: SingerChange[]
}

/**
 * Takes off every room's stage the singer changes for songs that are gone
 * (`gone(song)`, the song as "<bandId>/<bandSongId>"), and returns them so an
 * Undo can put them back.
 */
export function takeSongSingerChanges(
  gone: (song: string) => boolean,
): RoomSingerChanges[] {
  const rooms = getDatabase()
    .select({ roomId: mixingStages.roomId })
    .from(mixingStages)
    .all()
  const taken = rooms.flatMap(({ roomId }): RoomSingerChanges[] => {
    const stage = readStage(roomId)
    const changes = stage.singerChanges.filter(
      (c) => c.song !== undefined && gone(c.song),
    )
    if (changes.length === 0) return []
    stage.singerChanges = stage.singerChanges.filter(
      (c) => !changes.includes(c),
    )
    upsertStage({ ...stage, updatedAt: Date.now() })
    return [{ roomId, changes }]
  })
  if (taken.length > 0) emitMixingEvent({ type: 'stage' })
  return taken
}
