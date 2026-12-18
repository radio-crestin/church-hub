import { useEffect } from 'react'

import { useWebSocket } from '~/features/presentation/hooks'
import { useDocumentVisible } from '~/hooks/useDocumentVisible'

/**
 * Tells the server the Changes view is on screen: the console's own moves are
 * logged and streamed only while someone watches (CH-259). Hidden or left,
 * it stops; back, the server logs what changed meanwhile.
 */
export function useTimelineWatch(): void {
  const { status, send } = useWebSocket()
  const visible = useDocumentVisible()

  useEffect(() => {
    if (status !== 'connected' || !visible) return
    void send({ type: 'mixing_watch', payload: { on: true } })
    return () => {
      void send({ type: 'mixing_watch', payload: { on: false } })
    }
  }, [status, visible, send])
}
