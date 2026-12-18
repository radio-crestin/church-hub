/**
 * OBS refused a request: obs-websocket's status code (604: the input has no
 * audio, 600: no such resource) and its comment.
 */
export class ObsRequestError extends Error {
  constructor(
    readonly requestType: string,
    readonly code: number,
    comment: string | undefined,
  ) {
    super(comment || `OBS refused ${requestType} (${code})`)
    this.name = 'ObsRequestError'
  }
}
