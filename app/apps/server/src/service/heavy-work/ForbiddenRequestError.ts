/** Who sent it may not do what it asks: the job stops before it changes anything. */
export class ForbiddenRequestError extends Error {
  readonly status = 403

  constructor(missing: string) {
    super(`Missing permission: ${missing}`)
    this.name = 'ForbiddenRequestError'
  }
}
