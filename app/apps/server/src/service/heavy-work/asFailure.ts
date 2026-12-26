import type { HeavyJobFailure } from './types'

const isPlain = (value: unknown) =>
  value === null || ['string', 'number', 'boolean'].includes(typeof value)

/**
 * An error as it travels between the server and a helper: with its own plain
 * fields only, as a request's or a response's object can't be sent.
 */
export function asFailure(error: unknown): HeavyJobFailure {
  if (!(error instanceof Error)) {
    return { name: 'Error', message: String(error), details: {} }
  }
  return {
    name: error.name,
    message: error.message,
    details: Object.fromEntries(
      Object.entries(error).filter(([, value]) => isPlain(value)),
    ),
  }
}
