import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'

import { useWebSocket } from '~/features/presentation/hooks'
import { useDocumentVisible } from '~/hooks/useDocumentVisible'
import { agentQueryKey } from '../agents/constants'
import {
  MIX_LOCATORS_QUERY_KEY,
  MIX_PARAMS_QUERY_KEY,
  MIX_SCENES_QUERY_KEY,
} from '../constants'

/** How many parts of the page on screen need the mixer's news now: one leaving never ends it for the others. */
let subscribers = 0

/**
 * Asks the server for every console parameter move (`params`), snapshot,
 * locator, broadcast mix and OBS sync change while something that shows them is
 * on screen (CH-259: pushed only while visible), and reads them again after a
 * time away, since they weren't sent. Any part that shows them may ask.
 */
export function useMixingSubscription(): void {
  const { status, send } = useWebSocket()
  const queryClient = useQueryClient()
  const visible = useDocumentVisible()
  const subscribedBefore = useRef(false)

  useEffect(() => {
    if (status !== 'connected' || !visible) return
    subscribers++
    if (subscribers === 1)
      void send({ type: 'mixing_subscribe', payload: { on: true } })
    if (subscribedBefore.current) {
      for (const queryKey of [
        MIX_PARAMS_QUERY_KEY,
        MIX_SCENES_QUERY_KEY,
        MIX_LOCATORS_QUERY_KEY,
        agentQueryKey('broadcast'),
        agentQueryKey('obs_sync'),
      ]) {
        void queryClient.invalidateQueries({ queryKey })
      }
    }
    subscribedBefore.current = true
    return () => {
      subscribers--
      if (subscribers === 0)
        void send({ type: 'mixing_subscribe', payload: { on: false } })
    }
  }, [status, visible, send, queryClient])
}
