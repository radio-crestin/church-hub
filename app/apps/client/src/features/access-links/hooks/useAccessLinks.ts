import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  createAccessLink,
  deleteAccessLink,
  listAccessLinks,
} from '../service/accessLinksApi'

const accessLinksKey = ['access-links']

/** The access links that work, and making and deleting them. */
export function useAccessLinks({ enabled = true } = {}) {
  const queryClient = useQueryClient()
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: accessLinksKey })
  const links = useQuery({
    queryKey: accessLinksKey,
    queryFn: listAccessLinks,
    enabled,
  })
  const create = useMutation({
    mutationFn: createAccessLink,
    onSuccess: refresh,
  })
  const remove = useMutation({
    mutationFn: deleteAccessLink,
    onSuccess: refresh,
  })
  return { links, create, remove }
}
