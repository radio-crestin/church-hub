import type { ServerWebSocket } from 'bun'

import { listenPermission } from './listenPermission'
import type { MonitorEnd } from './types'
import type { WebSocketData } from '../../../../websocket'
import { socketHolds } from '../../../../websocket/socketAuth'
import { mixingLogger } from '../../logger'

/** Longer than socketHolds remembers an answer, so each look is a fresh one. */
const RECHECK_MS = 3000

const REFUSED: MonitorEnd = {
  code: 'refused',
  message: 'This account may not listen any more.',
}

/**
 * Listening can go on for hours, so a listener's account is looked up while
 * it does: signed out, turned off or without the permission its mix needs, it
 * is told and cut off. Only who signed in with a token has one to look up. Returns the stop.
 */
export function watchListenerAccess(
  ws: ServerWebSocket<WebSocketData>,
  mixKey: string,
): () => void {
  if (!ws.data.tokens?.length) return () => {}
  const needed = [listenPermission(mixKey)]
  const timer = setInterval(() => {
    socketHolds(ws.data, needed).then(
      (held) => {
        if (held) return
        clearInterval(timer)
        ws.send(JSON.stringify({ type: 'error', ...REFUSED }))
        ws.close(1008, REFUSED.code)
      },
      (error: unknown) =>
        mixingLogger.error('Could not look up a listener’s account', {
          error: String(error),
        }),
    )
  }, RECHECK_MS)
  return () => clearInterval(timer)
}
