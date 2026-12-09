import { syncServiceFailure } from './syncServiceFailure'
import {
  findSongByUuid,
  shareSongLink,
  unshareSongLink,
} from '../service/song-links'
import type { Permission } from '../service/users/types'
import { createLogger } from '../utils/logger'

const logger = createLogger('song-links')

const SONG_PATH = /^\/api\/song-links\/(\d+)$/
const UUID_PATH = /^\/api\/song-links\/by-uuid\/([0-9A-Za-z-]{1,64})$/

/** Errors the user acts on, with their status. */
const STATUS_BY_ERROR: Record<string, number> = {
  cloud_sync_off: 409,
  server_in_use: 409,
  song_not_found: 404,
}

async function answer(work: () => Promise<unknown>): Promise<Response> {
  try {
    return Response.json({ data: (await work()) ?? null })
  } catch (error) {
    return syncServiceFailure(error, STATUS_BY_ERROR, logger)
  }
}

/**
 * Songs shared by a link (T-177), through the sync service:
 * POST   /api/song-links/:songId          → { url } its public page (songs.view)
 * DELETE /api/song-links/:songId          → the link stops (songs.view)
 * GET    /api/song-links/by-uuid/:uuid    → { songId } this device's copy of a shared song
 */
export async function handleSongLinkRoutes(
  req: Request,
  url: URL,
  checkPermission: (permission: Permission) => Response | null,
): Promise<Response | null> {
  const { pathname } = url
  if (!pathname.startsWith('/api/song-links/')) return null
  const denied = checkPermission('songs.view')
  if (denied) return denied

  const byUuid = pathname.match(UUID_PATH)
  if (byUuid && req.method === 'GET') {
    const found = findSongByUuid(byUuid[1] ?? '')
    return found
      ? Response.json({ data: found })
      : Response.json({ error: 'song_not_found' }, { status: 404 })
  }
  const song = pathname.match(SONG_PATH)
  if (song && req.method === 'POST') {
    return answer(() => shareSongLink(Number(song[1])))
  }
  if (song && req.method === 'DELETE') {
    return answer(() => unshareSongLink(Number(song[1])))
  }
  return null
}
