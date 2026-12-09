import { serviceUnreachable } from './serviceUnreachable'
import { isServiceUnreachable } from '../service/backend'
import type { createLogger } from '../utils/logger'
import { toErrorMessage } from '../utils/toErrorMessage'

/**
 * The answer to an action through the sync service that failed: the user's
 * own errors (`statusByError`, a code each), the service's refusals with
 * their status and code (429 rate_limited…), a service that doesn't answer
 * 503 service_unreachable, anything else 502 `failed`. Only codes reach
 * the client: an unexpected error's message is logged, never sent.
 */
export function syncServiceFailure(
  error: unknown,
  statusByError: Record<string, number>,
  logger: ReturnType<typeof createLogger>,
): Response {
  if (isServiceUnreachable(error)) return serviceUnreachable(error)
  const message = toErrorMessage(error)
  if (Object.hasOwn(statusByError, message)) {
    const status = statusByError[message]
    return Response.json({ error: message, code: message }, { status })
  }
  const refused = message.match(/^Sync service (4\d\d)(?: (\w+))?/)
  if (refused) {
    const code = refused[2] ?? 'refused'
    return Response.json({ error: code, code }, { status: Number(refused[1]) })
  }
  logger.error(`Sync service request failed: ${message}`)
  return Response.json({ error: 'failed', code: 'failed' }, { status: 502 })
}
