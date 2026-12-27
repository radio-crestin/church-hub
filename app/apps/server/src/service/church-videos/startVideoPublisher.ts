import { randomBytes } from 'node:crypto'

import { findMovedVideos } from './findMovedVideos'
import { findUnfinishedVideos } from './findUnfinishedVideos'
import { hubVideosRequest } from './hubVideosRequest'
import type { HubVideo } from './types'
import { saveVideoFile, type VideoFile } from './videoFile'
import { watchUrlOf } from './videoUrls'
import { createLogger } from '../../utils/logger'
import { toErrorMessage } from '../../utils/toErrorMessage'
import { onHlsConfigSaved } from '../livestream/hls'
import {
  getStreamSession,
  onStreamSession,
  type StreamSession,
  type StreamSessionChange,
  updateStreamSession,
} from '../livestream/stream-session'
import { listsFilesAbove } from '../s3-storage'
import { getCloudIdentity } from '../sync/cloud/cloudIdentityStore'

const logger = createLogger('church-videos')

const RETRY_MS = 2000
const MAX_RETRY_MS = 60_000
/** How soon a bucket that listed its files is looked at again. */
const RECHECK_MS = 15_000
/** The hub won't take the video however often it is sent. */
const REFUSED_FOR_GOOD =
  /^Sync service (400|403|404|409 video_id_taken|410|413)/

interface Publishing extends VideoFile {
  localDir: string
  /** Its address on the hub; none for a stream of before a restart. */
  watchUrl?: string
}

/** The video of a stream as it is after a change heard `at`; `id` stays the same. */
function videoOf(
  id: string,
  { session, type }: StreamSessionChange,
  hlsUrl: string,
  at: number,
): HubVideo {
  return {
    id,
    title: session.title ?? '',
    startedAt: session.startedAt,
    endedAt: type === 'ended' ? at : null,
    hlsUrl,
    posterUrl: session.posterUrl,
  }
}

/**
 * Publishes each livestream that has video in the church's storage on the
 * hub: its watch address goes on the session as it starts, and the hub
 * hears when it changes (a picture, its end). Each video waits in its
 * stream's folder until the hub has it, across restarts, and until its
 * bucket stops listing its files; one whose public address is corrected later
 * goes there again. Without the cloud nothing is published.
 * Returns the function that stops it.
 */
export function startVideoPublisher(): () => void {
  const publishing = new Map<string, Publishing>()
  let failures = 0
  let isHolding = false
  let retry: ReturnType<typeof setTimeout> | undefined
  let isStopped = false
  // One change or publish at a time, in order.
  let queue: Promise<void> = Promise.resolve()
  const inOrder = (what: string, work: () => Promise<void>) => {
    queue = queue.then(work).catch((error) => {
      logger.error(`${what} failed: ${toErrorMessage(error)}`)
    })
  }

  /** The running stream's watch page, or what it waits for. */
  const showOn = (
    sessionId: string,
    shown: Pick<StreamSession, 'watchUrl' | 'watchProblem'>,
  ) => {
    const running = getStreamSession()
    if (running?.id !== sessionId) return
    const { watchUrl, watchProblem } = running
    if (watchUrl === shown.watchUrl && watchProblem === shown.watchProblem)
      return
    updateStreamSession(shown)
  }

  /** False: it waits, as one video's address would lead to all the others. */
  const publishOne = async (
    key: string,
    item: Publishing,
  ): Promise<boolean> => {
    if (!item.isAlone) {
      if (await listsFilesAbove(item.video.hlsUrl)) {
        showOn(key, { watchUrl: null, watchProblem: 'lists_files' })
        return false
      }
      item.isAlone = true
      showOn(key, { watchUrl: item.watchUrl ?? null, watchProblem: null })
    }
    try {
      const { id, ...body } = item.video
      await hubVideosRequest('PUT', `/videos/${id}`, body)
    } catch (error) {
      if (!REFUSED_FOR_GOOD.test(toErrorMessage(error))) throw error
      logger.error(
        `${key}: the hub refused its video: ${toErrorMessage(error)}`,
      )
    }
    item.isPublished = true
    await saveVideoFile(item.localDir, item)
    if (item.video.endedAt !== null) publishing.delete(key)
    return true
  }

  const publishAgainIn = (ms: number) => {
    retry = setTimeout(() => inOrder('Publishing videos', publishWaiting), ms)
    retry.unref?.()
  }

  const publishWaiting = async () => {
    clearTimeout(retry)
    try {
      let isAnyHeld = false
      for (const [key, item] of publishing) {
        if (item.isPublished) continue
        if (!(await publishOne(key, item))) isAnyHeld = true
      }
      failures = 0
      if (isAnyHeld && !isHolding) {
        logger.warning(
          'Anyone can list the storage: videos wait off the hub until that is off',
        )
      }
      isHolding = isAnyHeld
      // With no stream running they wait for the next one, or the next start.
      if (isAnyHeld && !isStopped && getStreamSession())
        publishAgainIn(RECHECK_MS)
    } catch (error) {
      if (isStopped) return
      const wait = Math.min(RETRY_MS * 2 ** failures++, MAX_RETRY_MS)
      logger.warning(
        `Videos not on the hub yet, again in ${wait / 1000} s: ${toErrorMessage(error)}`,
      )
      publishAgainIn(wait)
    }
  }

  const begin = async (session: StreamSession): Promise<Publishing | null> => {
    const identity = await getCloudIdentity()
    if (!identity) return null
    const id = randomBytes(16).toString('hex')
    const item: Publishing = {
      localDir: session.localDir,
      watchUrl: watchUrlOf(id, identity.serviceUrl),
      video: { id } as HubVideo,
      isPublished: false,
      isAlone: false,
    }
    publishing.set(session.id, item)
    return item
  }

  const onChange = async (change: StreamSessionChange, at: number) => {
    const { session } = change
    if (!session.hlsUrl) return
    const item = publishing.get(session.id) ?? (await begin(session))
    if (!item) return
    const video = videoOf(item.video.id, change, session.hlsUrl, at)
    if (JSON.stringify(video) === JSON.stringify(item.video)) return
    // Another address is another bucket's to list, as far as anyone knows.
    if (video.hlsUrl !== item.video.hlsUrl) item.isAlone = false
    item.video = video
    item.isPublished = false
    await saveVideoFile(item.localDir, item)
    await publishWaiting()
  }

  /** Ended videos whose public address was corrected: their pages get the new one. */
  const publishMoved = async () => {
    const waiting = new Map(
      [...publishing.values()].map((item) => [item.localDir, item]),
    )
    for (const { localDir, file } of await findMovedVideos(waiting)) {
      const item = waiting.get(localDir)
      if (item) Object.assign(item, file)
      else publishing.set(localDir, { localDir, ...file })
      await saveVideoFile(localDir, file)
    }
    await publishWaiting()
  }

  for (const { localDir, file } of findUnfinishedVideos()) {
    publishing.set(localDir, { localDir, ...file })
  }
  inOrder('Finishing earlier videos', publishMoved)
  const stopConfig = onHlsConfigSaved(() =>
    inOrder('Publishing videos at their new address', publishMoved),
  )
  const stopSessions = onStreamSession((change) => {
    const at = Date.now()
    inOrder(`Publishing on stream ${change.type}`, () => onChange(change, at))
  })
  return () => {
    isStopped = true
    clearTimeout(retry)
    stopSessions()
    stopConfig()
  }
}
