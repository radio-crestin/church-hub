import { readStage } from './readStage'
import type { RoomSingerChanges } from './takeSongSingerChanges'
import { upsertStage } from './upsertStage'
import { emitMixingEvent } from '../mixingEvents'

const same = (a: { micId: string; song?: string }, b: typeof a) =>
  a.micId === b.micId && a.song === b.song

/** Puts singer changes taken moments ago back on their rooms' stages, unless one was set for that mic and song since. */
export function putBackSingerChanges(taken: RoomSingerChanges[]): void {
  for (const { roomId, changes } of taken) {
    const stage = readStage(roomId)
    const back = changes.filter(
      (c) => !stage.singerChanges.some((now) => same(now, c)),
    )
    stage.singerChanges = [...stage.singerChanges, ...back]
    upsertStage({ ...stage, updatedAt: Date.now() })
  }
  if (taken.length > 0) emitMixingEvent({ type: 'stage' })
}
