import { closeMjpegStreams, publishFrame } from './mjpeg-stream'
import { closeRelay, isIngestConnected } from './relay'
import { createLogger } from '../../utils/logger'
import { getPresentationState } from '../presentation/presentation-state'

const logger = createLogger('screen-share')

/**
 * No frame for this long, and no stream socket open: the sharer is gone
 * (app closed, network lost). A still source over the stream socket sends
 * nothing new, and that's fine.
 */
export const STALE_AFTER_MS = 15_000
const STALE_CHECK_MS = 2_000

interface Session {
  token: string
  startedAt: number
  lastFrameAt: number
  watchdog: ReturnType<typeof setInterval>
  /** Its first frame came, and with it the share went on the screens. */
  onScreens: boolean
  onFirstFrame: () => void
}

interface SessionEvents {
  /** The first frame came: put the share on the screens. */
  onFirstFrame: () => void
  /** The frames stopped coming: take it off them. */
  onStale: () => void
}

let session: Session | null = null

export function isScreenShareActive() {
  return session !== null
}

/**
 * Starts a share (replacing any running one) and returns the ingest token the
 * sharer sends its frames with. The screens keep what they show until the
 * first frame comes, so they never wait on a share with nothing to draw.
 */
export function startScreenShareSession({
  onFirstFrame,
  onStale,
}: SessionEvents): string {
  endScreenShareSession()
  const now = Date.now()
  const watchdog = setInterval(() => {
    if (!session) return
    if (isIngestConnected()) {
      session.lastFrameAt = Date.now()
    } else if (Date.now() - session.lastFrameAt > STALE_AFTER_MS) {
      logger.warning('No frames for a while: ending the share')
      endScreenShareSession()
      onStale()
    }
  }, STALE_CHECK_MS)
  session = {
    token: crypto.randomUUID(),
    startedAt: now,
    lastFrameAt: now,
    watchdog,
    onScreens: false,
    onFirstFrame,
  }
  logger.info('Screen share started')
  return session.token
}

/** Ends the share, if any, closing every viewer's stream. */
export function endScreenShareSession(): boolean {
  if (!session) return false
  clearInterval(session.watchdog)
  session = null
  closeMjpegStreams()
  closeRelay()
  logger.info('Screen share ended')
  return true
}

/** A frame came from the sharer: the first one puts the share on the screens. */
export function frameArrived() {
  if (!session) return
  session.lastFrameAt = Date.now()
  if (session.onScreens) return
  session.onScreens = true
  logger.info('First frame: the share goes on the screens')
  session.onFirstFrame()
}

/** Other content replaced the share once it was on the screens. */
export function isShareReplaced(): boolean {
  return (
    session?.onScreens === true &&
    getPresentationState().temporaryContent?.type !== 'screen_share'
  )
}

export type FrameResult = 'accepted' | 'no_session' | 'bad_token'

/** Whether `token` may open the running share's stream socket. */
export function checkIngestToken(token: string | null): FrameResult {
  if (!session) return 'no_session'
  return token === session.token ? 'accepted' : 'bad_token'
}

export function acceptFrame(
  token: string | null,
  jpeg: Uint8Array,
): FrameResult {
  if (!session) return 'no_session'
  if (token !== session.token) return 'bad_token'
  publishFrame(jpeg)
  frameArrived()
  logger.trace(`Frame of ${jpeg.byteLength} bytes`)
  return 'accepted'
}
