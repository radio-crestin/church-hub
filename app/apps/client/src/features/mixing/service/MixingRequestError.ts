/**
 * An /api/mixing request the server refused: 400 bad change, 403 no
 * permission, 409 not connected (or an undo refused: `data` says why), 502
 * the console didn't take it. `code`: which refusal, for the app to say in
 * the person's language (the message is the server's English).
 */
export class MixingRequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly data?: unknown,
    readonly code?: string,
  ) {
    super(message)
    this.name = 'MixingRequestError'
  }
}
