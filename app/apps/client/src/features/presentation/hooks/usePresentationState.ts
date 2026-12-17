import { useQuery } from '@tanstack/react-query'

import { createLogger } from '~/utils/logger'
import { useCanSeeScreen } from './useCanSeeScreen'
import { getPresentationState } from '../service/presentation'

const logger = createLogger('app:presentation:state')

export const presentationStateQueryKey = ['presentation', 'state']

/**
 * What the screens show now, for a user who may see it (useCanSeeScreen):
 * anyone else asks the server nothing and gets no state.
 */
export function usePresentationState() {
  const canSeeScreen = useCanSeeScreen()
  return useQuery({
    enabled: canSeeScreen,
    queryKey: presentationStateQueryKey,
    queryFn: async () => {
      logger.debug('Polling presentation state')
      const state = await getPresentationState()
      logger.debug(
        `State polled: isHidden=${state.isHidden}, updatedAt=${state.updatedAt}, songSlideId=${state.currentSongSlideId}`,
      )
      return state
    },
    // Use longer polling as fallback - WebSocket handles real-time updates
    refetchInterval: 10000,
    // Keep data fresh on window focus
    refetchOnWindowFocus: true,
    // Consider data fresh for 5 seconds to reduce unnecessary refetches
    staleTime: 5000,
  })
}
