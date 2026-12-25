import type { HlsUploadStatus } from './types'
import { broadcastHlsStatus } from '../../../../websocket'

const IDLE: HlsUploadStatus = {
  state: 'idle',
  folder: null,
  hlsUrl: null,
  watchUrl: null,
  watchProblem: null,
  eventsUrl: null,
  hasVideo: false,
  segmentsUploaded: 0,
  segmentsWaiting: 0,
  behindSeconds: 0,
  lastError: null,
  updatedAt: 0,
}

let current = IDLE

/** The latest stream's upload, or idle. */
export function getHlsStatus(): HlsUploadStatus {
  return current
}

/** Sets the status, telling the pages when it changed. */
export function publishHlsStatus(
  status: Omit<HlsUploadStatus, 'updatedAt'>,
): void {
  const { updatedAt: _, ...previous } = current
  if (JSON.stringify(previous) === JSON.stringify(status)) return
  current = { ...status, updatedAt: Date.now() }
  broadcastHlsStatus(current)
}
