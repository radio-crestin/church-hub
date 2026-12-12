/** A webhook save with a field the server can't use; the message says which. */
export class InvalidWebhookError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'InvalidWebhookError'
  }
}
