/**
 * The song updates' worker thread: downloading, reading and comparing
 * thousands of songs is CPU and SQLite work that would otherwise hold up the
 * server's main thread, and so every request the app makes meanwhile.
 * A separate entrypoint of the compiled sidecar (scripts/compile.ts).
 */
import { runSongUpdates } from './runSongUpdates'
import type { SongUpdatesRun } from './types'
import { closeDatabase, connectDatabase } from '../../../db'

declare const self: Worker

let connected = false

/** A restore is about to replace the database file: let go of it now. */
interface CloseRequest {
  type: 'close'
}

const isCloseRequest = (data: unknown): data is CloseRequest =>
  (data as CloseRequest | null)?.type === 'close'

self.onmessage = async (event: MessageEvent<SongUpdatesRun | CloseRequest>) => {
  if (isCloseRequest(event.data)) {
    closeDatabase()
    self.postMessage({ type: 'closed' })
    return
  }
  if (!connected) {
    connectDatabase()
    connected = true
  }
  try {
    const changed = await runSongUpdates(event.data)
    self.postMessage({ type: 'done', changed })
  } catch (error) {
    self.postMessage({ type: 'failed', error: String(error) })
  }
}
