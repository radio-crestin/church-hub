import TauriWebSocket from '@tauri-apps/plugin-websocket'

import { getApiUrl, getWsUrl, isMobile } from '~/config'
import { isTunnelOpen } from '~/features/remote-access/tunnel/tunnelState'

export interface TerminalSocketHandlers {
  onOpen: () => void
  onText: (text: string) => void
  onBytes: (bytes: Uint8Array) => void
  onClose: () => void
}

export interface TerminalSocket {
  send: (text: string) => void
  close: () => void
}

/** The terminal socket's address, next to /ws: `…/ws/terminal?ticket=&cols=&rows=&from=`. */
export function terminalSocketUrl(query: URLSearchParams): string | null {
  const base = getWsUrl() ?? getApiUrl()?.replace(/^http/, 'ws') ?? null
  return base && `${base}/ws/terminal?${query}`
}

function openBrowserSocket(
  url: string,
  handlers: TerminalSocketHandlers,
): TerminalSocket {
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
      if (ws.readyState === WebSocket.OPEN) ws.send(text)
    },
    close: () => {
      ws.onclose = null
      ws.close()
    },
  }
}

/** The phone app's socket without its tunnel: Tauri's plugin, as /ws uses (WebSocketContext). */
function openTauriSocket(
  url: string,
  handlers: TerminalSocketHandlers,
): TerminalSocket {
  let socket: TauriWebSocket | null = null
  let closed = false
  TauriWebSocket.connect(url)
    .then((ws) => {
      if (closed) return void ws.disconnect()
      socket = ws
      handlers.onOpen()
      ws.addListener((message) => {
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
    send: (text) => void socket?.send(text).catch(() => undefined),
    close: () => {
      closed = true
      void socket?.disconnect().catch(() => undefined)
    },
  }
}

/** Opens a terminal's viewer socket: the browser's WebSocket, or Tauri's on a phone off its tunnel. */
export function openTerminalSocket(
  url: string,
  handlers: TerminalSocketHandlers,
): TerminalSocket {
  return isMobile() && !isTunnelOpen()
    ? openTauriSocket(url, handlers)
    : openBrowserSocket(url, handlers)
}
