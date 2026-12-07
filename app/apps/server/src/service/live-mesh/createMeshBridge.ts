import type { LiveMeshPort, MeshMessage, MeshPeer } from './types'

type Listener = (message: MeshMessage, from: MeshPeer) => void

/**
 * The mesh as the browser server's worker sees it: the page runs the
 * WebRTC (a worker has none), so what live-sync broadcasts is posted to
 * the page (`send`), and what the page's peers sent comes in by `receive`.
 */
export function createMeshBridge(send: (message: MeshMessage) => void) {
  const listeners = new Set<Listener>()
  const port: LiveMeshPort = {
    broadcast: send,
    onMessage(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
  return {
    port,
    receive(message: MeshMessage, from: MeshPeer): void {
      for (const listener of listeners) listener(message, from)
    },
  }
}
