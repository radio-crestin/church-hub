import { SyncError } from '../sync/SyncError'
import { PICTURE_NOTE_MAX_LENGTH, PICTURE_NOTES_MAX_COUNT } from './constants'
import { readText } from './readText'

/** The notes placed on the picture, in order, each on one line; blank ones are dropped. */
export function readPictureNotes(value: unknown): string[] {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value) || value.some((note) => typeof note !== 'string')) {
    throw new SyncError(400, 'invalid_request', 'pictureNotes must be a list of texts')
  }
  if (value.length > PICTURE_NOTES_MAX_COUNT) {
    throw new SyncError(400, 'invalid_request', `pictureNotes has more than ${PICTURE_NOTES_MAX_COUNT} notes`)
  }
  return value
    .map((note: string) => readText(note.replace(/\s+/g, ' '), 'a picture note', PICTURE_NOTE_MAX_LENGTH))
    .filter(Boolean)
}
