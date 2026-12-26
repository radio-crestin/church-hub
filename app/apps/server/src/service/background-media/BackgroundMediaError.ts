/**
 * Expected failure of a background-media operation, carrying the HTTP status
 * the route answers with (400 bad id / empty body, 404 missing, 409 no cloud
 * storage or a conflict, 410 deleted, 413 too large or storage full, 415
 * unsupported type, 503 not downloaded yet) and, from the church's storage, its `code` and numbers
 * (e.g. `quota_exceeded` with usedBytes and quotaBytes).
 */
export class BackgroundMediaError extends Error {
  readonly status: number
  readonly details: Record<string, unknown>

  constructor(
    status: number,
    message: string,
    details: Record<string, unknown> = {},
  ) {
    super(message)
    this.name = 'BackgroundMediaError'
    this.status = status
    this.details = details
  }
}
