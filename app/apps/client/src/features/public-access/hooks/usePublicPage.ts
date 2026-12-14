import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { getPublicPageStatus, savePublicAccess } from '../service/publicAccess'

export const publicPageQueryKey = ['public-page'] as const

/** What the church page shows, and its state. */
export function usePublicPage(enabled = true) {
  return useQuery({
    queryKey: publicPageQueryKey,
    queryFn: getPublicPageStatus,
    enabled,
  })
}

/** Saves what the church page shows; the page is published with it. */
export function useSavePublicAccess() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: savePublicAccess,
    onSuccess: (status) => queryClient.setQueryData(publicPageQueryKey, status),
  })
}
