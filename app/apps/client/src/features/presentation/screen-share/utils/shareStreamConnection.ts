/** What a share stream's connection reports to the player. */
export interface ShareStreamHandlers {
  onOpen: () => void
  /** A control message (JSON): `source`. */
  onText: (text: string) => void
  /** A stream message (shareStreamMessages): config, video or JPEG. */
  onBinary: (message: Uint8Array) => void
  onClose: () => void
}

export interface ShareStreamConnection {
  /** A control message to the sender: the shown size, a keyframe request. */
  send: (text: string) => void
  close: () => void
}

/**
 * Opens one connection carrying the share's stream messages: the server's
 * websocket for the church's screens, the church PC's WebRTC data channel
 * for a shared screen's viewer.
 */
export type OpenShareStream = (
  handlers: ShareStreamHandlers,
) => ShareStreamConnection

/** The share's stream over the server's websocket (/api/screen-share/stream). */
export function openShareSocket(url: string): OpenShareStream {
  return (handlers) => {
    const socket = new WebSocket(url)
    socket.binaryType = 'arraybuffer'
    socket.onopen = handlers.onOpen
    socket.onmessage = (event) => {
      if (typeof event.data === 'string') handlers.onText(event.data)
      else handlers.onBinary(new Uint8Array(event.data as ArrayBuffer))
    }
    socket.onclose = handlers.onClose
    return {
      send: (text) => {
        if (socket.readyState === WebSocket.OPEN) socket.send(text)
      },
      close: () => {
        socket.onclose = null
        socket.close()
      },
    }
  }
}
