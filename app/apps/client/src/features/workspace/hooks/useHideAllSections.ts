import { useEffect } from 'react'

import { shownSectionsStorageKey } from '../service/workspaceStorage'
import type { WorkspacePanel } from '../types'

/**
 * The bar's last button: hides every section, then brings the same ones back.
 * The device keeps which were shown last, so they come back after a restart
 * too, however they were hidden.
 */
export function useHideAllSections(
  workspaceId: string,
  sections: WorkspacePanel[],
) {
  const storageKey = shownSectionsStorageKey(workspaceId)
  const shownIds = sections
    .filter(({ section }) => section?.isShown)
    .map(({ id }) => id)
    .join('|')
  useEffect(() => {
    if (shownIds) window.localStorage.setItem(storageKey, shownIds)
  }, [shownIds, storageKey])

  const toggleAll = () => {
    if (shownIds) {
      for (const { section } of sections) section?.setShown(false)
      return
    }
    const last = window.localStorage.getItem(storageKey)?.split('|') ?? []
    const back = sections.filter(({ id }) => last.includes(id))
    for (const { section } of back.length > 0 ? back : sections.slice(0, 1)) {
      section?.setShown(true)
    }
  }

  return { isAnyShown: shownIds !== '', toggleAll }
}
