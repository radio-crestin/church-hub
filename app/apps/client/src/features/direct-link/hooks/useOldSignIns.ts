import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { usePermissions } from '~/provider/permissions-provider'
import { getOldSignIns, stopOldSignIns } from '../service/directSignInApi'

const OLD_SIGN_INS_KEY = ['old-sign-ins']

/** The codes from before the network was encrypted, and ending them. */
export function useOldSignIns() {
  const queryClient = useQueryClient()
  const { hasPermission } = usePermissions()
  const { data } = useQuery({
    queryKey: OLD_SIGN_INS_KEY,
    queryFn: getOldSignIns,
    enabled: hasPermission('users.edit'),
  })
  const stop = useMutation({
    mutationFn: stopOldSignIns,
    onSuccess: (left) => queryClient.setQueryData(OLD_SIGN_INS_KEY, left),
  })
  return {
    oldSignIns: data,
    stop: stop.mutateAsync,
    isStopping: stop.isPending,
  }
}
