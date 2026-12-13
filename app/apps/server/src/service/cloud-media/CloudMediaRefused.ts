/** The service refused a file (its status, code and details, e.g. quota numbers). */
export class CloudMediaRefused extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly details: Record<string, unknown> = {},
  ) {
    super(`Media refused: ${status} ${code}`)
    this.name = 'CloudMediaRefused'
  }
}
