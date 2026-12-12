import { finishUpload } from './finishUpload'
import { readLocalPlaylist } from './readLocalPlaylist'
import type { HlsUpload } from './types'
import { uploadEvents } from './uploadEvents'
import { uploadPlaylists } from './uploadPlaylists'
import { uploadSegment } from './uploadSegment'

/** events.jsonl goes up at most this often while the stream runs. */
const EVENTS_EVERY_MS = 2000
/** How long a stopped stream's engine has to end its playlist. */
const ENDLIST_WAIT_MS = 15_000

/** Whether the stopped stream has nothing more to wait for. */
function canFinish(upload: HlsUpload, now: number): boolean {
  if (upload.endedAt === null) return false
  if (upload.playlist?.ended) return true
  const expectsVideo =
    upload.playlist !== null || upload.session.source !== 'obs-direct'
  return !expectsVideo || now - upload.endedAt >= ENDLIST_WAIT_MS
}

/**
 * One pass of a stream's upload, in order: the engine's new segments (each
 * before any playlist lists it), the playlists, the events, and once the
 * stream stopped, the last files. Throws on the first failure: the next
 * pass picks up where this one stopped.
 */
export async function stepUpload(upload: HlsUpload): Promise<void> {
  const playlist = await readLocalPlaylist(upload.session)
  if (playlist) upload.playlist = playlist

  const listedHere = upload.playlist?.segments.length ?? 0
  while (upload.uploaded < listedHere) await uploadSegment(upload)
  if (upload.listed < upload.uploaded) await uploadPlaylists(upload, false)

  const now = Date.now()
  const eventsDue =
    upload.events.length > upload.eventsUploaded &&
    now - upload.eventsUploadedAt >= EVENTS_EVERY_MS
  if (eventsDue) await uploadEvents(upload)

  if (canFinish(upload, now)) await finishUpload(upload)
}
