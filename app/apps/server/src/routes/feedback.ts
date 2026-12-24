import { serviceUnreachable } from './serviceUnreachable'
import type { RequestContext } from '../middleware/types'
import { isServiceUnreachable } from '../service/backend'
import { relayFeedback } from '../service/feedback'
import { createLogger } from '../utils/logger'

const logger = createLogger('feedback')

/** A person, or this computer's own app: never a projector window or a screen link. */
const isSignedIn = (context: RequestContext | null) =>
  context !== null &&
  !context.screenLink &&
  (context.authType === 'app' || context.userId !== undefined)

/**
 * POST /api/feedback: a message, a marked-up picture of the page, or both,
 * from the app's Feedback button. Anyone signed in may send it.
 */
export async function handleFeedbackRoutes(
  req: Request,
  url: URL,
  context: RequestContext | null,
): Promise<Response | null> {
  if (url.pathname !== '/api/feedback' || req.method !== 'POST') return null
  if (!isSignedIn(context)) {
    return Response.json({ error: 'Sign in to send feedback' }, { status: 403 })
  }
  try {
    const { status, answer } = await relayFeedback(await req.text())
    if (status >= 400) logger.warning(`The backend refused feedback: ${status}`)
    return Response.json(answer, { status })
  } catch (error) {
    if (isServiceUnreachable(error)) return serviceUnreachable(error)
    throw error
  }
}
