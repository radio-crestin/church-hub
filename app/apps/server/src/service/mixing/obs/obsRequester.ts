import { savesScenes } from './savesScenes'
import {
  type OBSRequest,
  obsConnection,
} from '../../livestream/obs/websocket-client'
import { MixingConflictError } from '../console/mixingErrors'
import { text } from '../planText/planText'

/** What the camera sync needs from OBS: requests, and waiting for one event. */
export interface ObsRequester {
  request<T = Record<string, unknown>>(
    requestType: string,
    requestData?: Record<string, unknown>,
  ): Promise<T>
  /** Requests OBS works through by itself, one after the other, whatever becomes of Church Hub meanwhile. */
  requestInTurn(requests: OBSRequest[]): Promise<void>
  waitForEvent<T = Record<string, unknown>>(
    eventType: string,
    match: (data: T) => boolean,
    timeoutMs: number,
  ): Promise<T>
}

/** OBS isn't connected in Livestream: nothing to measure or set. */
export class ObsNotConnectedError extends MixingConflictError {
  constructor() {
    super(
      'OBS is not connected: connect it in Settings › Livestream › OBS (or obs_connect).',
      text('obsSound.notConnected'),
    )
  }
}

/**
 * Livestream's one OBS connection, as the camera sync uses it. Never a
 * second obs-websocket client: the sync reads and sets OBS through it, and
 * what it sets is still there after a crash of OBS (savesScenes).
 */
export function obsRequester(): ObsRequester {
  if (!obsConnection.isConnected()) throw new ObsNotConnectedError()
  return {
    request: async <T>(type: string, data?: Record<string, unknown>) => {
      const response = await obsConnection.call<T>(type, data)
      savesScenes(type)
      return response
    },
    requestInTurn: async (requests) => {
      // Saved once OBS is through with them.
      for (const { requestType } of requests) savesScenes(requestType)
      await obsConnection.callInTurn(requests)
    },
    waitForEvent: <T>(
      eventType: string,
      match: (data: T) => boolean,
      timeoutMs: number,
    ) =>
      new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => {
          stop()
          reject(new Error(`OBS did not send ${eventType} in time`))
        }, timeoutMs)
        const stop = obsConnection.onEvent((type, data) => {
          if (type !== eventType || !match(data as T)) return
          clearTimeout(timer)
          stop()
          resolve(data as T)
        })
      }),
  }
}
