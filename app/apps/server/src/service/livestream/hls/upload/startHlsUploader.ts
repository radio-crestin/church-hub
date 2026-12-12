import { createHlsUpload } from './createHlsUpload'
import { publishHlsStatus } from './hlsStatus'
import { recordLiveEvent } from './recordLiveEvent'
import { runUpload } from './runUpload'
import { toHlsStatus } from './toHlsStatus'
import type { HlsUpload } from './types'
import { createLogger } from '../../../../utils/logger'
import { onLiveEvent } from '../../../live-events'
import {
  getStreamSession,
  onStreamSession,
  type StreamSession,
  updateStreamSession,
} from '../../stream-session'
import { getHlsConfig } from '../config/getHlsConfig'
import { upsertLastHlsUrl } from '../config/upsertLastHlsUrl'

const logger = createLogger('hls-upload')

/** Runs `work`, logging what it throws: never into a listener's caller. */
function guarded(what: string, work: () => void): void {
  try {
    work()
  } catch (error) {
    logger.error(`${what} failed: ${error}`)
  }
}

/**
 * Uploads each livestream to the HLS bucket while HLS & S3 is on: its live
 * events (metadata/events.jsonl) and subtitles for every source, and the
 * stream engine's HLS video as it is written. Returns the function that
 * stops listening (uploads under way finish).
 */
export function startHlsUploader(): () => void {
  const uploads = new Map<string, HlsUpload>()
  let latest: string | null = null

  /** Gives the running session its HLS URL, and remembers it. */
  const announceHlsUrl = (upload: HlsUpload) => {
    upsertLastHlsUrl(upload.hlsUrl)
    if (getStreamSession()?.id !== upload.session.id) return
    updateStreamSession({ hlsUrl: upload.hlsUrl })
  }

  const onPass = (upload: HlsUpload) => {
    if (upload.playlist && !upload.session.hlsUrl && !upload.endedAt) {
      // A source that announced no video (OBS → YouTube) whose HLS
      // appeared anyway: it has an HLS URL from now on.
      announceHlsUrl(upload)
    }
    if (upload.session.id === latest) publishHlsStatus(toHlsStatus(upload))
  }

  const start = (session: StreamSession) => {
    const config = getHlsConfig()
    if (!config?.isEnabled) return
    if (!config.secretAccessKey) {
      logger.warning('HLS & S3 is on, but its secret key must be entered again')
      return
    }
    const upload = createHlsUpload(session, config)
    uploads.set(session.id, upload)
    latest = session.id
    // Relay and camera streams have video from the start: the URL is on
    // the session before stream.started goes out to webhooks and the JSONL.
    if (session.source !== 'obs-direct') announceHlsUrl(upload)
    void runUpload(upload, onPass).finally(() => uploads.delete(session.id))
  }

  const stopSessions = onStreamSession((change) =>
    guarded(`HLS upload on stream ${change.type}`, () => {
      if (change.type === 'started') return start(change.session)
      const upload = uploads.get(change.session.id)
      if (!upload) return
      upload.session = change.session
      if (change.type === 'ended') upload.endedAt = Date.now()
    }),
  )
  const stopEvents = onLiveEvent((event) =>
    guarded(`HLS upload of ${event.event}`, () => {
      const upload = uploads.get(event.stream.sessionId ?? '')
      if (upload) recordLiveEvent(upload, event)
    }),
  )

  return () => {
    stopSessions()
    stopEvents()
  }
}
