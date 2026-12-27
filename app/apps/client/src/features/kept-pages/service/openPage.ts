import type { KeptEntry, KeptPage, OpenPage } from '../types'

/**
 * The kept pages, from the least to the most recently used, once `open` is
 * the one shown: the one kept when it is still on the same thing, else a new
 * one. Past `limit`, the page used longest ago is let go; one holding text
 * the user didn't save never is.
 */
export function openPage(
  kept: KeptEntry[],
  open: OpenPage,
  { limit, create }: { limit: number; create: () => KeptPage },
): KeptEntry[] {
  const shown = kept.at(-1)
  if (shown?.key === open.key) {
    if (shown.item === open.item) return kept
    // The page moved on by itself (the next song): it is the same page.
    return [...kept.slice(0, -1), { ...shown, item: open.item }]
  }

  const found = kept.find((entry) => entry.key === open.key)
  const others = kept.filter((entry) => entry !== found)
  if (found?.item === open.item) return [...others, found]

  const letGo = others
    .filter((entry) => !entry.page.text?.hasUnsaved())
    .slice(0, Math.max(0, others.length + 1 - limit))
  return [
    ...others.filter((entry) => !letGo.includes(entry)),
    { ...open, page: create() },
  ]
}
