import { useCallback, useEffect, useRef } from 'react'

import { webPageInputUrl } from '../service/webPageUrls'
import type { WebPageInput } from '../types'

const RECONNECT_MS = 1_000

/**
 * Sends what someone does on the preview to the page, in order, over a socket
 * of its own while `enabled`. Pointer moves and wheel turns go once a frame.
 */
export function useWebPageInput(pageId: string, enabled: boolean) {
  const socketRef = useRef<WebSocket | null>(null)

  useEffect(() => {
    const url = enabled ? webPageInputUrl(pageId) : null
    if (!url) return
    let retry: ReturnType<typeof setTimeout> | undefined
    let closed = false
    const connect = () => {
      const socket = new WebSocket(url)
      socketRef.current = socket
      socket.onclose = () => {
        if (!closed) retry = setTimeout(connect, RECONNECT_MS)
      }
    }
    connect()
    return () => {
      closed = true
      clearTimeout(retry)
      socketRef.current?.close()
      socketRef.current = null
    }
  }, [pageId, enabled])

  const frameRef = useRef(0)
  const lateRef = useRef<WebPageInput | null>(null)
  const sendNow = useCallback((input: WebPageInput) => {
    const socket = socketRef.current
    if (socket?.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(input))
    }
  }, [])
  const flush = useCallback(() => {
    cancelAnimationFrame(frameRef.current)
    frameRef.current = 0
    if (lateRef.current) sendNow(lateRef.current)
    lateRef.current = null
  }, [sendNow])
  useEffect(
    () => () => {
      cancelAnimationFrame(frameRef.current)
      // Its page may come back: the next move asks for a frame again.
      frameRef.current = 0
      lateRef.current = null
    },
    [],
  )

  return useCallback(
    (input: WebPageInput) => {
      const late = lateRef.current
      if (input.kind !== 'move' && input.kind !== 'wheel') {
        flush()
        sendNow(input)
        return
      }
      if (late && late.kind !== input.kind) flush()
      const sameWheel = late?.kind === 'wheel' && input.kind === 'wheel'
      lateRef.current = sameWheel
        ? { ...input, dx: late.dx + input.dx, dy: late.dy + input.dy }
        : input
      frameRef.current ||= requestAnimationFrame(flush)
    },
    [flush, sendNow],
  )
}
