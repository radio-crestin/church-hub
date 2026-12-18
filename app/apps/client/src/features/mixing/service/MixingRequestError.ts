import type { PlanText } from '../types'

/**
 * An /api/mixing request the server refused: 400 bad change, 403 no
 * permission, 409 not connected (or an undo refused: `data` says why), 502
 * the console didn't take it. `source` is `audio` when the audio process
 * refused it, its message worded for people (in English). `said`: what the
 * server says to a person about it, in the app's language (utils/planText).
 */
export class MixingRequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly data?: unknown,
    readonly source?: string,
    readonly said?: PlanText,
  ) {
    super(message)
    this.name = 'MixingRequestError'
  }
}
