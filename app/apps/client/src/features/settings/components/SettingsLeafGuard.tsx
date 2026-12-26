import { useNavigate } from '@tanstack/react-router'
import { type ReactNode, useEffect } from 'react'

import { usePathname } from '~/hooks/usePathname'
import { useSettingsVisibilityContext } from '../hooks/useSettingsVisibilityContext'
import {
  findItemById,
  findSubpageForPath,
  getFirstVisibleLeaf,
  isItemOpenTo,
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
  const pathname = usePathname()
  const navigate = useNavigate()

  const item = findItemById(itemId)
  const subpage = item && findSubpageForPath(item, pathname)
  const redirect =
    item && !isItemOpenTo(item, ctx)
      ? getFirstVisibleLeaf(ctx)
      : item && subpage && !isItemVisible(subpage, ctx)
        ? item.to
        : null

  // Once per address: `<Navigate>` goes again each time this is drawn, which
  // the move itself causes, and the page never opened.
  useEffect(() => {
    if (redirect) void navigate({ to: redirect, replace: true })
  }, [redirect, navigate])

  return redirect ? null : <>{children}</>
}
