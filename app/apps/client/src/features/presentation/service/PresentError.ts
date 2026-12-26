/**
 * Why the screens didn't change: the church PC didn't answer, it hasn't got
 * what was asked for, or the account may not present; `failed` otherwise.
 */
export type PresentProblem = 'offline' | 'missing' | 'forbidden' | 'failed'

export class PresentError extends Error {
  readonly problem: PresentProblem

  constructor(problem: PresentProblem, message: string) {
    super(message)
    this.name = 'PresentError'
    this.problem = problem
  }
}

/** What the church PC's refusal means; no server behind it is `offline`. */
export function presentProblemOf(status: number): PresentProblem {
  if (status === 401 || status === 403) return 'forbidden'
  if (status === 404) return 'missing'
  return status === 502 || status === 503 ? 'offline' : 'failed'
}
