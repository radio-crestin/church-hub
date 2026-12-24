import { serviceUnreachable } from './serviceUnreachable'
import { isServiceUnreachable } from '../service/backend'
import { relayFeedback } from '../service/feedback'
import { createLogger } from '../utils/logger'

const logger = createLogger('feedback')

/**
 * POST /api/feedback: a message, a marked-up picture of the page, or both,
 * from the app's Feedback button. Anyone signed in may send it.
 */
export async function handleFeedbackRoutes(
  req: Request,
  url: URL,
): Promise<Response | null> {
  if (url.pathname !== '/api/feedback' || req.method !== 'POST') return null
  try {
    const { status, answer } = await relayFeedback(await req.text())
    if (status >= 400) logger.warning(`The backend refused feedback: ${status}`)
    return Response.json(answer, { status })
  } catch (error) {
    if (isServiceUnreachable(error)) return serviceUnreachable(error)
    throw error
  }
}
