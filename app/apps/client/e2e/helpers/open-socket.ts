import { WebSocket } from 'ws'

import { trustingAgent } from './trusted-computer'

export interface SocketMessage {
  type: string
  payload?: Record<string, unknown>
}

/** A socket like the app's: signed in with `?token=`, or none. */
export async function openSocket(baseURL: string, token?: string) {
  const query = token ? `?token=${encodeURIComponent(token)}` : ''
  const socket = new WebSocket(
    `${baseURL.replace(/^http/, 'ws')}/ws${query}`,
    baseURL.startsWith('https:') ? { agent: trustingAgent(baseURL) } : {},
  )
  const messages: SocketMessage[] = []
  socket.onmessage = (event) => messages.push(JSON.parse(String(event.data)))
  await new Promise<void>((resolve, reject) => {
    socket.onopen = () => resolve()
    socket.onerror = () => reject(new Error('The socket did not open'))
  })
  return {
    messages,
    send: (message: SocketMessage) => socket.send(JSON.stringify(message)),
    close: () => socket.close(),
  }
}

export type OpenSocket = Awaited<ReturnType<typeof openSocket>>
