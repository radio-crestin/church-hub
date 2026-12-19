import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { isLocalhost } from '~/config'
import { usePermissions } from '~/provider/permissions-provider'
import { dismissDataNotice, getDataNotice } from '../service/dataNoticeApi'

const DATA_NOTICE_KEY = ['data-notice']

/**
 * The startup notice about this computer's data, read once: only an
 * administrator on this computer may read or dismiss it.
 */
export function useDataNotice() {
  const { isApp } = usePermissions()
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: DATA_NOTICE_KEY,
    queryFn: getDataNotice,
    enabled: isApp && isLocalhost(),
    staleTime: Number.POSITIVE_INFINITY,
    refetchOnWindowFocus: false,
  })
  const dismiss = useMutation({
    mutationFn: dismissDataNotice,
    onSuccess: () => queryClient.setQueryData(DATA_NOTICE_KEY, null),
  })
  return {
    notice: query.data ?? null,
    dismiss: () => dismiss.mutate(),
    isDismissing: dismiss.isPending,
  }
}
