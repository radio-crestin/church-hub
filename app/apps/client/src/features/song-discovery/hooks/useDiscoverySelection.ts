import { useCallback, useMemo, useState } from 'react'

import type { SongSource } from '../providers'
import type { CandidateDraft, LackingEntry, StagingItem } from '../types'

interface Override {
  selected?: boolean
  draft?: CandidateDraft
}

/**
 * What the user picked in Song discovery: every source and every new song
 * is picked until unticked; a song the library has under another title is
 * not, nor any of a catalogue's (a whole site's songs, which a sync adds).
 * Edits to a song stay with it; imported songs leave the list.
 */
export function useDiscoverySelection(
  entries: LackingEntry[],
  sources: SongSource[],
  /** Only this source is ticked at first (an opened song file, say). */
  focusSourceId?: string,
) {
  // Sources the user ticked or unticked, against the first state.
  const [toggledSources, setToggledSources] = useState<Set<string>>(
    () => new Set(),
  )
  const isSourceChecked = useCallback(
    (sourceId: string) =>
      (focusSourceId ? sourceId === focusSourceId : true) !==
      toggledSources.has(sourceId),
    [focusSourceId, toggledSources],
  )
  const [overrides, setOverrides] = useState<Record<string, Override>>({})
  const [imported, setImported] = useState<Set<string>>(() => new Set())

  const remaining = useMemo(
    () => entries.filter((e) => !imported.has(e.tempId)),
    [entries, imported],
  )

  const items = useMemo<StagingItem[]>(() => {
    const catalogues = new Set(
      sources.filter((s) => s.catalogue).map((s) => s.id),
    )
    return remaining
      .filter((entry) => isSourceChecked(entry.sourceId))
      .map((entry) => {
        const override = overrides[entry.tempId]
        return {
          ...entry,
          draft: override?.draft ?? null,
          // A version of a library song waits for a deliberate tick.
          selected:
            override?.selected ??
            (entry.verdict === 'new' && !catalogues.has(entry.sourceId)),
        }
      })
  }, [remaining, isSourceChecked, overrides, sources])

  /** Songs left to import per source, picked or not. */
  const countBySource = useMemo(() => {
    const counts = new Map<string, number>()
    for (const entry of remaining) {
      counts.set(entry.sourceId, (counts.get(entry.sourceId) ?? 0) + 1)
    }
    return counts
  }, [remaining])

  const override = (tempIds: string[], change: Override) =>
    setOverrides((previous) => {
      const next = { ...previous }
      for (const id of tempIds) next[id] = { ...next[id], ...change }
      return next
    })

  return {
    items,
    countBySource,
    isSourceChecked,
    toggleSource: (sourceId: string) =>
      setToggledSources((previous) => {
        const next = new Set(previous)
        if (!next.delete(sourceId)) next.add(sourceId)
        return next
      }),
    setSelected: (tempIds: string[], selected: boolean) =>
      override(tempIds, { selected }),
    setDraft: (tempId: string, draft: CandidateDraft) =>
      override([tempId], { draft }),
    markImported: (tempIds: string[]) =>
      setImported((previous) => new Set([...previous, ...tempIds])),
  }
}
