import TauriWebSocket from '@tauri-apps/plugin-websocket'

import { getApiUrl, getWsUrl, isMobile } from '~/config'
import { isTunnelOpen } from '~/features/remote-access/tunnel/tunnelState'
import { getStoredUserToken } from '~/service/api-url'
import { createLogger } from '~/utils/logger'

const logger = createLogger('WebSocket')

export interface ServerSocketEvents {
  onOpen: () => void
  onMessage: (text: string) => void
  onError: () => void
  /** Once per socket, whether it closed, failed to open or was closed here. */
  onClose: () => void
}

export interface ServerSocket {
  send: (text: string) => Promise<boolean>
  close: () => void
}

// The phone app uses Tauri's WebSocket plugin, unless its WebRTC tunnel is
// open: then the browser's WebSocket, which the tunnel carries.
const usesTauriWebSocket = () => isMobile() && !isTunnelOpen()

/** The server's `/ws` address, or null when no server is configured. */
function serverSocketUrl(): string | null {
  const base = getWsUrl() || getApiUrl()?.replace(/^http/, 'ws')
  if (!base) return null
  const url = `${base}/ws`
  // Tauri's socket carries no cookie: the phone signs in by its token.
  const token = usesTauriWebSocket() ? getStoredUserToken() : null
  return token ? `${url}?token=${encodeURIComponent(token)}` : url
}

/**
 * Opens a socket to the server: the browser's, or Tauri's on the phone app.
 * Both report through the same events, so the connection's logic is one.
 * Null when no server is configured.
 */
export function openServerSocket(
  events: ServerSocketEvents,
): { socket: ServerSocket; url: string } | null {
  const url = serverSocketUrl()
  if (!url) return null
  let closed = false
  const closeOnce = () => {
    if (closed) return
    closed = true
    events.onClose()
  }
  const socket = usesTauriWebSocket()
    ? openTauriSocket(url, events, closeOnce)
    : openBrowserSocket(url, events, closeOnce)
  return { socket, url }
}

function openBrowserSocket(
  url: string,
  events: ServerSocketEvents,
  closeOnce: () => void,
): ServerSocket {
  const ws = new WebSocket(url)
  ws.onopen = events.onOpen
  ws.onmessage = (event) => events.onMessage(String(event.data))
  ws.onerror = events.onError
  ws.onclose = closeOnce
  return {
    send: async (text) => {
      if (ws.readyState !== WebSocket.OPEN) return false
      ws.send(text)
      return true
    },
    close: () => ws.close(),
  }
}

function openTauriSocket(
  url: string,
  events: ServerSocketEvents,
  closeOnce: () => void,
): ServerSocket {
  let ws: TauriWebSocket | null = null
  let closing = false
  TauriWebSocket.connect(url).then(
    (connected) => {
      if (closing) {
        void connected.disconnect().catch(() => {})
        return
      }
      ws = connected
      connected.addListener((message) => {
        if (message.type === 'Close') {
          ws = null
          closeOnce()
        } else if (typeof message.data === 'string') {
          events.onMessage(message.data)
        } else if (message.data instanceof ArrayBuffer) {
          events.onMessage(new TextDecoder().decode(message.data))
        }
      })
      events.onOpen()
    },
    (error: unknown) => {
      logger.debug(`Tauri WebSocket failed to connect: ${error}`)
      events.onError()
      closeOnce()
    },
  )
  return {
    send: async (text) => {
      if (!ws) return false
      try {
        await ws.send(text)
        return true
      } catch {
        return false
      }
    },
    close: () => {
      closing = true
      const current = ws
      ws = null
      current?.disconnect().catch((error: unknown) => {
        logger.debug(`Tauri WebSocket disconnect failed: ${error}`)
      })
      closeOnce()
    },
  }
}
