import { holdsText } from './holdsText'
import type { KeptEntry, KeptPage, OpenPage } from '../types'

/**
 * The kept pages, from the least to the most recently used, once `open` is
 * the one shown: the one kept when it is still on the same thing, else a new
 * one. One of each is kept, and past `limit` the page used longest ago is let
 * go; one holding text the user didn't save never is. One coming back counts
 * whether something else is `live` by now.
 */
export function openPage(
  kept: KeptEntry[],
  open: OpenPage,
  {
    limit,
    live,
    create,
  }: { limit: number; live: unknown; create: () => KeptPage },
): KeptEntry[] {
  const shown = kept.at(-1)
  if (shown?.key === open.key && shown.item === open.item) return kept

  const hidden = kept.filter((entry) => entry !== shown)
  const found = hidden.find(
    ({ key, item }) => key === open.key && item === open.item,
  )
  if (!found && shown?.key === open.key) {
    // The page moved on by itself (the next song): it is the same page.
    return [...hidden, { ...shown, item: open.item }]
  }

  const others = kept.filter(
    (entry) =>
      entry !== found &&
      !entry.page.isDiscarded &&
      (entry.key !== open.key || holdsText(entry.page)),
  )
  const liveChanged = Number(found?.page.live !== live)
  const letGo = others
    .filter((entry) => !holdsText(entry.page))
    .slice(0, Math.max(0, others.length + 1 - limit))
  return [
    ...others.filter((entry) => !letGo.includes(entry)),
    found
      ? { ...found, liveReturns: found.liveReturns + liveChanged }
      : { ...open, page: create(), liveReturns: 0 },
  ]
}
