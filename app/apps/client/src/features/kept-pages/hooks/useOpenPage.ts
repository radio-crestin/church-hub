import { useMatches } from '@tanstack/react-router'
import { useState } from 'react'

import type { OpenPage } from '../types'
import { areLoading } from '../utils/areLoading'
import { openPageOf } from '../utils/openPageOf'

/**
 * The page to show: the one the router is at once it can be drawn, till then
 * the one before it, never an empty screen.
 */
export function useOpenPage(): OpenPage | undefined {
  const now = useMatches({
    select: (matches) => ({
      page: openPageOf(matches),
      isLoading: areLoading(matches),
    }),
    structuralSharing: true,
  })
  const [open, setOpen] = useState<OpenPage>()
  if (now.isLoading) return open
  if (now.page !== open) setOpen(now.page)
  return now.page
}
