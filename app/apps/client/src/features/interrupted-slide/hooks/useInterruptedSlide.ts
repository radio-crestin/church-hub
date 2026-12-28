import { useQuery } from '@tanstack/react-query'

import { useCanPresent } from '~/features/presentation/hooks/useCanPresent'
import { interruptedSlideKey } from './interruptedSlideKey'
import { getInterruptedSlide } from '../service/interruptedSlideApi'

/**
 * The slide a crash took off the screens, for who may put it back; null when
 * none waits. Read once, then pushed over the socket (`interrupted_slide`).
 */
export function useInterruptedSlide() {
  const canPresent = useCanPresent()
  const { data } = useQuery({
    queryKey: interruptedSlideKey,
    queryFn: getInterruptedSlide,
    enabled: canPresent,
    staleTime: Number.POSITIVE_INFINITY,
    refetchOnWindowFocus: false,
  })
  return (canPresent && data) || null
}
