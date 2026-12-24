import { randomBytes } from 'node:crypto'
import { join } from 'node:path'

import { sessionFolderName } from './sessionFolderName'
import type { StreamSession, StreamSessionChange, StreamSource } from './types'
import { createLogger } from '../../../utils/logger'
import { getDataDir } from '../../../utils/paths'

const logger = createLogger('stream-session')

type StreamSessionListener = (change: StreamSessionChange) => void

const listeners = new Set<StreamSessionListener>()
let current: StreamSession | null = null

const queued: StreamSessionChange[] = []
let notifying = false

/**
 * Tells every listener, one change at a time: a change a listener makes
 * (updateStreamSession inside `started`) waits until every listener has
 * heard the change before it, so `started` always comes first.
 */
function notify(change: StreamSessionChange) {
  queued.push(change)
  if (notifying) return
  notifying = true
  try {
    for (let next = queued.shift(); next; next = queued.shift()) {
      for (const listener of listeners) {
        // A failing listener must not stop the stream or the other listeners.
        try {
          listener(next)
        } catch (error) {
          logger.error(`Stream session listener failed: ${error}`)
        }
      }
    }
  } finally {
    notifying = false
  }
}

/** The livestream running now, or null. */
export function getStreamSession(): StreamSession | null {
  return current
}

/**
 * Calls `listener`, synchronously, when a stream starts, changes or ends:
 * a listener that sets a field (the HLS URL) does it before the stream's
 * first event goes out. A change's `session` is the session as it was then;
 * getStreamSession() has the latest. Returns the function that stops it.
 */
export function onStreamSession(listener: StreamSessionListener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Where every stream's local folder goes (CHURCH_HUB_STREAMS_DIR in tests). */
export function streamsRoot(): string {
  return process.env.CHURCH_HUB_STREAMS_DIR || join(getDataDir(), 'streams')
}

/** The local HLS folder of a relay or camera stream (see StreamSession). */
export function hlsDirOf(session: StreamSession): string {
  return join(session.localDir, 'hls')
}

/** Starts a new stream session (ending the one before, if any). */
export function startStreamSession(input: {
  source: StreamSource
  title: string | null
  youtubeUrl: string | null
  broadcastId: string | null
}): StreamSession {
  if (current) endStreamSession()
  const id = randomBytes(16).toString('hex')
  const startedAt = Date.now()
  const folder = sessionFolderName(id, startedAt)
  current = {
    ...input,
    id,
    folder,
    startedAt,
    hlsUrl: null,
    watchUrl: null,
    watchProblem: null,
    posterUrl: null,
    localDir: join(streamsRoot(), folder),
  }
  logger.info(`Stream ${folder} started (${input.source})`)
  notify({ type: 'started', session: current })
  return current
}

/** Changes the running session's fields (e.g. its HLS URL). */
export function updateStreamSession(
  patch: Partial<
    Pick<
      StreamSession,
      | 'title'
      | 'youtubeUrl'
      | 'broadcastId'
      | 'hlsUrl'
      | 'watchUrl'
      | 'watchProblem'
      | 'posterUrl'
    >
  >,
): void {
  if (!current) return
  current = { ...current, ...patch }
  notify({ type: 'updated', session: current })
}

/** Ends the running session; its listeners finish its files. */
export function endStreamSession(): void {
  const ended = current
  if (!ended) return
  current = null
  logger.info(`Stream ${ended.folder} ended`)
  notify({ type: 'ended', session: ended })
}
