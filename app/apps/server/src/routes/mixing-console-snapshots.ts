import { MixingInputError } from '../service/mixing/console/mixingErrors'
import { deleteConsoleSnapshot } from '../service/mixing/console-snapshots/deleteConsoleSnapshot'
import { listConsoleSnapshots } from '../service/mixing/console-snapshots/listConsoleSnapshots'
import { loadConsoleSnapshot } from '../service/mixing/console-snapshots/loadConsoleSnapshot'
import { renameConsoleSnapshot } from '../service/mixing/console-snapshots/renameConsoleSnapshot'
import { saveConsoleSnapshot } from '../service/mixing/console-snapshots/saveConsoleSnapshot'

const BASE = '/api/mixing/console-snapshots'
const SLOT =
  /^\/api\/mixing\/console-snapshots\/(\d+)(?:\/(load|save|rename))?$/

/** A request's JSON object; `{}` when it has none. */
async function bodyOf(
  body: () => Promise<unknown>,
): Promise<Record<string, unknown>> {
  const value = await body().catch(() => ({}))
  if (value === null || typeof value !== 'object') {
    throw new MixingInputError('The body must be a JSON object')
  }
  return value as Record<string, unknown>
}

/** /api/mixing/console-snapshots: the X Air's own 64 snapshot slots, listed, loaded, saved, renamed and deleted. */
export async function answerMixingConsoleSnapshots(
  req: Request,
  url: URL,
  body: () => Promise<unknown>,
  userId: number | null,
): Promise<Response | null> {
  if (url.pathname === BASE && req.method === 'GET') {
    return Response.json({ data: await listConsoleSnapshots() })
  }
  const match = SLOT.exec(url.pathname)
  if (!match) return null
  const slot = Number(match[1])
  const action = match[2]
  if (!action && req.method === 'DELETE') {
    const { confirmed } = await bodyOf(body)
    return Response.json({
      data: await deleteConsoleSnapshot(slot, confirmed === true),
    })
  }
  if (req.method !== 'POST') return null
  if (action === 'load') {
    return Response.json({ data: await loadConsoleSnapshot(slot, userId) })
  }
  const input = await bodyOf(body)
  if (action === 'save') {
    return Response.json({
      data: await saveConsoleSnapshot(
        slot,
        input.name,
        input.confirmed === true,
      ),
    })
  }
  if (action === 'rename') {
    return Response.json({
      data: await renameConsoleSnapshot(slot, input.name),
    })
  }
  return null
}
