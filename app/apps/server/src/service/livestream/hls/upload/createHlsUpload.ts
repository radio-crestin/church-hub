import type { HlsUpload, HlsUploadProgress } from './types'
import { openBucket, type S3Storage } from '../../../s3-storage'
import type { StreamSession } from '../../stream-session'
import type { TextChange } from '../subtitles/types'

/**
 * An upload of `session` to `storage`: a new one (no progress), or one
 * picked up after a restart, with its events and text on screen so far.
 */
export function createHlsUpload(
  session: StreamSession,
  storage: S3Storage,
  hlsUrl: string,
  from: {
    progress?: HlsUploadProgress
    events?: string[]
    textChanges: TextChange[]
  },
): HlsUpload {
  const progress = from.progress
  return {
    session,
    storage,
    bucket: openBucket(storage, session.folder),
    hlsUrl,
    zeroAt: progress?.zeroAt ?? null,
    uploaded: progress?.uploaded ?? 0,
    videoUploaded: progress?.videoUploaded ?? 0,
    groupPts: progress?.groupPts ?? {},
    peakBandwidth: progress?.peakBandwidth ?? 0,
    masterBandwidth: progress?.masterBandwidth ?? 0,
    endedAt: progress ? (progress.endedAt ?? Date.now()) : null,
    done: false,
    events: from.events ?? [],
    eventsUploaded: 0,
    eventsUploadedAt: 0,
    eventsSaved: from.events?.length ?? 0,
    eventsSavedAt: 0,
    textChanges: from.textChanges,
    playlist: null,
    lastNewSegmentAt: 0,
    listed: 0,
    listedAt: 0,
    failures: 0,
    lastError: null,
  }
}
