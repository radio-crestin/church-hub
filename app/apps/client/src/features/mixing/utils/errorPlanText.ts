import { MixingRequestError } from '../service/MixingRequestError'
import type { PlanText } from '../types'

/** The refusal in the person's language when the server said it (`said`, a PlanText). */
export function errorPlanText(error: unknown): PlanText | undefined {
  if (!(error instanceof MixingRequestError)) return undefined
  return typeof error.said?.key === 'string' ? error.said : undefined
}
