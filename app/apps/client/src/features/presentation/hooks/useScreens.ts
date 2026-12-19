import { useQuery } from '@tanstack/react-query'

import { useCanViewScreens } from './useCanViewScreens'
import { getAllScreens } from '../service/screens'

export const screensQueryKey = ['screens']

/** `enabled: false` for a page that shows no screen at the moment. */
export function useScreens({ enabled = true }: { enabled?: boolean } = {}) {
  const { canView } = useCanViewScreens()
  return useQuery({
    queryKey: screensQueryKey,
    queryFn: getAllScreens,
    enabled: enabled && canView,
  })
}
