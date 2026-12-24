import { SyncError } from '../sync/SyncError'
import { MESSAGE_MAX_LENGTH, SHORT_FIELD_MAX_LENGTH } from './constants'
import { readPicture } from './readPicture'
import { readPictureNotes } from './readPictureNotes'
import { readText } from './readText'
import type { FeedbackSubmission } from './types'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** The JSON body of `POST /feedback`, checked; 400 when it says nothing at all. */
export function parseFeedback(body: unknown): FeedbackSubmission {
  if (!body || typeof body !== 'object') {
    throw new SyncError(400, 'invalid_request', 'Body must be a JSON object')
  }
  const raw = body as Record<string, unknown>
  const short = (field: string) => readText(raw[field], field, SHORT_FIELD_MAX_LENGTH)
  const feedback: FeedbackSubmission = {
    message: readText(raw.message, 'message', MESSAGE_MAX_LENGTH),
    pictureNotes: readPictureNotes(raw.pictureNotes),
    email: short('email'),
    route: short('route'),
    viewport: short('viewport'),
    osVersion: short('osVersion'),
    appVersion: short('appVersion'),
    supportId: short('supportId'),
    picture: readPicture(raw.picture),
  }
  if (feedback.email && !EMAIL.test(feedback.email)) {
    throw new SyncError(400, 'invalid_request', 'email is invalid')
  }
  if (!feedback.message && !feedback.picture) {
    throw new SyncError(400, 'invalid_request', 'Add a message or a picture')
  }
  return feedback
}
