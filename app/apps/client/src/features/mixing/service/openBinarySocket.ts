import TauriWebSocket from '@tauri-apps/plugin-websocket'

import { isMobile } from '~/config'
import { isTunnelOpen } from '~/features/remote-access/tunnel/tunnelState'
import { getAuthHeaders } from '~/utils/getAuthHeaders'

export interface BinarySocketHandlers {
  onOpen: () => void
  onText: (text: string) => void
  onBytes: (bytes: Uint8Array) => void
  /** The server closed it, or it never opened (not called after `close()`). */
  onClose: () => void
}

export interface BinarySocket {
  /** Returns whether it was open to send it. */
  send: (text: string) => boolean
  close: () => void
}

function openBrowserSocket(
  url: string,
  handlers: BinarySocketHandlers,
): BinarySocket {
  const ws = new WebSocket(url)
  ws.binaryType = 'arraybuffer'
  ws.onopen = handlers.onOpen
  ws.onmessage = (event) => {
    if (typeof event.data === 'string') handlers.onText(event.data)
    else handlers.onBytes(new Uint8Array(event.data as ArrayBuffer))
  }
  ws.onclose = handlers.onClose
  return {
    send: (text) => {
      if (ws.readyState !== WebSocket.OPEN) return false
      ws.send(text)
      return true
    },
    close: () => {
      ws.onmessage = null
      ws.onclose = null
      ws.close()
    },
  }
}

/**
 * The phone app's socket without its tunnel: Tauri's plugin, as /ws uses
 * (WebSocketContext). It sends no cookie of its own, so the user's goes as
 * a header, as every request of the app does (getAuthHeaders).
 */
function openTauriSocket(
  url: string,
  handlers: BinarySocketHandlers,
): BinarySocket {
  let socket: TauriWebSocket | null = null
  let closed = false
  TauriWebSocket.connect(url, { headers: getAuthHeaders() })
    .then((ws) => {
      if (closed) return void ws.disconnect()
      socket = ws
      handlers.onOpen()
      ws.addListener((message) => {
        if (closed) return
        if (message.type === 'Text') handlers.onText(message.data)
        else if (message.type === 'Binary') {
          handlers.onBytes(Uint8Array.from(message.data))
        } else if (message.type === 'Close') {
          closed = true
          handlers.onClose()
        }
      })
    })
    .catch(() => {
      if (!closed) handlers.onClose()
    })
  return {
    send: (text) => {
      if (!socket || closed) return false
      void socket.send(text).catch(() => undefined)
      return true
    },
    close: () => {
      closed = true
      void socket?.disconnect().catch(() => undefined)
    },
  }
}

/**
 * Opens a socket to the server that carries text and binary frames (a
 * terminal's viewer, a Monitor audio stream): the browser's WebSocket, or
 * Tauri's on a phone off its WebRTC tunnel, as /ws does (WebSocketContext):
 * the tunnel carries the browser's.
 */
export function openBinarySocket(
  url: string,
  handlers: BinarySocketHandlers,
): BinarySocket {
  return isMobile() && !isTunnelOpen()
    ? openTauriSocket(url, handlers)
    : openBrowserSocket(url, handlers)
}
