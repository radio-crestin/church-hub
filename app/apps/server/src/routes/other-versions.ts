import { requirePermission } from '../middleware/permissions'
import type { RequestContext } from '../middleware/types'
import { refreshPresentedSongSlides } from '../service/presentation'
import { updateScheduleSearchIndex } from '../service/schedules/search'
import { updateSearchIndex } from '../service/songs'
import {
  dropOtherVersion,
  showOtherVersion,
  uuidOfRow,
  type VersionedType,
} from '../service/sync/join-edits'
import type { Permission } from '../service/users'
import {
  broadcastPresentationState,
  broadcastScheduleChanged,
  broadcastSongUpdated,
} from '../websocket'

const PATH =
  /^\/api\/(songs|schedules)\/(\d+)\/other-versions\/([0-9a-f-]{36})$/

const EDIT_RIGHT: Record<VersionedType, Permission> = {
  song: 'songs.edit',
  schedule: 'programs.edit',
}

/** Every page (and the projector) shows the version just chosen. */
function announce(type: VersionedType, id: number): void {
  if (type === 'schedule') {
    updateScheduleSearchIndex(id)
    broadcastScheduleChanged(id)
    return
  }
  updateSearchIndex(id)
  broadcastSongUpdated(id)
  const presented = refreshPresentedSongSlides(id)
  if (presented) broadcastPresentationState(presented)
}

/**
 * Choosing between the versions kept of a song or program whose same part
 * was changed on two devices before they synced (service/sync/join-edits;
 * its own GET lists them as `otherVersions`).
 *
 * - POST   /api/{songs,schedules}/:id/other-versions/:versionId  shows it, keeping the one shown until now in its place
 * - DELETE /api/{songs,schedules}/:id/other-versions/:versionId  lets it go
 *
 * Needs `songs.edit` or `programs.edit`.
 */
export async function handleOtherVersionsRoutes(
  req: Request,
  url: URL,
  handleCors: (req: Request, res: Response) => Response,
  context: RequestContext | null,
): Promise<Response | null> {
  const [, kind, id, versionId] = url.pathname.match(PATH) ?? []
  if (!versionId || (req.method !== 'POST' && req.method !== 'DELETE')) {
    return null
  }
  const type: VersionedType = kind === 'songs' ? 'song' : 'schedule'
  const respond = (status: number, payload: unknown) =>
    handleCors(req, Response.json(payload, { status }))

  if (!context) return respond(401, { error: 'Unauthorized' })
  const denied = requirePermission(EDIT_RIGHT[type])(context)
  if (denied) return handleCors(req, denied)

  const uuid = uuidOfRow(type, Number(id))
  const chosen =
    uuid !== null &&
    (req.method === 'POST'
      ? await showOtherVersion(type, uuid, versionId)
      : dropOtherVersion(type, uuid, versionId))
  if (!chosen) return respond(404, { error: 'Version not found' })
  announce(type, Number(id))
  return respond(200, { data: { success: true } })
}
