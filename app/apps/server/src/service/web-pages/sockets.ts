import type { ServerWebSocket } from 'bun'

import { findOpenWebPage, streamForScreens } from './openWebPages'
import { parseWebPageInput } from './parseWebPageInput'
import {
  closeShellSocket,
  openShellSocket,
  shellMessage,
  toShell,
} from './shellLink'
import type { WebSocketData } from '../../websocket'
import { watchAccess } from '../../websocket/watchAccess'
import { streamSinkOf } from '../screen-share/streamSinkOf'
import type { Permission } from '../users'

type Socket = ServerWebSocket<WebSocketData>

/** What using a page takes, and what watching it on the screens does. */
export const OPERATOR: readonly Permission[] = ['control_room.control']
export const GUEST: readonly Permission[] = ['displays.view', ...OPERATOR]

/** What a web page socket is for (routes/web-pages.ts). */
export type WebPageSocket =
  /** The desktop app, which holds the pages. */
  | { role: 'shell' }
  /** The desktop app sending one page's picture, or its section's. */
  | { role: 'ingest'; page: string; isSection: boolean }
  /**
   * Someone watching a page, or its section; a guest (every screen is one) only
   * while it is on the screens.
   */
  | { role: 'viewer'; page: string; guest: boolean; isSection: boolean }
  /** Someone using a page from the preview. */
  | { role: 'input'; page: string }

const accessWatches = new WeakMap<Socket, () => void>()

/** The picture a socket is about: the page's, or its section's. */
function streamOf(socket: Exclude<WebPageSocket, { role: 'shell' }>) {
  const page = findOpenWebPage(socket.page)
  const isSection = 'isSection' in socket && socket.isSection
  return isSection ? page?.sectionStream : page?.stream
}

export function openWebPageSocket(ws: Socket, socket: WebPageSocket) {
  if (socket.role === 'shell') return openShellSocket(ws)
  const page = findOpenWebPage(socket.page)
  const stream = streamOf(socket)
  if (!page || !stream) return ws.close(1000, 'page closed')
  if (socket.role === 'ingest') return stream.openIngest(ws)
  if (
    socket.role === 'viewer' &&
    socket.guest &&
    stream !== streamForScreens(page)
  ) {
    return ws.close(1000, 'another section')
  }
  const needed = socket.role === 'viewer' && socket.guest ? GUEST : OPERATOR
  accessWatches.set(
    ws,
    watchAccess(ws.data, needed, () => ws.close(1008, 'refused')),
  )
  if (socket.role === 'viewer') {
    stream.openViewer(streamSinkOf(ws), {
      ...ws.data.inBand,
      guest: socket.guest,
    })
  }
}

export function webPageSocketMessage(
  ws: Socket,
  socket: WebPageSocket,
  message: string | Buffer,
) {
  if (socket.role === 'shell') return shellMessage(ws, message)
  const stream = streamOf(socket)
  if (!stream) return ws.close(1000, 'page closed')
  if (typeof message !== 'string') {
    if (socket.role !== 'ingest') return
    const { buffer, byteOffset, byteLength } = message
    stream.relayIngestMessage(
      ws,
      new Uint8Array(buffer, byteOffset, byteLength),
    )
    return
  }
  if (socket.role === 'viewer') stream.viewerMessage(streamSinkOf(ws), message)
  if (socket.role !== 'input') return
  const input = parseWebPageInput(message)
  if (input) toShell({ type: 'input', page: socket.page, input })
}

export function closeWebPageSocket(ws: Socket, socket: WebPageSocket) {
  if (socket.role === 'shell') return closeShellSocket(ws)
  accessWatches.get(ws)?.()
  const stream = streamOf(socket)
  if (socket.role === 'ingest') stream?.closeIngest(ws)
  if (socket.role === 'viewer') stream?.closeViewer(streamSinkOf(ws))
}
