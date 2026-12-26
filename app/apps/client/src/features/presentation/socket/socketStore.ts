import { useSyncExternalStore } from 'react'

import type { ScreenSize } from '../types'

export type WebSocketStatus =
  | 'connecting'
  | 'connected'
  | 'disconnected'
  | 'error'

export interface WebSocketDebugInfo {
  status: WebSocketStatus
  url: string | null
  messageCount: number
  presentationStateCount: number
  lastMessageAt: number | null
  lastPresentationUpdatedAt: number | null
  lastSlideIndex: number | null
  staleMessagesBlocked: number
  missedPongs: number
  disconnectCount: number
  /** The last `song_updated`'s time: what shows a song refetches on it. */
  songUpdatedAt: number | null
  /** Since when no socket has been open (epoch ms); null while one is. */
  downSince: number | null
  /** The size each open screen's window draws at, by screen id. */
  screenSizes: Record<number, ScreenSize>
}

/**
 * The server socket's state, outside React: it changes on every message, so
 * a context holding it re-rendered every window on each one. Components
 * read only the part they show (useSocketValue), and re-render only when it
 * changes.
 */
let info: WebSocketDebugInfo = {
  status: 'disconnected',
  url: null,
  messageCount: 0,
  presentationStateCount: 0,
  lastMessageAt: null,
  lastPresentationUpdatedAt: null,
  lastSlideIndex: null,
  staleMessagesBlocked: 0,
  missedPongs: 0,
  disconnectCount: 0,
  songUpdatedAt: null,
  downSince: null,
  screenSizes: {},
}
const listeners = new Set<() => void>()

export function getSocketInfo(): WebSocketDebugInfo {
  return info
}

export function updateSocketInfo(
  change:
    | Partial<WebSocketDebugInfo>
    | ((current: WebSocketDebugInfo) => Partial<WebSocketDebugInfo>),
): void {
  const patch = typeof change === 'function' ? change(info) : change
  info = { ...info, ...patch }
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/**
 * One value of the socket's state; the component re-renders only when it
 * changes. The selector must return a primitive or a stable object.
 */
export function useSocketValue<T>(select: (info: WebSocketDebugInfo) => T): T {
  return useSyncExternalStore(
    subscribe,
    () => select(info),
    () => select(info),
  )
}

export function useSocketStatus(): WebSocketStatus {
  return useSocketValue((current) => current.status)
}

/** Whether the socket is open: pushed updates arrive, nothing need poll. */
export function useSocketConnected(): boolean {
  return useSocketValue((current) => current.status === 'connected')
}

/** All of it, for the debug panel only: it re-renders on every message. */
export function useSocketDebugInfo(): WebSocketDebugInfo {
  return useSocketValue((current) => current)
}

/** The last `song_updated`'s time, for what shows a song to refetch it. */
export function useSongUpdateTimestamp(): number | null {
  return useSocketValue((current) => current.songUpdatedAt)
}
