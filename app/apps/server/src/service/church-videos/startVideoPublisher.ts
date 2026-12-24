import { randomBytes } from 'node:crypto'

import { findUnfinishedVideos } from './findUnfinishedVideos'
import { hubVideosRequest } from './hubVideosRequest'
import type { HubVideo } from './types'
import { saveVideoFile } from './videoFile'
import { watchUrlOf } from './videoUrls'
import { createLogger } from '../../utils/logger'
import { toErrorMessage } from '../../utils/toErrorMessage'
import {
  getStreamSession,
  onStreamSession,
  type StreamSession,
  type StreamSessionChange,
  updateStreamSession,
} from '../livestream/stream-session'
import { getCloudIdentity } from '../sync/cloud/cloudIdentityStore'

const logger = createLogger('church-videos')

const RETRY_MS = 2000
const MAX_RETRY_MS = 60_000
/** The hub won't take the video however often it is sent. */
const REFUSED_FOR_GOOD =
  /^Sync service (400|403|404|409 video_id_taken|410|413)/

interface Publishing {
  localDir: string
  video: HubVideo
  isPublished: boolean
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
 * stream's folder until the hub has it, across restarts. Without the cloud
 * nothing is published. Returns the function that stops it.
 */
export function startVideoPublisher(): () => void {
  const publishing = new Map<string, Publishing>()
  let failures = 0
  let retry: ReturnType<typeof setTimeout> | undefined
  let isStopped = false
  // One change or publish at a time, in order.
  let queue: Promise<void> = Promise.resolve()
  const inOrder = (what: string, work: () => Promise<void>) => {
    queue = queue.then(work).catch((error) => {
      logger.error(`${what} failed: ${toErrorMessage(error)}`)
    })
  }

  const publishOne = async (key: string, item: Publishing) => {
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
  }

  const publishWaiting = async () => {
    clearTimeout(retry)
    try {
      for (const [key, item] of publishing) {
        if (!item.isPublished) await publishOne(key, item)
      }
      failures = 0
    } catch (error) {
      if (isStopped) return
      const wait = Math.min(RETRY_MS * 2 ** failures++, MAX_RETRY_MS)
      logger.warning(
        `Videos not on the hub yet, again in ${wait / 1000} s: ${toErrorMessage(error)}`,
      )
      retry = setTimeout(
        () => inOrder('Publishing videos', publishWaiting),
        wait,
      )
      retry.unref?.()
    }
  }

  const begin = async (session: StreamSession): Promise<Publishing | null> => {
    const identity = await getCloudIdentity()
    if (!identity) return null
    const id = randomBytes(16).toString('hex')
    const running = getStreamSession()
    if (running?.id === session.id) {
      updateStreamSession({ watchUrl: watchUrlOf(id, identity.serviceUrl) })
    }
    const item = {
      localDir: session.localDir,
      video: { id } as HubVideo,
      isPublished: false,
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
    item.video = video
    item.isPublished = false
    await saveVideoFile(item.localDir, item)
    await publishWaiting()
  }

  for (const { localDir, file } of findUnfinishedVideos()) {
    publishing.set(localDir, { localDir, ...file })
  }
  if (publishing.size > 0) inOrder('Finishing earlier videos', publishWaiting)
  const stopSessions = onStreamSession((change) => {
    const at = Date.now()
    inOrder(`Publishing on stream ${change.type}`, () => onChange(change, at))
  })
  return () => {
    isStopped = true
    clearTimeout(retry)
    stopSessions()
  }
}
