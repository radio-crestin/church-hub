/** What a person sent with the app's Feedback button, without its picture. */
export interface FeedbackMessage {
  /** Empty when only a picture or its notes were sent. */
  message: string
  /** Text notes placed on the picture, numbered 1, 2, ... in order. */
  pictureNotes: string[]
  /** For a reply; empty when the person gave none. */
  email: string
  /** The page the feedback is about, e.g. `/songs/12`. */
  route: string
  viewport: string
  osVersion: string
  appVersion: string
  /** The PostHog id the app's logs are stored under; empty when it sends none. */
  supportId: string
}

export interface FeedbackSubmission extends FeedbackMessage {
  /** A `data:image/(jpeg|png|webp);base64,…` URL, or null without a picture. */
  picture: string | null
}

/** A stored message, as the admin panel lists it. */
export interface StoredFeedback extends FeedbackMessage {
  id: string
  /** Unix ms. */
  sentAt: number
  hasPicture: boolean
}
