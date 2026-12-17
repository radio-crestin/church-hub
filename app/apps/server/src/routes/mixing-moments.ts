import { parseChangeFilter } from './mixing-change-filter'
import { readBody, timeOf } from './mixing-request'
import { MixingInputError } from '../service/mixing'
import { netChanges, restoreMoment } from '../service/mixing/tools'

/** /api/mixing/changes/diff and /moment: what changed over a span of the log, and going back to a moment. */
export async function answerMixingMoments(
  req: Request,
  url: URL,
  userId: number | null,
): Promise<Response | null> {
  switch (`${req.method} ${url.pathname}`) {
    case 'GET /api/mixing/changes/diff':
      return Response.json({ data: netChanges(parseChangeFilter(url)) })
    case 'POST /api/mixing/changes/moment': {
      const at = timeOf((await readBody(req)).at, 'at')
      if (at === undefined) throw new MixingInputError('Give an `at`')
      const result = await restoreMoment(at, {
        source: 'operator',
        reason: null,
        userId,
      })
      return Response.json({ data: result })
    }
    default:
      return null
  }
}
