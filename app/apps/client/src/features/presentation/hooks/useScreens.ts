import { useQuery } from '@tanstack/react-query'

import { useCanViewScreens } from './useCanViewScreens'
import { getAllScreens } from '../service/screens'

export const screensQueryKey = ['screens']

export function useScreens() {
  const { canView } = useCanViewScreens()
  return useQuery({
    queryKey: screensQueryKey,
    queryFn: getAllScreens,
    enabled: canView,
  })
}
