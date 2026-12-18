import { holdsPermission, requirePermission } from '../middleware/permissions'
import type { RequestContext } from '../middleware/types'
import {
  deleteChordVersion,
  getChordChoice,
  getChordVersionOwner,
  listChordVersions,
  makeChordVersionDefault,
  upsertChordChoice,
  upsertChordVersion,
} from '../service/chord-versions'
import { refreshPresentedSongSlides } from '../service/presentation'
import { resolveSongEditor } from '../service/song-history'
import { getSongById, updateSearchIndex } from '../service/songs'
import type { ChordMapping } from '../service/songs/types'
import {
  broadcastChordVersionsUpdated,
  broadcastPresentationState,
  broadcastSongUpdated,
} from '../websocket'

type HandleCors = (req: Request, res: Response) => Response

const SONG_VERSIONS_REGEX = /^\/api\/songs\/(\d+)\/chord-versions$/
const SONG_CHOICE_REGEX = /^\/api\/songs\/(\d+)\/chord-choice$/
const VERSION_REGEX = /^\/api\/chord-versions\/(\d+)$/
const MAKE_DEFAULT_REGEX = /^\/api\/chord-versions\/(\d+)\/make-default$/

const MAX_NAME_LENGTH = 80

interface VersionBody {
  name?: unknown
  chordsBySlideId?: Record<string, ChordMapping[] | null>
}

/** A version name as given: trimmed, or an error message. */
function parseName(name: unknown): string | { error: string } {
  if (typeof name !== 'string' || !name.trim()) {
    return { error: 'name is required' }
  }
  if (name.trim().length > MAX_NAME_LENGTH) {
    return { error: `name is longer than ${MAX_NAME_LENGTH} characters` }
  }
  return name.trim()
}

/** The live song shows its presenter's pick: redraw it after a change. */
function refreshLiveChords(songId: number): void {
  const state = refreshPresentedSongSlides(songId)
  if (state) broadcastPresentationState(state)
}

/**
 * Each user's own chord versions of a song, and the one each last picked.
 *
 * - GET    /api/songs/:id/chord-versions   the versions and the caller's pick
 * - POST   /api/songs/:id/chord-versions   a new version of the caller's, picked
 * - PUT    /api/songs/:id/chord-choice     `{ chordVersionId: number | null }`
 * - PATCH  /api/chord-versions/:id         rename it or set chords (owner only)
 * - DELETE /api/chord-versions/:id         (owner only)
 * - POST   /api/chord-versions/:id/make-default   its chords become the song's
 *
 * Everyone with `songs.view` sees and uses them; making one the default needs
 * `songs.edit`. Owning and picking need a signed-in user.
 */
export async function handleChordVersionRoutes(
  req: Request,
  url: URL,
  handleCors: HandleCors,
  context: RequestContext | null,
): Promise<Response | null> {
  const { pathname } = url
  if (!pathname.includes('/chord-')) return null
  const songVersions = pathname.match(SONG_VERSIONS_REGEX)
  const songChoice = pathname.match(SONG_CHOICE_REGEX)
  const version = pathname.match(VERSION_REGEX)
  const makeDefault = pathname.match(MAKE_DEFAULT_REGEX)
  if (!songVersions && !songChoice && !version && !makeDefault) return null

  const respond = (status: number, payload: unknown): Response =>
    handleCors(
      req,
      new Response(JSON.stringify(payload), {
        status,
        headers: { 'Content-Type': 'application/json' },
      }),
    )

  if (!context) return respond(401, { error: 'Unauthorized' })
  const denied = requirePermission('songs.view')(context)
  if (denied) return handleCors(req, denied)
  const userId = context.userId

  if (songVersions?.[1] && req.method === 'GET') {
    const songId = Number(songVersions[1])
    return respond(200, {
      data: {
        versions: listChordVersions(songId),
        chordVersionId: userId ? getChordChoice(userId, songId) : null,
      },
    })
  }

  if (!userId) {
    return respond(403, { error: 'Chord versions need a signed-in user' })
  }
  const body = (await req.json().catch(() => ({}))) as VersionBody & {
    chordVersionId?: unknown
  }

  if (songVersions?.[1] && req.method === 'POST') {
    const songId = Number(songVersions[1])
    if (!getSongById(songId)) return respond(404, { error: 'Song not found' })
    const name = parseName(body.name)
    if (typeof name !== 'string') return respond(400, name)
    const id = upsertChordVersion({
      songId,
      ownerUserId: userId,
      name,
      chordsBySlideId: body.chordsBySlideId,
    })
    upsertChordChoice(userId, songId, id)
    broadcastChordVersionsUpdated(songId)
    refreshLiveChords(songId)
    return respond(201, { data: listChordVersions(songId, id)[0] })
  }

  if (songChoice?.[1] && req.method === 'PUT') {
    const songId = Number(songChoice[1])
    const chosen = body.chordVersionId
    if (chosen !== null && typeof chosen !== 'number') {
      return respond(400, { error: 'chordVersionId must be a number or null' })
    }
    if (chosen !== null && getChordVersionOwner(chosen)?.songId !== songId) {
      return respond(404, { error: 'Chord version not found' })
    }
    upsertChordChoice(userId, songId, chosen)
    broadcastChordVersionsUpdated(songId)
    refreshLiveChords(songId)
    return respond(200, { data: { chordVersionId: chosen } })
  }

  const versionId = Number((version ?? makeDefault)?.[1])
  const owner = getChordVersionOwner(versionId)
  if (!owner) return respond(404, { error: 'Chord version not found' })
  const { songId } = owner

  if (makeDefault && req.method === 'POST') {
    if (!holdsPermission(context, 'songs.edit')) {
      return respond(403, { error: 'Missing permission: songs.edit' })
    }
    makeChordVersionDefault(songId, versionId, resolveSongEditor(userId))
    updateSearchIndex(songId)
    broadcastSongUpdated(songId)
    broadcastChordVersionsUpdated(songId)
    refreshLiveChords(songId)
    return respond(200, { data: { songId } })
  }

  if (!version || (req.method !== 'PATCH' && req.method !== 'DELETE')) {
    return null
  }
  if (owner.ownerUserId !== userId) {
    return respond(403, { error: 'Only its owner changes a chord version' })
  }

  if (req.method === 'DELETE') {
    deleteChordVersion(versionId)
  } else {
    const name = body.name === undefined ? undefined : parseName(body.name)
    if (name !== undefined && typeof name !== 'string') {
      return respond(400, name)
    }
    upsertChordVersion({
      id: versionId,
      songId,
      ownerUserId: userId,
      name,
      chordsBySlideId: body.chordsBySlideId,
    })
  }
  broadcastChordVersionsUpdated(songId)
  refreshLiveChords(songId)
  return respond(200, {
    data:
      req.method === 'DELETE'
        ? { id: versionId }
        : listChordVersions(songId, versionId)[0],
  })
}
