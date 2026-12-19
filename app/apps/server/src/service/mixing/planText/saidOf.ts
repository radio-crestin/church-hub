import type { PlanText } from './planText'

/** What a failure says to a person in the app (a SaidError's, a MixingInputError's), if it says it. */
export function saidOf(error: unknown): PlanText | undefined {
  if (!(error instanceof Error) || !('said' in error)) return undefined
  return (error as { said?: PlanText }).said
}
