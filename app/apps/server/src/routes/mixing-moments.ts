import { parseChangeFilter } from './mixing-change-filter'
import { readBody, timeOf } from './mixing-request'
import { refuseSetupRestore } from './mixing-setting-access'
import type { CheckPermission } from '../middleware/route-permissions'
import { MixingInputError } from '../service/mixing'
import { withSetupTags } from '../service/mixing/changes/withSetupTags'
import { getMixingStatus } from '../service/mixing/console/consoleConnection'
import type { MixDiffEntry } from '../service/mixing/scenes/types'
import { netChanges, restoreMoment } from '../service/mixing/tools'

/** The log's diff with its setup tagged, while a console says what its addresses are. */
function tagged(entries: MixDiffEntry[]): MixDiffEntry[] {
  const { state, console } = getMixingStatus()
  return state === 'connected' && console
    ? withSetupTags(entries, console.kind)
    : entries
}

/** /api/mixing/changes/diff and /moment: what changed over a span of the log, and going back to a moment. */
export async function answerMixingMoments(
  req: Request,
  url: URL,
  userId: number | null,
  checkPermission: CheckPermission,
): Promise<Response | null> {
  switch (`${req.method} ${url.pathname}`) {
    case 'GET /api/mixing/changes/diff':
      return Response.json({ data: tagged(netChanges(parseChangeFilter(url))) })
    case 'POST /api/mixing/changes/moment': {
      const body = await readBody(req)
      const at = timeOf(body.at, 'at')
      if (at === undefined) throw new MixingInputError('Give an `at`')
      const withSetup = body.withSetup === true
      const refused = refuseSetupRestore({ withSetup }, checkPermission)
      if (refused) return refused
      const result = await restoreMoment(
        at,
        { source: 'operator', reason: null, userId },
        { withSetup },
      )
      return Response.json({ data: result })
    }
    default:
      return null
  }
}
