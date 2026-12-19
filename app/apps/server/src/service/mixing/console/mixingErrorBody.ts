import {
  MixingConflictError,
  MixingInputError,
  MixingNotConnectedError,
} from './mixingErrors'
import { AudioProcessError } from '../audio/audioProcessError'
import { type PlanText, text } from '../planText/planText'
import { saidOf } from '../planText/saidOf'

/** What a refusal says to a person, when it says it: its own text, a conflict's, or no console connected. */
function saidFor(error: unknown): PlanText | undefined {
  if (error instanceof MixingConflictError) return error.text
  if (error instanceof MixingNotConnectedError) return text('notConnected')
  return saidOf(error)
}

/**
 * A refused request's JSON body: the server's English for agents, and what
 * the app says in the person's language when it can: `data.text` (a PlanText,
 * the shared refusal shape), else `code` (a refusal it knows by name).
 * `source` is `audio` when the audio process refused it, in words worded for people.
 */
export function mixingErrorBody(error: unknown): {
  error: string
  code?: string
  source?: 'audio'
  data?: { text: PlanText }
} {
  const message = error instanceof Error ? error.message : String(error)
  const said = saidFor(error)
  const code = error instanceof MixingInputError ? error.code : undefined
  return {
    error: message,
    ...(code && { code }),
    ...(said && { data: { text: said } }),
    ...(error instanceof AudioProcessError && { source: 'audio' as const }),
  }
}
