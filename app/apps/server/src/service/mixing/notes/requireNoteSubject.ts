import type { NoteInput } from './types'
import { MixingInputError } from '../console/mixingErrors'
import { requireBand, requireBandSong, requirePerformer } from '../performers'

/** The performer, band and band song a note names exist; a band song needs its band. */
export function requireNoteSubject(input: NoteInput): void {
  if (input.performerId !== undefined) requirePerformer(input.performerId)
  if (input.bandSongId !== undefined && input.bandId === undefined)
    throw new MixingInputError("A band song's note needs its bandId too")
  if (input.bandId !== undefined && input.bandSongId !== undefined)
    requireBandSong(input.bandId, input.bandSongId)
  else if (input.bandId !== undefined) requireBand(input.bandId)
}
