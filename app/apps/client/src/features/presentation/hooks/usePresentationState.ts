import { useQuery, useQueryClient } from '@tanstack/react-query'

import { useLiveReturns } from '~/features/kept-pages/hooks/useLiveReturns'
import { createLogger } from '~/utils/logger'
import { useCanSeeScreen } from './useCanSeeScreen'
import { getPresentationState } from '../service/presentation'
import { useSocketConnected } from '../socket/socketStore'
import type { PresentationState } from '../types'

const logger = createLogger('app:presentation:state')

export const presentationStateQueryKey = ['presentation', 'state']

/** How often the state is read while the socket is down. */
const POLL_MS = 10_000

/**
 * The presentation's state. The socket pushes every change (and the whole
 * state each time it opens), so it is read over HTTP only at first and
 * while the socket is down. Only for a user who may see the screens
 * (useCanSeeScreen): anyone else asks the server nothing and gets no state.
 */
export function usePresentationState() {
  const canSeeScreen = useCanSeeScreen()
  const socketConnected = useSocketConnected()
  const queryClient = useQueryClient()
  // A page back on screen reads the state as it is now in its first frame.
  useLiveReturns()
  return useQuery({
    enabled: canSeeScreen,
    queryKey: presentationStateQueryKey,
    queryFn: async () => {
      logger.debug('Reading presentation state')
      const state = await getPresentationState()
      // A read taken before a change may land after the socket pushed it:
      // never go back to the older state.
      const current = queryClient.getQueryData<PresentationState>(
        presentationStateQueryKey,
      )
      if (current && current.updatedAt > state.updatedAt) return current
      logger.debug(
        `State read: isHidden=${state.isHidden}, updatedAt=${state.updatedAt}, songSlideId=${state.currentSongSlideId}`,
      )
      return state
    },
    refetchInterval: socketConnected ? false : POLL_MS,
    // Pushed while connected: focusing a window has nothing to fetch then.
    staleTime: socketConnected ? Infinity : 5000,
  })
}
