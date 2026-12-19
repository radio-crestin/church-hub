/** A request the proposals can't take, with the HTTP status it answers. */
export class ProposalError extends Error {
  constructor(
    readonly status: 400 | 403 | 404 | 409 | 429,
    message: string,
    readonly retryAfter?: number,
  ) {
    super(message)
    this.name = 'ProposalError'
  }
}
