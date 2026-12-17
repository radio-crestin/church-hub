import { useQuery } from '@tanstack/react-query'

import { createLogger } from '~/utils/logger'
import { getPresentationState } from '../service/presentation'
import { useSocketConnected } from '../socket/socketStore'

const logger = createLogger('app:presentation:state')

export const presentationStateQueryKey = ['presentation', 'state']

/** How often the state is read while the socket is down. */
const POLL_MS = 10_000

/**
 * The presentation's state. The socket pushes every change (and the whole
 * state each time it opens), so it is read over HTTP only at first and
 * while the socket is down.
 */
export function usePresentationState() {
  const socketConnected = useSocketConnected()
  return useQuery({
    queryKey: presentationStateQueryKey,
    queryFn: async () => {
      logger.debug('Reading presentation state')
      const state = await getPresentationState()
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
