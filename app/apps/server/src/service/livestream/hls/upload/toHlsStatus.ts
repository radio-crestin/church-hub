import type { HlsUpload, HlsUploadStatus } from './types'

/** Where an upload stands, for the page. */
export function toHlsStatus(
  upload: HlsUpload,
): Omit<HlsUploadStatus, 'updatedAt'> {
  const waiting = upload.playlist?.segments.slice(upload.uploaded) ?? []
  return {
    state: upload.done ? 'done' : upload.endedAt ? 'finishing' : 'live',
    folder: upload.session.folder,
    hlsUrl: upload.session.hlsUrl ?? (upload.playlist ? upload.hlsUrl : null),
    watchUrl: upload.session.watchUrl ?? null,
    watchProblem: upload.session.watchProblem ?? null,
    eventsUrl: upload.bucket.publicUrl('metadata/events.jsonl'),
    hasVideo: upload.playlist !== null,
    segmentsUploaded: upload.uploaded,
    segmentsWaiting: waiting.length,
    behindSeconds: waiting.reduce((sum, segment) => sum + segment.duration, 0),
    lastError: upload.lastError,
  }
}
