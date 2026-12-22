import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  getRemoteAccess,
  setRemoteAccessEnabled,
} from '../service/remoteAccessApi'

const REMOTE_ACCESS_KEY = ['remote-access']

/** The computer's remote access setting, and turning it on or off. */
export function useRemoteAccess() {
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: REMOTE_ACCESS_KEY,
    queryFn: getRemoteAccess,
  })
  const toggle = useMutation({
    mutationFn: setRemoteAccessEnabled,
    onSuccess: (data) => queryClient.setQueryData(REMOTE_ACCESS_KEY, data),
  })
  return {
    remoteAccess: query.data,
    /** Read from the computer since this opened, not only from the cache. */
    isFresh: query.isSuccess && query.isFetchedAfterMount,
    setEnabled: toggle.mutate,
    turnOn: () => toggle.mutateAsync(true),
    isSaving: toggle.isPending,
  }
}
