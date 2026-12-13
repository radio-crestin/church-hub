import { logToFile } from './fileLogger'
import { captureException } from './posthog'

/** A stack's code lines only, without its message. */
const framesOf = (stack = '') =>
  stack
    .split('\n')
    .filter((line) => /^\s+at /.test(line))
    .join('\n')

/**
 * A request the server failed on, from any device (a declined phone's
 * too): the whole error in the local log; to PostHog, under the computer's
 * own answer, only its type, the status and where in the code it failed,
 * never its message, which may quote what the request carried.
 */
export function reportRequestError(error: unknown, status: number): void {
  const err = error instanceof Error ? error : new Error(String(error))
  logToFile('fetch-error-handler', 'error', err.message, {
    stack: err.stack,
    status,
  })
  const reported = new Error(err.name)
  reported.name = err.name
  reported.stack = `${err.name}\n${framesOf(err.stack)}`
  captureException(reported, { source: 'fetch-error-handler', status })
}
