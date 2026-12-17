/** A terminal request that can't be done as asked (a 400 or 404, with its reason). */
export class TerminalError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 404 | 409 = 400,
  ) {
    super(message)
    this.name = 'TerminalError'
  }
}
