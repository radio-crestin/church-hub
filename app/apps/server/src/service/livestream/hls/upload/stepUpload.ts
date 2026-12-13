import { finishUpload } from './finishUpload'
import { refreshPlaylist } from './refreshPlaylist'
import { saveEvents } from './saveEvents'
import type { HlsUpload } from './types'
import { uploadBacklog } from './uploadBacklog'
import { uploadEvents } from './uploadEvents'

/** The copy of events.jsonl here is written this often (a restart's). */
const SAVE_EVENTS_EVERY_MS = 2000
/** The bucket's events.jsonl goes up this often while the stream runs. */
const UPLOAD_EVENTS_EVERY_MS = 30_000
/** How long a stopped stream's engine has, with no new segment, to end. */
const QUIET_BEFORE_FINISH_MS = 15_000

/**
 * Whether the stopped stream has nothing more to wait for, read from the
 * engine's playlist as it is now (it may have listed more meanwhile):
 * every segment up, and the playlist ended, or no video, or 15 s with no
 * new segment.
 */
async function canFinish(upload: HlsUpload): Promise<boolean> {
  if (upload.endedAt === null) return false
  if (await refreshPlaylist(upload)) return false
  const listed = upload.playlist?.segments.length ?? 0
  if (upload.uploaded < listed) return false
  if (upload.playlist?.ended) return true
  const expectsVideo =
    upload.playlist !== null || upload.session.source !== 'obs-direct'
  const quietSince = Math.max(upload.endedAt, upload.lastNewSegmentAt)
  return !expectsVideo || Date.now() - quietSince >= QUIET_BEFORE_FINISH_MS
}

/**
 * One pass of a stream's upload, in order: the engine's new segments (each
 * before any playlist lists it) and the playlists; the events, never ahead
 * of a waiting segment; and once the stream stopped, the last files.
 * Throws on the first failure: the next pass picks up where it stopped.
 */
export async function stepUpload(
  upload: HlsUpload,
  onProgress: () => void,
): Promise<void> {
  await refreshPlaylist(upload)
  await uploadBacklog(upload, onProgress)

  const now = Date.now()
  const unsaved = upload.events.length > upload.eventsSaved
  if (unsaved && now - upload.eventsSavedAt >= SAVE_EVENTS_EVERY_MS) {
    await saveEvents(upload)
  }
  const unsent = upload.events.length > upload.eventsUploaded
  if (unsent && now - upload.eventsUploadedAt >= UPLOAD_EVENTS_EVERY_MS) {
    await uploadEvents(upload)
  }

  if (await canFinish(upload)) await finishUpload(upload)
}
