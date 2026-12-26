import type { CheckPermission } from '../middleware/route-permissions'
import {
  dismissInterruptedSlide,
  getInterruptedSlide,
  resumeInterruptedSlide,
} from '../service/interrupted-slide'
import type { PresentationState } from '../service/presentation'

type HandleCors = (req: Request, res: Response) => Response

const PATH = '/api/presentation/interrupted'

/**
 * The slide that was on the screens when Church Hub stopped without being
 * closed: GET /api/presentation/interrupted reads it (null when none waits),
 * POST …/resume puts it back on the screens, DELETE lets it go.
 */
export function handleInterruptedSlideRoutes(
  req: Request,
  url: URL,
  handleCors: HandleCors,
  checkPermission: CheckPermission,
  onPresented: (state: PresentationState) => void,
): Response | null {
  const route = `${req.method} ${url.pathname}`
  if (
    route !== `GET ${PATH}` &&
    route !== `DELETE ${PATH}` &&
    route !== `POST ${PATH}/resume`
  )
    return null

  const permError = checkPermission('control_room.control')
  if (permError) return permError
  const json = (body: unknown, status = 200) =>
    handleCors(req, Response.json(body, { status }))

  if (req.method === 'GET') return json({ data: getInterruptedSlide() })

  if (req.method === 'DELETE') {
    dismissInterruptedSlide()
    return json({ data: null })
  }

  const state = resumeInterruptedSlide()
  // Put back from another page meanwhile, or older than a service by now.
  if (!state) return json({ error: 'No slide waits to be put back' }, 404)
  dismissInterruptedSlide()
  onPresented(state)
  return json({ data: state })
}
