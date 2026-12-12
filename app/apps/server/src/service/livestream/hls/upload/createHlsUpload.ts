import type { HlsUpload } from './types'
import { toLiveContent } from '../../../live-events'
import { getPresentationState } from '../../../presentation/presentation-state'
import { openBucket, type S3Storage } from '../../../s3-storage'
import type { StreamSession } from '../../stream-session'
import { hlsUrlOf } from '../config/hlsUrlOf'

/** A new stream's upload, starting from what the screens show now. */
export function createHlsUpload(
  session: StreamSession,
  storage: S3Storage,
): HlsUpload {
  const content = toLiveContent(getPresentationState())
  return {
    session,
    bucket: openBucket(storage, session.folder),
    hlsUrl: hlsUrlOf(storage, session.folder),
    events: [],
    eventsUploaded: 0,
    eventsUploadedAt: 0,
    textChanges: [
      { at: session.startedAt, text: content.visible ? content.text : '' },
    ],
    playlist: null,
    uploaded: 0,
    videoUploaded: 0,
    listed: 0,
    firstPts: null,
    peakBandwidth: 0,
    masterBandwidth: 0,
    endedAt: null,
    failures: 0,
    lastError: null,
    done: false,
  }
}
