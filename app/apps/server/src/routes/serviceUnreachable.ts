import { createLogger } from '../utils/logger'
import { toErrorMessage } from '../utils/toErrorMessage'

const logger = createLogger('backend')

/**
 * The answer to an action that needs Church Hub's backend while it doesn't
 * answer: 503 `service_unreachable`, which the app shows as "the service
 * isn't responding, try again later" next to the button.
 */
export function serviceUnreachable(error: unknown): Response {
  logger.warning(`Backend not answering an action: ${toErrorMessage(error)}`)
  return Response.json({ error: 'service_unreachable' }, { status: 503 })
}
