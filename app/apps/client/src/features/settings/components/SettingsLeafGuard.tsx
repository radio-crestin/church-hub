import { Navigate, useLocation } from '@tanstack/react-router'
import type { ReactNode } from 'react'

import { useSettingsVisibilityContext } from '../hooks/useSettingsVisibilityContext'
import {
  findItemById,
  findSubpageForPath,
  getFirstVisibleLeaf,
  isItemVisible,
} from '../registry'

interface SettingsLeafGuardProps {
  /** Registry item id whose visibility predicate gates this route. */
  itemId: string
  children: ReactNode
}

/**
 * Guards direct-URL access to a settings leaf, and the subpages below it,
 * using the registry's own visibility predicates, so the URL gate can never
 * drift from the sidebar gate. Redirects a hidden item to the user's first
 * accessible leaf, a hidden subpage to its item's overview.
 */
export function SettingsLeafGuard({
  itemId,
  children,
}: SettingsLeafGuardProps) {
  const ctx = useSettingsVisibilityContext()
  const { pathname } = useLocation()

  const item = findItemById(itemId)
  if (item && !isItemVisible(item, ctx)) {
    return <Navigate to={getFirstVisibleLeaf(ctx)} replace />
  }
  const subpage = item && findSubpageForPath(item, pathname)
  if (item && subpage && !isItemVisible(subpage, ctx)) {
    return <Navigate to={item.to} replace />
  }

  return <>{children}</>
}
