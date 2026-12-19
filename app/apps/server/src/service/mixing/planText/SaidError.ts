import type { PlanText } from './planText'

/** A failure a person sees in the app: `message` for agents and the log, `said` in the app's language. */
export class SaidError extends Error {
  constructor(
    message: string,
    readonly said: PlanText,
  ) {
    super(message)
  }
}
