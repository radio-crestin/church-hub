import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'

import { useWebSocket } from '~/features/presentation/hooks'
import { useDocumentVisible } from '~/hooks/useDocumentVisible'
import { MIX_PARAMS_QUERY_KEY } from '../constants'

/**
 * Asks the server for every console parameter move (`params`) while the
 * Mixing page is on screen (CH-259: pushed only while visible), and reads
 * the shown blocks again after a time away, since their moves weren't sent.
 */
export function useMixingSubscription(): void {
  const { status, send } = useWebSocket()
  const queryClient = useQueryClient()
  const visible = useDocumentVisible()
  const subscribedBefore = useRef(false)

  useEffect(() => {
    if (status !== 'connected' || !visible) return
    void send({ type: 'mixing_subscribe', payload: { on: true } })
    if (subscribedBefore.current) {
      void queryClient.invalidateQueries({ queryKey: MIX_PARAMS_QUERY_KEY })
    }
    subscribedBefore.current = true
    return () => {
      void send({ type: 'mixing_subscribe', payload: { on: false } })
    }
  }, [status, visible, send, queryClient])
}
