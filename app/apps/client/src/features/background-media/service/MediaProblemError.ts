/**
 * Why a gallery file can't be shown here: the church PC doesn't answer, it
 * hasn't got the file (or can't reach its copy), the account may not see it,
 * the file is broken, this device can't play its format, or it is too large
 * to bring to a phone.
 */
export type MediaProblem =
  | 'offline'
  | 'missing'
  | 'forbidden'
  | 'broken'
  | 'unsupported'
  | 'too_large'

export class MediaProblemError extends Error {
  readonly problem: MediaProblem

  constructor(problem: MediaProblem, message: string) {
    super(message)
    this.name = 'MediaProblemError'
    this.problem = problem
  }
}

const BY_STATUS: Record<number, MediaProblem> = {
  401: 'forbidden',
  403: 'forbidden',
  404: 'missing',
  410: 'missing',
  413: 'too_large',
  422: 'broken',
}

/** What the church PC's refusal of a file means; `offline` for the rest. */
export const mediaProblemOf = (status: number): MediaProblem =>
  BY_STATUS[status] ?? 'offline'
