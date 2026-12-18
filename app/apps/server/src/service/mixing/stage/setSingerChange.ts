import { changeStage } from './changeStage'
import { requireStageMic } from './requireStageMic'
import type { SingerChange } from './types'
import { MixingInputError } from '../console/mixingErrors'

export interface SingerChangeInput {
  micId: string
  /** null: the usual singer again. */
  performerId: string | null
  /** "<bandId>/<bandSongId>". */
  song?: string
  event?: string
}

/** Someone else sings on a mic for a song or an event (null puts the usual singer back); returns every change. */
export function setSingerChange(
  roomId: string | undefined,
  input: SingerChangeInput,
): { change: SingerChange | null; singerChanges: SingerChange[] } {
  if (!input.song && !input.event)
    throw new MixingInputError(
      "A singer change is for a song or an event: give one (for good, change the performer's mics with room_link_performer)",
    )
  return changeStage(roomId, (stage) => {
    requireStageMic(stage, input.micId)
    const same = (c: SingerChange) =>
      c.micId === input.micId &&
      c.song === input.song &&
      c.event === input.event
    stage.singerChanges = stage.singerChanges.filter((c) => !same(c))
    const change: SingerChange | null =
      input.performerId === null
        ? null
        : {
            micId: input.micId,
            performerId: input.performerId,
            ...(input.song && { song: input.song }),
            ...(input.event && { event: input.event }),
          }
    if (change) stage.singerChanges.push(change)
    return { change, singerChanges: stage.singerChanges }
  })
}
