import { getServiceMoment } from '../../../automations/mixer/serviceMoment'
import { getSongById } from '../../../songs/songs'
import { MixingInputError } from '../../console/mixingErrors'

/** The library song asked for, else the one the service is at now; its key (`String(id)`) and title. */
export function songOf(songId?: number): { key: string; title: string } {
  const id = songId ?? getServiceMoment().songId
  if (id === null || id === undefined) {
    throw new MixingInputError(
      'No song is on screen now: give songId (the library song).',
    )
  }
  const song = getSongById(id)
  if (!song) throw new MixingInputError(`No song with id ${id} in the library.`)
  return { key: String(id), title: song.title }
}
