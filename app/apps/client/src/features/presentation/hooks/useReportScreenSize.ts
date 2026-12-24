import { useEffect } from 'react'

import { useWebSocket } from './useWebSocket'
import type { ScreenSize } from '../types'

/**
 * Tells the server how large this window draws the screen, each time it
 * changes and on every new socket, so the previews draw the same picture
 * (useScreenSize). `enabled: false` for a window that only follows a screen
 * (someone's phone): its size is not the projector's.
 */
export function useReportScreenSize(
  screenId: number,
  { width, height }: ScreenSize,
  { enabled }: { enabled: boolean },
): void {
  const { send, status } = useWebSocket()
  const connected = status === 'connected'
  useEffect(() => {
    if (!enabled || !connected || !width || !height) return
    void send({ type: 'screen_size', payload: { screenId, width, height } })
  }, [enabled, connected, send, screenId, width, height])
}
