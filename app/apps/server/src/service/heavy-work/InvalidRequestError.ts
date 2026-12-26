/** What was sent can't be used: the job stops before it changes anything. */
export class InvalidRequestError extends Error {
  readonly status = 400

  constructor(message: string) {
    super(message)
    this.name = 'InvalidRequestError'
  }
}
