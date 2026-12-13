import type { LiveStreamInfo } from './types'
import type { StreamSession } from '../livestream/stream-session'

const OFF_AIR: LiveStreamInfo = {
  isLive: false,
  sessionId: null,
  folder: null,
  source: null,
  title: null,
  youtubeUrl: null,
  broadcastId: null,
  hlsUrl: null,
  startedAt: null,
  offsetMs: null,
}

export function toLiveStreamInfo(
  session: StreamSession | null,
  now: number,
): LiveStreamInfo {
  if (!session) return OFF_AIR
  return {
    isLive: true,
    sessionId: session.id,
    folder: session.folder,
    source: session.source,
    title: session.title,
    youtubeUrl: session.youtubeUrl,
    broadcastId: session.broadcastId,
    hlsUrl: session.hlsUrl,
    startedAt: new Date(session.startedAt).toISOString(),
    offsetMs: now - session.startedAt,
  }
}
