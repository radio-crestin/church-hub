import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

import { createLogger } from '~/utils/logger'
import { useOBSConnection } from './useOBSConnection'
import { connectToOBS } from '../service'
import type { ObsNeeds } from '../types'

const logger = createLogger('app:livestream:obs')
/** How soon Church Hub looks again whether OBS was closed or opened. */
const ASK_AGAIN_MS = 2000

/**
 * Connects to OBS. An OBS on this computer needs nothing typed: while it still `needs` something of the person (OBS
 * closed once, then opened), this asks again until it is connected, for as long as the page shows it.
 */
export function useConnectObs() {
  const queryClient = useQueryClient()
  const { isConnected } = useOBSConnection()
  const [needs, setNeeds] = useState<ObsNeeds | null>(null)
  const { mutate, isPending, isError } = useMutation({
    mutationFn: connectToOBS,
    onSuccess: setNeeds,
    onError: (error) => {
      logger.warn('OBS did not connect', { error: String(error) })
      setNeeds(null)
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: ['livestream', 'obs'] }),
  })
  const isWaiting = needs !== null && !isConnected

  useEffect(() => {
    if (!isWaiting || isPending) return
    const timer = setTimeout(mutate, ASK_AGAIN_MS)
    return () => clearTimeout(timer)
  }, [isWaiting, isPending, mutate])

  return {
    isConnected,
    connect: () => mutate(),
    isConnecting: isPending || isWaiting,
    needs: isWaiting ? needs : null,
    hasFailed: isError,
  }
}
