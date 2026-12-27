import type { KeptEntry, KeptPage, OpenPage } from '../types'

const holdsText = ({ page }: KeptEntry) =>
  page.hasUnsavedEditor || Boolean(page.text?.hasUnsaved())

/**
 * The kept pages, from the least to the most recently used, once `open` is
 * the one shown: the one kept when it is still on the same thing, else a new
 * one. One of each is kept, and past `limit` the page used longest ago is let
 * go; one holding text the user didn't save never is.
 */
export function openPage(
  kept: KeptEntry[],
  open: OpenPage,
  { limit, create }: { limit: number; create: () => KeptPage },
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
      (entry.key !== open.key || holdsText(entry)),
  )
  const letGo = others
    .filter((entry) => !holdsText(entry))
    .slice(0, Math.max(0, others.length + 1 - limit))
  return [
    ...others.filter((entry) => !letGo.includes(entry)),
    found ?? { ...open, page: create() },
  ]
}
