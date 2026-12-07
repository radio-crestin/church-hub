import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  listSharedScreens,
  type ShareScreenInput,
  shareScreen,
  unshareScreen,
} from '../service/sharedScreensApi'

/** While the list is open, its viewer counts follow this closely. */
const REFRESH_MS = 5000

const sharedScreensKey = (screenId: number) => ['shared-screens', screenId]

/** A screen's live links, with their viewers, and making and revoking them. */
export function useSharedScreens(screenId: number) {
  const queryClient = useQueryClient()
  const key = sharedScreensKey(screenId)
  const refresh = () => queryClient.invalidateQueries({ queryKey: key })
  const links = useQuery({
    queryKey: key,
    queryFn: () => listSharedScreens(screenId),
    refetchInterval: REFRESH_MS,
  })
  const share = useMutation({
    mutationFn: (input: Omit<ShareScreenInput, 'screenId'>) =>
      shareScreen({ ...input, screenId }),
    onSuccess: refresh,
  })
  const unshare = useMutation({ mutationFn: unshareScreen, onSuccess: refresh })
  return { links, share, unshare }
}
