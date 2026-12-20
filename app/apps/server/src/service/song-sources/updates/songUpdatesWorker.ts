/**
 * The song updates' worker thread: downloading, reading and comparing
 * thousands of songs is CPU and SQLite work that would otherwise hold up the
 * server's main thread, and so every request the app makes meanwhile.
 * A separate entrypoint of the compiled sidecar (scripts/compile.ts).
 *
 * It borrows the server's library version index rather than building its
 * own, and tells the server the songs it saved, so the server's stays up to
 * date (see songUpdatesRunner.ts for the server's side).
 */
// First: its imports reach werift (see reflectMetadata.ts).
import '../../../reflectMetadata'

import { runSongUpdates } from './runSongUpdates'
import type { SongUpdatesRun } from './types'
import { closeDatabase, connectDatabase } from '../../../db'
import {
  borrowLibraryVersionIndexFrom,
  type LibraryVersionIndex,
  takeChangedLibrarySongs,
  trackLibrarySongChanges,
} from '../../songs'

declare const self: Worker

type ServerMessage =
  | ({ type: 'run' } & SongUpdatesRun)
  | { type: 'library-index'; index: LibraryVersionIndex | null }
  /** A restore is about to replace the database file: let go of it now. */
  | { type: 'close' }

let connected = false
let lent: ((index: LibraryVersionIndex | null) => void) | null = null

borrowLibraryVersionIndexFrom(
  () =>
    new Promise((resolve) => {
      lent = resolve
      self.postMessage({ type: 'library-index-wanted' })
    }),
)
trackLibrarySongChanges()

function tellLibraryChanges(): void {
  const songIds = takeChangedLibrarySongs()
  if (songIds.length > 0) self.postMessage({ type: 'library-changed', songIds })
}

self.onmessage = async (event: MessageEvent<ServerMessage>) => {
  const message = event.data
  if (message.type === 'close') {
    closeDatabase()
    self.postMessage({ type: 'closed' })
    return
  }
  if (message.type === 'library-index') {
    lent?.(message.index)
    lent = null
    return
  }
  if (!connected) {
    connectDatabase()
    connected = true
  }
  try {
    const changed = await runSongUpdates(message, tellLibraryChanges)
    self.postMessage({ type: 'done', changed })
  } catch (error) {
    tellLibraryChanges()
    self.postMessage({ type: 'failed', error: String(error) })
  }
}
