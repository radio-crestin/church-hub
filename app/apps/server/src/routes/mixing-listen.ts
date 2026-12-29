import type { CheckPermission } from '../middleware/route-permissions'
import { MixingInputError } from '../service/mixing'
import { clearSolo } from '../service/mixing/listen/clearSolo'
import { listenStatus } from '../service/mixing/listen/listenStatus'
import { startListen } from '../service/mixing/listen/startListen'
import { stopListen } from '../service/mixing/listen/stopListen'
import type { ListenMode } from '../service/mixing/listen/types'
import { soloLoopReport } from '../service/mixing/soloLoop/soloLoopReport'

/** A listen request: `{ strip: "ch/05", mode?: "pfl" | "afl" }`. */
function parseListen(body: unknown): {
  strip: string
  mode: ListenMode | null
} {
  const { strip, mode } = (body ?? {}) as { strip?: unknown; mode?: unknown }
  if (typeof strip !== 'string' || strip.trim() === '') {
    throw new MixingInputError(
      '`strip` is a strip as the console names it: ch/05, bus/1, lr',
    )
  }
  if (mode !== undefined && mode !== null && mode !== 'pfl' && mode !== 'afl') {
    throw new MixingInputError('`mode` is pfl or afl')
  }
  return { strip: strip.trim(), mode: mode ?? null }
}

/** /api/mixing/listen: one strip soloed alone on the phones (Listen), and back; /api/mixing/solo-loop: the loop it hears through; /api/mixing/console/clear-solo: every solo off. */
export async function answerMixingListen(
  req: Request,
  url: URL,
  body: () => Promise<unknown>,
  userId: number | null,
  checkPermission: CheckPermission,
): Promise<Response | null> {
  const by = { userId, agent: null }
  if (url.pathname === '/api/mixing/solo-loop' && req.method === 'GET') {
    return Response.json({ data: await soloLoopReport() })
  }
  if (
    url.pathname === '/api/mixing/console/clear-solo' &&
    req.method === 'POST'
  ) {
    return Response.json({ data: await clearSolo(by) })
  }
  if (url.pathname !== '/api/mixing/listen') return null
  if (req.method === 'GET') return Response.json({ data: listenStatus() })
  if (req.method === 'POST') {
    const { strip, mode } = parseListen(await body())
    // A mode is the console's solo setting: beginListen asks for mixing.setup.
    const setup = checkPermission('mixing.setup') === null
    return Response.json({
      data: await startListen(strip, mode, by, setup ? ['mixing.setup'] : []),
    })
  }
  if (req.method === 'DELETE')
    return Response.json({ data: await stopListen(by) })
  return null
}
