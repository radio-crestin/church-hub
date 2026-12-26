import { syncServiceFailure } from './syncServiceFailure'
import {
  listChurchVideos,
  removeChurchVideo,
  renewVideoPage,
  requestVideoStorage,
  turnOffVideoPage,
} from '../service/church-videos'
import type { Permission } from '../service/users/types'
import { createLogger } from '../utils/logger'

const logger = createLogger('church-videos')

const VIDEOS = '/api/church-videos'
const VIDEO_PATH = /^\/api\/church-videos\/([0-9a-f]{32})$/

/** Errors the user acts on, with their status. */
const STATUS_BY_ERROR: Record<string, number> = {
  cloud_sync_off: 409,
  server_in_use: 409,
}

async function answer(work: () => Promise<unknown>): Promise<Response> {
  try {
    return Response.json({ data: (await work()) ?? null })
  } catch (error) {
    return syncServiceFailure(error, STATUS_BY_ERROR, logger)
  }
}

/** Who to answer and what they wrote; the hub checks both. */
async function readStorageRequest(req: Request) {
  const body = ((await req.json().catch(() => null)) ?? {}) as {
    contact?: unknown
    note?: unknown
  }
  return { contact: String(body.contact ?? ''), note: String(body.note ?? '') }
}

/**
 * The livestreams' videos on the hub (T-366), for whoever runs the
 * livestream (livestream.use):
 * GET    /api/church-videos[?before]       → { videos, hasOlder, page, storageRequest }
 * DELETE /api/church-videos/:id             → the video is off the hub
 * POST   /api/church-videos/page            → { url, createdAt } a new link to the secret page
 * DELETE /api/church-videos/page            → the secret page is off
 * POST   /api/church-videos/storage-request → { contact, note } asks Church Hub for storage
 */
export async function handleChurchVideoRoutes(
  req: Request,
  url: URL,
  checkPermission: (permission: Permission) => Response | null,
): Promise<Response | null> {
  const { pathname } = url
  if (pathname !== VIDEOS && !pathname.startsWith(`${VIDEOS}/`)) return null
  const denied = checkPermission('livestream.use')
  if (denied) return denied

  const route = `${req.method} ${pathname}`
  if (route === `GET ${VIDEOS}`) {
    return answer(() => listChurchVideos(url.searchParams.get('before')))
  }
  if (route === `POST ${VIDEOS}/page`) return answer(renewVideoPage)
  if (route === `DELETE ${VIDEOS}/page`) return answer(turnOffVideoPage)
  if (route === `POST ${VIDEOS}/storage-request`) {
    return answer(async () =>
      requestVideoStorage(await readStorageRequest(req)),
    )
  }
  const id = pathname.match(VIDEO_PATH)?.[1]
  if (id && req.method === 'DELETE') return answer(() => removeChurchVideo(id))
  return null
}
