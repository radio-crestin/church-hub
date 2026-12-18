import { readBody } from './mixing-request'
import { MixingInputError } from '../service/mixing'
import { watchStatus } from '../service/mixing/changes/watch/watchers'
import { watchConsole } from '../service/mixing/tools'

/** /api/mixing/watch: who watches the console (pages with Changes open, agents' leases). */
export async function answerMixingWatch(
  req: Request,
  url: URL,
): Promise<Response | null> {
  switch (`${req.method} ${url.pathname}`) {
    case 'GET /api/mixing/watch':
      return Response.json({ data: watchStatus() })
    case 'POST /api/mixing/watch': {
      const { holder, seconds } = await readBody(req)
      if (
        typeof holder !== 'string' ||
        holder === '' ||
        typeof seconds !== 'number'
      ) {
        throw new MixingInputError('Give a `holder` and `seconds` (0 stops)')
      }
      watchConsole(holder, seconds)
      return Response.json({ data: watchStatus() })
    }
    default:
      return null
  }
}
