import type { ServerWebSocket } from 'bun'

import { waitingBytes } from '../../../../websocket/waitingBytes'
import type { LinkShare } from '../../../remote-access/pageOutbox'
import { mixingLogger } from '../../logger'
import { MAX_SIZE, MIN_SIZE } from '../constants'
import { ConversationSession } from '../conversation/ConversationSession'
import { conversationMessage } from '../conversation/conversationMessage'
import type { RunningSession } from '../createSession'
import { terminalRegistry } from '../terminalRegistry'
import type { TerminalControl, ViewerSink } from '../types'

/** What a terminal socket was opened with (its redeemed ticket and the viewer's size). */
export interface TerminalSocketData {
  terminalId: string
  canInput: boolean
  /** Opened from another device (not a loopback request). */
  remote: boolean
  from: number | null
  cols: number
  rows: number
  /** Set once attached: the session it attached to, and its viewer id there. */
  viewerId?: number
  session?: RunningSession
}

type Socket = ServerWebSocket<{
  terminal?: TerminalSocketData
  link?: LinkShare
}>

/** Viewers on other devices, let go when an administrator turns that off. */
const remoteSockets = new Set<Socket>()

/** "Terminals from other devices" was turned off: every viewer elsewhere is let go. */
export function closeRemoteViewers(): void {
  for (const ws of remoteSockets) {
    ws.send(JSON.stringify({ t: 'closed' } satisfies TerminalControl))
    ws.close(1000, 'closed')
  }
  remoteSockets.clear()
}

/**
 * A size within bounds; a missing or blank one (`Number(null)` is 0) is
 * the fallback, never the 2-column minimum.
 */
const clampSize = (value: unknown, fallback: number) => {
  if (value === null || value === undefined || value === '') return fallback
  const number = Math.round(Number(value))
  if (!Number.isFinite(number)) return fallback
  return Math.min(MAX_SIZE, Math.max(MIN_SIZE, number))
}

/** A socket's size from the URL (`cols`, `rows`) and where it resumes (`from`). */
export function socketSize(
  url: URL,
): Pick<TerminalSocketData, 'from' | 'cols' | 'rows'> {
  const from = Number(url.searchParams.get('from'))
  return {
    from:
      url.searchParams.has('from') && Number.isInteger(from) && from >= 0
        ? from
        : null,
    cols: clampSize(url.searchParams.get('cols'), 100),
    rows: clampSize(url.searchParams.get('rows'), 30),
  }
}

function sinkOf(ws: Socket): ViewerSink {
  const control = (message: TerminalControl) => ws.send(JSON.stringify(message))
  return {
    // Not taken (0): it opens again where it was, rather than miss a part.
    output: (bytes) => {
      if (ws.send(bytes) === 0) ws.close(1000, 'closed')
    },
    control,
    pending: () => waitingBytes(ws),
    close: () => ws.close(1000, 'closed'),
  }
}

/** The socket opened: it attaches as a viewer (AI Mixing's attach_terminal), or is told the terminal is gone. */
export function openTerminalSocket(ws: Socket): void {
  const data = ws.data.terminal
  if (!data) return
  if (data.remote) remoteSockets.add(ws)
  const session = terminalRegistry.get(data.terminalId)
  if (!session) {
    ws.send(JSON.stringify({ t: 'closed' } satisfies TerminalControl))
    ws.close(1000, 'closed')
    return
  }
  data.session = session
  data.viewerId = session.attach(sinkOf(ws), {
    from: data.from,
    cols: data.cols,
    rows: data.rows,
    canInput: data.canInput,
  })
}

/**
 * A viewer's message (never logged: it is what they type). Binary frames
 * and `{t:'input'}` are input (AI Mixing's write_terminal), refused to a
 * viewer who may only watch; `resize` and `activate` set the PTY's size.
 * A conversation takes `say`, `answer` and `stop` instead.
 */
export function terminalSocketMessage(
  ws: Socket,
  message: string | Buffer,
): void {
  const data = ws.data.terminal
  const session = data?.session
  // A socket of a session since replaced speaks for nobody: its viewer id
  // belongs to the old session, and the new one numbers its own.
  if (
    !data ||
    data.viewerId === undefined ||
    !session ||
    terminalRegistry.get(data.terminalId) !== session
  ) {
    return
  }
  if (session instanceof ConversationSession) {
    if (typeof message !== 'string') return
    if (!conversationMessage(session, data.viewerId, message)) {
      ws.send(
        JSON.stringify({
          t: 'error',
          message: 'read-only',
        } satisfies TerminalControl),
      )
    }
    return
  }
  if (typeof message !== 'string') {
    session.write(data.viewerId, new Uint8Array(message))
    return
  }
  let parsed: { t?: unknown; data?: unknown; cols?: unknown; rows?: unknown }
  try {
    parsed = JSON.parse(message)
  } catch {
    mixingLogger.debug('A terminal viewer sent something unreadable')
    return
  }
  switch (parsed.t) {
    case 'input':
      if (typeof parsed.data !== 'string') return
      if (!session.write(data.viewerId, parsed.data)) {
        ws.send(
          JSON.stringify({
            t: 'error',
            message: 'read-only',
          } satisfies TerminalControl),
        )
      }
      return
    case 'resize':
      session.resize(
        data.viewerId,
        clampSize(parsed.cols, data.cols),
        clampSize(parsed.rows, data.rows),
      )
      return
    case 'activate':
      session.activate(data.viewerId)
      return
  }
}

/** The viewer left (AI Mixing's detach_terminal): the terminal keeps running. */
export function closeTerminalSocket(ws: Socket): void {
  const data = ws.data.terminal
  remoteSockets.delete(ws)
  if (!data || data.viewerId === undefined) return
  // From the session it attached to, never a later one with the same id.
  data.session?.detach(data.viewerId)
}
