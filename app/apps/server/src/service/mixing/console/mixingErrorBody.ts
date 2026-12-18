import {
  MixingConflictError,
  MixingInputError,
  MixingNotConnectedError,
} from './mixingErrors'
import { type PlanText, text } from '../planText/planText'

/**
 * A refused request's JSON body: the server's words, the code the app translates when it has one, and a refusal the
 * app says in the person's language (a PlanText, `data.text`): a conflict that named one, or no console connected.
 */
export function mixingErrorBody(error: unknown): {
  error: string
  code?: string
  data?: { text: PlanText }
} {
  const message = error instanceof Error ? error.message : String(error)
  const said =
    error instanceof MixingConflictError
      ? error.text
      : error instanceof MixingNotConnectedError
        ? text('notConnected')
        : undefined
  return {
    error: message,
    ...(error instanceof MixingInputError &&
      error.code && { code: error.code }),
    ...(said && { data: { text: said } }),
  }
}
