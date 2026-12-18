/**
 * Whether the phone reaches the computer over its WebRTC tunnel right now
 * (installTunnel): then window.fetch and WebSocket carry its traffic, not
 * Tauri's HTTP and WebSocket plugins.
 */
let open = false
const openedListeners = new Set<() => void>()

export function isTunnelOpen(): boolean {
  return open
}

export function setTunnelOpen(value: boolean) {
  open = value
  if (value) for (const opened of openedListeners) opened()
}

/** Calls `opened` each time a tunnel opens; returns how to stop. */
export function onTunnelOpened(opened: () => void): () => void {
  openedListeners.add(opened)
  return () => openedListeners.delete(opened)
}
