import { MixingInputError } from './mixingErrors'

/** A refused request's JSON body: the server's words, and the code the app translates when it has one. */
export function mixingErrorBody(error: unknown): {
  error: string
  code?: string
} {
  const message = error instanceof Error ? error.message : String(error)
  return error instanceof MixingInputError && error.code
    ? { error: message, code: error.code }
    : { error: message }
}
