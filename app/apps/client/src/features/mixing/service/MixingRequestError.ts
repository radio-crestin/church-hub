import type { PlanText } from '../types'

/** What the server says about a refusal besides its English message. */
export interface MixingRefusal {
  /** Which refusal, for the app to say in the person's language. */
  code?: string
  /** `audio` when the audio process refused it, its message worded for people (in English). */
  source?: string
  /** What the server says to a person about it, in the app's language (utils/planText). */
  said?: PlanText
}

/**
 * An /api/mixing request the server refused: 400 bad change, 403 no
 * permission, 409 not connected (or an undo refused: `data` says why), 502
 * the console didn't take it. The message is the server's English; `code`,
 * `source` and `said` say it in the person's language when the server can.
 */
export class MixingRequestError extends Error {
  readonly code?: string
  readonly source?: string
  readonly said?: PlanText

  constructor(
    readonly status: number,
    message: string,
    readonly data?: unknown,
    refusal: MixingRefusal = {},
  ) {
    super(message)
    this.name = 'MixingRequestError'
    this.code = refusal.code
    this.source = refusal.source
    this.said = refusal.said
  }
}
