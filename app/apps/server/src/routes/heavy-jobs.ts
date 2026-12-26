import { requirePermission } from '../middleware/permissions'
import type { RequestContext } from '../middleware/types'
import { listHeavyJobs } from '../service/heavy-work/runHeavyJob'

/**
 * GET /api/heavy-jobs (logs.view): the heavy jobs at work now, each in a
 * process of its own, to see what a slow computer is busy with.
 */
export function handleHeavyJobsRoute(
  req: Request,
  url: URL,
  handleCors: (req: Request, res: Response) => Response,
  context: RequestContext | null,
): Response | null {
  if (req.method !== 'GET' || url.pathname !== '/api/heavy-jobs') return null
  if (!context) {
    return handleCors(
      req,
      Response.json({ error: 'Unauthorized' }, { status: 401 }),
    )
  }
  const denied = requirePermission('logs.view')(context)
  return handleCors(req, denied ?? Response.json({ data: listHeavyJobs() }))
}
