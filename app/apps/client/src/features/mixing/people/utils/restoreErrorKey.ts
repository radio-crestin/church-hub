import { MixingRequestError } from '../../service/MixingRequestError'
import { mixingErrorKey } from '../../utils/mixingErrorKey'

const KEY_BY_STATUS: Record<number, string> = {
  404: 'people.songs.undoExpired',
  409: 'people.songs.undoTaken',
}

/** Why a band song's Undo failed (`mixing` namespace): too late (10 minutes), or the band has the song again. */
export function restoreErrorKey(error: unknown): string {
  return (
    (error instanceof MixingRequestError && KEY_BY_STATUS[error.status]) ||
    mixingErrorKey(error)
  )
}
