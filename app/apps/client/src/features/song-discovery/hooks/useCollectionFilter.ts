import { useMemo, useState } from 'react'

import type { SongSource } from '../providers'
import type { StagingItem } from '../types'
import { collectionKey, listCollections } from '../utils/collections'

/**
 * The books and themes of the ticked catalogues, and the ones chosen. The
 * choice counts only while its collections are listed.
 */
export function useCollectionFilter(
  items: StagingItem[],
  sources: SongSource[],
) {
  const [chosen, setChosen] = useState<string[]>([])
  const collections = useMemo(() => {
    const catalogues = new Set(
      sources.filter((s) => s.catalogue).map((s) => s.id),
    )
    return listCollections(items.filter((i) => catalogues.has(i.sourceId)))
  }, [items, sources])
  const value = useMemo(
    () => chosen.filter((key) => collections.some((c) => c.key === key)),
    [chosen, collections],
  )
  const filtered = useMemo(() => {
    if (value.length === 0) return items
    const keys = new Set(value)
    return items.filter((item) => keys.has(collectionKey(item)))
  }, [items, value])
  return { collections, value, setValue: setChosen, filtered }
}
