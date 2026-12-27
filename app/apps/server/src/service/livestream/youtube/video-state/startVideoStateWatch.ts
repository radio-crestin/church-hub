import { readVideoState } from './readVideoState'
import type { YouTubeVideoState } from './types'
import { createLogger } from '../../../../utils/logger'
import { broadcastYouTubeVideoStatus } from '../../../../websocket'
import { onStreamSession } from '../../stream-session'

const logger = createLogger('youtube-video-state')

/** The states YouTube gives only once viewers can open the video. */
const WATCHABLE = new Set<YouTubeVideoState>(['live', 'no-signal', 'ended'])

/**
 * How often YouTube is asked: each time takes 2 units of the daily quota
 * all the churches share, so seldom once the video is live. The e2e suite
 * sets one short interval.
 */
const FIXED_MS = Number(process.env.CHURCH_HUB_YOUTUBE_STATE_MS) || null
const STARTING_MS = 5_000
const SLOW_MS = 15_000
const LIVE_MS = 60_000
/** A video that isn't live by then is waiting for something else. */
const STARTING_FOR_MS = 3 * 60_000

/** Reads that must fail in a row before the state is unknown: one is a blip. */
const FAILURES_FOR_UNKNOWN = 2

function nextReadMs(state: YouTubeVideoState, startedAt: number) {
  if (FIXED_MS) return FIXED_MS
  if (state === 'live') return LIVE_MS
  return Date.now() - startedAt < STARTING_FOR_MS ? STARTING_MS : SLOW_MS
}

/**
 * Asks YouTube about one broadcast until YouTube ended it or the returned
 * function is called.
 */
function watchBroadcast(broadcastId: string): () => void {
  const startedAt = Date.now()
  let state: YouTubeVideoState = 'waiting'
  let watchable = false
  let failures = 0
  let stopped = false
  let timer: ReturnType<typeof setTimeout> | undefined

  const show = (next: YouTubeVideoState) => {
    logger.info(`YouTube video ${broadcastId}: ${next}`)
    state = next
    watchable ||= WATCHABLE.has(state)
    broadcastYouTubeVideoStatus({ broadcastId, state, watchable })
  }

  const read = async () => {
    let next = state
    try {
      next = await readVideoState(broadcastId)
      failures = 0
    } catch (error) {
      failures += 1
      logger.warning(`YouTube didn't say how the video does: ${error}`)
      if (failures >= FAILURES_FOR_UNKNOWN) next = 'unknown'
    }
    if (stopped) return
    if (next !== state) show(next)
    // YouTube never brings an ended broadcast back.
    if (state === 'ended') return
    timer = setTimeout(read, nextReadMs(state, startedAt))
  }

  show(state)
  timer = setTimeout(read, nextReadMs(state, startedAt))
  return () => {
    stopped = true
    clearTimeout(timer)
  }
}

/**
 * While a livestream Church Hub started goes to YouTube, asks YouTube how its
 * video does and tells the pages each change.
 */
export function startVideoStateWatch(): void {
  let stopWatch: (() => void) | null = null
  onStreamSession(({ type, session }) => {
    if (type === 'updated') return
    stopWatch?.()
    stopWatch =
      type === 'started' && session.broadcastId
        ? watchBroadcast(session.broadcastId)
        : null
  })
}
