import { useEffect, useRef, useState } from 'react'

import type { ScheduleItem } from '~/features/schedules/types'
import { findDeckItem, isItemId } from '../utils/findDeckItem'

/** A deck changed on another device a moment ago gets here within this. */
const ARRIVES_MS = 10_000

/**
 * The Slides item an address names (findDeckItem). The one open stays, the
 * slide that named it deleted; one named by a slide and not here yet is
 * looked for a while (`isLooking`).
 */
export function useDeckItem(
  items: ScheduleItem[] | undefined,
  name: string,
): { item: ScheduleItem | undefined; isLooking: boolean } {
  const open = useRef<{ name: string; id: number } | null>(null)
  const item =
    findDeckItem(items, name) ??
    items?.find(
      ({ id }) => open.current?.name === name && id === open.current.id,
    )
  const isMissing = item === undefined && !isItemId(name)
  const [gaveUp, setGaveUp] = useState(false)

  useEffect(() => {
    if (item) open.current = { name, id: item.id }
  }, [item, name])

  useEffect(() => {
    if (!isMissing) return
    const timer = setTimeout(() => setGaveUp(true), ARRIVES_MS)
    return () => {
      clearTimeout(timer)
      setGaveUp(false)
    }
  }, [isMissing])

  return { item, isLooking: isMissing && !gaveUp }
}
