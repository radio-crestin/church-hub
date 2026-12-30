import { Agent } from 'node:http'

import { askServer } from './askServer'
import { announceLinkSocket, LINK_SOCKET_HEADER } from './linkSockets'
import { getRemoteAccessOrigin } from './remoteAccessListener'
import type { TunnelSocket, TunnelTarget } from './tunnelSession'

/**
 * Where one phone's tunnel replays: on the remote-access listener, so the
 * server sees its requests as coming from elsewhere, never from this machine.
 */
export function remoteAccessTarget(): TunnelTarget {
  const agent = new Agent({ keepAlive: true, maxFreeSockets: 8 })
  return {
    origin: getRemoteAccessOrigin(),
    fetch: (url, request) => askServer(agent, url, request),
    close: () => agent.destroy(),
    openSocket: (url, link) => {
      const { key, forget } = announceLinkSocket(link)
      const socket = new WebSocket(url, {
        headers: { [LINK_SOCKET_HEADER]: key },
        // Bun takes headers; the types are the browser's.
      } as unknown as string[])
      socket.addEventListener('open', forget)
      socket.addEventListener('close', forget)
      // A binary frame (a terminal's output) arrives as bytes, not a Blob.
      socket.binaryType = 'arraybuffer'
      return socket as TunnelSocket
    },
  }
}
