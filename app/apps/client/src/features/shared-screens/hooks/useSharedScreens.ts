import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  listSharedScreens,
  type ShareScreenInput,
  shareScreen,
  unshareScreen,
} from '../service/sharedScreensApi'

/** While the list is open, its viewer counts follow this closely. */
const REFRESH_MS = 5000

const sharedScreensKey = ['shared-screens']

/** The live links (every screen's), with their viewers, and making and deleting them. */
export function useSharedScreens({ enabled = true } = {}) {
  const queryClient = useQueryClient()
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: sharedScreensKey })
  const links = useQuery({
    queryKey: sharedScreensKey,
    queryFn: () => listSharedScreens(),
    refetchInterval: REFRESH_MS,
    enabled,
  })
  const share = useMutation({
    mutationFn: (input: ShareScreenInput) => shareScreen(input),
    onSuccess: refresh,
  })
  const unshare = useMutation({ mutationFn: unshareScreen, onSuccess: refresh })
  return { links, share, unshare }
}
