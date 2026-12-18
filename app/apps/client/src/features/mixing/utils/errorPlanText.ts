import { MixingRequestError } from '../service/MixingRequestError'
import type { PlanText } from '../types'

/** The refusal in the person's language when the server said it (a 409's `data.text`, a PlanText). */
export function errorPlanText(error: unknown): PlanText | undefined {
  if (!(error instanceof MixingRequestError)) return undefined
  const text = (error.data as { text?: PlanText } | undefined)?.text
  return typeof text?.key === 'string' ? text : undefined
}
