import { useNavigate } from '@tanstack/react-router'
import { useCallback } from 'react'

import { useWebPageActions } from './useWebPageActions'
import type { WebPageConfig } from '../types'

/**
 * Opens a presentation's web page for the operator alone, in the control room,
 * as they left it if it is still open: the screens keep what they show until
 * its "Show the web page", or until the presentation reaches it.
 */
export function useOpenWebPageItem(scheduleId: number | null | undefined) {
  const navigate = useNavigate()
  const { mutate } = useWebPageActions().open
  return useCallback(
    (item: { id: number; itemConfig: unknown }) => {
      const { url, title } = item.itemConfig as WebPageConfig
      mutate({ address: url, title, itemId: item.id, scheduleId })
      navigate({ to: '/present' })
    },
    [mutate, navigate, scheduleId],
  )
}
