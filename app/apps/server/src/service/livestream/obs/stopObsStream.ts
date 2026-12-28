import { obsConnection } from './websocket-client'

const STOP_TIMEOUT_MS = 10_000

/**
 * Ends OBS's stream, one it keeps reconnecting too, and waits until it is
 * over: only then does OBS take other stream settings or a new start.
 */
export async function stopObsStream(): Promise<void> {
  if (!obsConnection.getStreamingStatus().isStreaming) return
  let timer: ReturnType<typeof setTimeout> | undefined
  let unsubscribe = () => {}
  const stopped = new Promise<void>((resolve, reject) => {
    unsubscribe = obsConnection.onEvent((eventType, { outputState }) => {
      if (
        eventType === 'StreamStateChanged' &&
        outputState === 'OBS_WEBSOCKET_OUTPUT_STOPPED'
      )
        resolve()
    })
    timer = setTimeout(
      () => reject(new Error('OBS did not stop its stream in time')),
      STOP_TIMEOUT_MS,
    )
  })
  try {
    await Promise.all([obsConnection.stopStreaming(), stopped])
  } finally {
    clearTimeout(timer)
    unsubscribe()
  }
}
