import { submitSongsToLibrary } from '../service/song-library'
import type { Permission } from '../service/users/types'
import { createLogger } from '../utils/logger'
import { toErrorMessage } from '../utils/toErrorMessage'

const logger = createLogger('song-library')

const SUBMIT_PATH = '/api/song-library-submissions'

/** Errors the user acts on, with their status. */
const STATUS_BY_ERROR: Record<string, number> = {
  song_not_found: 404,
  too_many_songs: 413,
}

/**
 * A failed request: the user's own errors as mapped, the service's
 * refusals (429 too many…) with their status and code, anything else 502.
 */
function failure(error: unknown): Response {
  const message = toErrorMessage(error)
  const refused = message.match(/^Sync service (4\d\d)(?: (\w+))?/)
  const status = STATUS_BY_ERROR[message] ?? (Number(refused?.[1]) || 502)
  if (status === 502) logger.error(`Song library request failed: ${message}`)
  return Response.json(
    { error: message, code: refused?.[2] ?? message },
    { status },
  )
}

/** The whole numbers of a list from the body (none when it is not one). */
function integers(value: unknown): number[] {
  return Array.isArray(value)
    ? value.filter((item): item is number => Number.isInteger(item))
    : []
}

/**
 * The curated Church Hub Library (T-177), through the sync service:
 * POST /api/song-library-submissions  { songIds?, categoryIds?, note? } → submitted (songs.edit)
 * Curators review the submissions in the backend's admin panel.
 */
export async function handleSongLibraryRoutes(
  req: Request,
  url: URL,
  checkPermission: (permission: Permission) => Response | null,
): Promise<Response | null> {
  if (url.pathname !== SUBMIT_PATH || req.method !== 'POST') return null
  const denied = checkPermission('songs.edit')
  if (denied) return denied
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>
  const songIds = integers(body.songIds)
  const categoryIds = integers(body.categoryIds)
  if (songIds.length === 0 && categoryIds.length === 0) {
    return Response.json(
      { error: 'songIds or categoryIds is required' },
      { status: 400 },
    )
  }
  const note =
    typeof body.note === 'string' && body.note.trim()
      ? body.note.trim().slice(0, 1000)
      : null
  try {
    return Response.json({
      data: await submitSongsToLibrary({ songIds, categoryIds }, note),
    })
  } catch (error) {
    return failure(error)
  }
}
