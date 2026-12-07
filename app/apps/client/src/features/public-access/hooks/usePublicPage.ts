import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { getPublicPageStatus, savePublicAccess } from '../service/publicAccess'

export const publicPageQueryKey = ['public-page'] as const

/** What the Public user may see, and the church page's state. */
export function usePublicPage(enabled = true) {
  return useQuery({
    queryKey: publicPageQueryKey,
    queryFn: getPublicPageStatus,
    enabled,
  })
}

/** Saves the Public user's choices; the page is published with them. */
export function useSavePublicAccess() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: savePublicAccess,
    onSuccess: (status) => queryClient.setQueryData(publicPageQueryKey, status),
  })
}
