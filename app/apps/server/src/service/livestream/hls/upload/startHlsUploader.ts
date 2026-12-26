import { createHlsUpload } from './createHlsUpload'
import { publishHlsStatus } from './hlsStatus'
import { readdressUpload } from './readdressUpload'
import { recordLiveEvent } from './recordLiveEvent'
import { resumeLeftoverUploads } from './resumeLeftoverUploads'
import { runUpload } from './runUpload'
import { toHlsStatus } from './toHlsStatus'
import type { HlsUpload } from './types'
import { createLogger } from '../../../../utils/logger'
import { onLiveEvent, toLiveContent } from '../../../live-events'
import { getPresentationState } from '../../../presentation/presentation-state'
import {
  getStreamSession,
  onStreamSession,
  type StreamSession,
  updateStreamSession,
} from '../../stream-session'
import { onHlsConfigSaved } from '../address/onHlsConfigSaved'
import { getHlsConfig } from '../config/getHlsConfig'
import { hlsUrlOf } from '../config/hlsUrlOf'
import { openStorageToHub } from '../config/openStorageToHub'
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

/** What the screens show as a stream starts: its subtitles' first text. */
function textOnScreen(at: number) {
  const content = toLiveContent(getPresentationState())
  return { at, text: content.visible ? content.text : '' }
}

/**
 * Uploads each livestream to the HLS bucket while HLS & S3 is on: its live
 * events (metadata/events.jsonl) and subtitles for every source, and the
 * stream engine's HLS video as it is written. At start it finishes the
 * uploads a crash or a restart cut short. Returns the function that stops
 * listening (uploads under way finish).
 */
export function startHlsUploader(): () => void {
  const uploads = new Map<string, HlsUpload>()
  /** The last one to start, kept once it is done: the page shows it. */
  let latest: HlsUpload | null = null

  /**
   * Gives the running session its HLS URL, remembers it, and lets the hub's
   * watch page read the video there.
   */
  const announceHlsUrl = (upload: HlsUpload) => {
    upsertLastHlsUrl(upload.hlsUrl)
    if (getStreamSession()?.id !== upload.session.id) return
    updateStreamSession({ hlsUrl: upload.hlsUrl })
    void openStorageToHub(upload.storage)
  }

  const onPass = (upload: HlsUpload) => {
    if (upload.playlist && !upload.session.hlsUrl && !upload.endedAt) {
      // A source that announced no video (OBS → YouTube) whose HLS
      // appeared anyway: it has an HLS URL from now on.
      announceHlsUrl(upload)
    }
    if (upload === latest) publishHlsStatus(toHlsStatus(upload))
  }

  const run = (upload: HlsUpload) => {
    uploads.set(upload.session.id, upload)
    latest = upload
    void runUpload(upload, onPass).finally(() =>
      uploads.delete(upload.session.id),
    )
  }

  const start = (session: StreamSession) => {
    const config = getHlsConfig()
    if (!config?.isEnabled) return
    if (!config.secretAccessKey) {
      logger.warning('HLS & S3 is on, but its secret key must be entered again')
      return
    }
    const upload = createHlsUpload(
      session,
      config,
      hlsUrlOf(config, session.folder),
      { textChanges: [textOnScreen(session.startedAt)] },
    )
    run(upload)
    // Relay and camera streams have video from the start: the URL is on
    // the session before stream.started goes out to webhooks and the JSONL.
    if (session.source !== 'obs-direct') announceHlsUrl(upload)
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
  const stopConfig = onHlsConfigSaved(() => {
    for (const upload of new Set([...uploads.values(), latest])) {
      if (!upload) continue
      readdressUpload(upload)
        .then(() => {
          if (upload === latest) publishHlsStatus(toHlsStatus(upload))
        })
        .catch((error) =>
          logger.error(`New public address for the uploads failed: ${error}`),
        )
    }
  })

  resumeLeftoverUploads()
    .then((leftover) => {
      for (const upload of leftover)
        if (!uploads.has(upload.session.id)) run(upload)
    })
    .catch((error) => logger.error(`Leftover uploads not resumed: ${error}`))

  return () => {
    stopSessions()
    stopEvents()
    stopConfig()
  }
}
