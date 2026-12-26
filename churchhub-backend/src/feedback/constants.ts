export const MESSAGE_MAX_LENGTH = 5000
export const SHORT_FIELD_MAX_LENGTH = 500
/** Text notes the user places on the picture. */
export const PICTURE_NOTES_MAX_COUNT = 30
export const PICTURE_NOTE_MAX_LENGTH = 300
export const PICTURE_MAX_BYTES = 5 * 1024 * 1024
/** Whole JSON body: a 5 MB picture is ~6.7 MB as base64, plus the text. */
export const FEEDBACK_BODY_MAX_BYTES = 8 * 1024 * 1024
/** Feedback is deleted this long after it was sent. */
export const FEEDBACK_KEPT_DAYS = 365
/** Feedback in one page of the admin panel's list. */
export const FEEDBACK_PAGE_SIZE = 50
