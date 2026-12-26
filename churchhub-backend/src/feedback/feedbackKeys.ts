import { randomId } from '../sync/randomId'

/**
 * Where feedback lives in the private backup bucket: the message and its
 * picture apart, so the list is read without the pictures.
 */
export const FEEDBACK_PREFIX = 'feedback/'
export const MESSAGES_PREFIX = `${FEEDBACK_PREFIX}messages/`
const PICTURES_PREFIX = `${FEEDBACK_PREFIX}pictures/`

/** Ids sort newest first: the time counts down from this. */
const LAST_MS = 9_999_999_999_999
export const FEEDBACK_ID = /^\d{13}-[A-Za-z0-9_-]{16}$/

export const newFeedbackId = (now: number) =>
  `${String(LAST_MS - now).padStart(13, '0')}-${randomId(12)}`

export const messageKey = (id: string) => `${MESSAGES_PREFIX}${id}.json`
export const pictureKey = (id: string) => `${PICTURES_PREFIX}${id}.json`
