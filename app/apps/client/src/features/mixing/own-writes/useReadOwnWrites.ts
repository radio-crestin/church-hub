import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'

import type { OwnWrite } from './ownWrites'
import { useUnreadOwnWrites } from './useUnreadOwnWrites'
import { MIX_CHANGES_QUERY_KEY } from '../constants'
import { useMixChanges } from '../hooks/useMixChanges'

/**
 * Reads the change log again once this page's writes are in it, so Undo names
 * the last one: the server's ping asks for the same, but may come before the
 * write's own answer, or be lost with the socket. Once per write: a log that
 * can't be read isn't asked for over and over.
 */
export function useReadOwnWrites(): void {
  const queryClient = useQueryClient()
  const { data, isFetching } = useMixChanges(true)
  const unread = useUnreadOwnWrites(data?.pages[0])
  const askedFor = useRef<OwnWrite | undefined>(undefined)

  useEffect(() => {
    const last = unread.at(-1)
    const isOnItsWay = unread.some(({ endedAt }) => endedAt === null)
    if (!last || isOnItsWay || isFetching || askedFor.current === last) return
    askedFor.current = last
    void queryClient.invalidateQueries({ queryKey: MIX_CHANGES_QUERY_KEY })
  }, [unread, isFetching, queryClient])
}
