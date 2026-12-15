/**
 * A store call answered with an error status: `S3 <operation> failed:
 * <status> <code>`, never the object's key (it can name a church's path
 * secret). `status` tells a refusal (4xx) from a store that failed (5xx,
 * whose write may have landed anyway).
 */
export class StoreRequestError extends Error {
  constructor(
    operation: string,
    readonly status: number,
    code: string
  ) {
    super(`S3 ${operation} failed: ${status} ${code}`)
  }
}
