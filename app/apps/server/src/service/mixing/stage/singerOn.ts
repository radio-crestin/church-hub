import type { Stage } from './types'

export interface SingWhen {
  /** "<bandId>/<bandSongId>". */
  song?: string
  event?: string
}

/** Who sings on a mic: the singer for this song or event when one is set, else the usual one. */
export function singerOn(
  stage: Stage,
  micId: string,
  when: SingWhen = {},
): string | undefined {
  const forSong = when.song
    ? stage.singerChanges.find((c) => c.micId === micId && c.song === when.song)
    : undefined
  const forEvent = when.event
    ? stage.singerChanges.find(
        (c) => c.micId === micId && c.event === when.event && !c.song,
      )
    : undefined
  return (
    (forSong ?? forEvent)?.performerId ??
    stage.performers.find((l) => l.micIds.includes(micId))?.performerId
  )
}
