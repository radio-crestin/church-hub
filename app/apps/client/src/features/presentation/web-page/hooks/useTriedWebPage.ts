import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useId } from 'react'

import { useDebouncedValue } from '~/hooks/useDebouncedValue'
import { useWebPages } from './useWebPages'
import { useCanPresent } from '../../hooks/useCanPresent'
import {
  actOnWebPage,
  openWebPage,
  WebPageRefusedError,
} from '../service/webPagesApi'
import type { OpenWebPage, WebPageError } from '../types'

const TYPED_FOR_MS = 600

/** What became of an address typed in a dialog. */
export interface WebPageTrial {
  /** The page's address, once it may be used; null while it may not. */
  url: string | null
  /** The open page, for its picture. */
  pageId: string | null
  /** What the page calls itself. */
  title: string
  isTrying: boolean
  error: WebPageError | null
}

/**
 * Opens the page an address names, for its picture and its name, once the
 * typing pauses; the page closes with another address, or with the dialog.
 */
export function useTriedWebPage(address: string): WebPageTrial {
  const typed = address.trim()
  const trialId = useId()
  const client = useQueryClient()
  const { debouncedValue: tried } = useDebouncedValue(typed, TYPED_FOR_MS)
  const { data } = useWebPages()
  // Who prepares presentations without presenting may add a page, not open it.
  const canOpen = useCanPresent()
  const { data: opened, error } = useQuery({
    // Each its own: whoever is done with the page closes it.
    queryKey: ['web-page-trial', trialId, tried],
    queryFn: async ({ signal }) => {
      const page = await openWebPage({ address: tried })
      // Nobody waits for it any more: nobody else would close it.
      if (signal.aborted) close(page.id)
      return page
    },
    enabled: canOpen && tried !== '',
    retry: false,
    gcTime: 0,
    staleTime: Number.POSITIVE_INFINITY,
  })
  const openedId = opened?.id
  useEffect(() => {
    if (!openedId) return
    return () => {
      close(openedId)
      // A dialog left open comes back with its page: it is opened again then.
      void client.invalidateQueries({
        queryKey: ['web-page-trial', trialId],
        predicate: ({ state }) =>
          (state.data as OpenWebPage | undefined)?.id === openedId,
        refetchType: 'none',
      })
    }
  }, [openedId, client, trialId])

  const isSettled = typed === tried
  const page = data?.pages.find(({ id }) => id === openedId) ?? opened
  const refusal =
    error instanceof WebPageRefusedError ? error.reason : (page?.error ?? null)
  // Not opened, there is no picture; the address is still good.
  const unopened = !canOpen || refusal === 'no_app' ? asWebAddress(tried) : null
  return {
    url: isSettled ? (opened?.url ?? unopened) : null,
    pageId: isSettled && page?.status === 'ready' ? page.id : null,
    title: page?.title ?? '',
    isTrying:
      typed !== '' &&
      (!isSettled ||
        (canOpen && !error && page?.status !== 'ready' && !refusal)),
    error: isSettled && typed ? refusal : null,
  }
}

const close = (pageId: string) =>
  void actOnWebPage(pageId, { action: 'close' }).catch(() => {})

/** The address as the server would write it, for a phone without the PC. */
function asWebAddress(typed: string): string | null {
  const address = /^https?:\/\//i.test(typed) ? typed : `https://${typed}`
  return URL.canParse(address) ? new URL(address).href : null
}
