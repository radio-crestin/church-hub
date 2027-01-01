import { Search } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { normalizeForSearch } from '~/utils/normalizeForSearch'
import { useAddItemKinds } from './useAddItemKinds'
import { usePassageMatch } from './usePassageMatch'
import { useProgramMatches } from './useProgramMatches'
import { useSceneMatches } from './useSceneMatches'
import { songMatch, useSongMatches } from './useSongMatches'
import { useVideoMatches } from './useVideoMatches'
import { useWebPageMatches } from './useWebPageMatches'
import type { AddItemGroup, AddItemWindows } from '../types'
import { byNameTyped } from '../utils/byNameTyped'
import { matchesWords } from '../utils/matchesWords'

/** Songs listed here; the rest are one row away, in the library. */
const MOST_SONGS = 8
const MOST_OTHERS = 5

interface AddItemResults {
  groups: AddItemGroup[]
  /** What they were found for. */
  foundFor: string
}

/**
 * What one can add for what is typed. While some of it is still looked for,
 * the results stay the ones before: nothing comes in above the first, which
 * Enter takes.
 */
export function useAddItemResults(
  ...args: Parameters<typeof useResultsSoFar>
): AddItemResults & { isSettled: boolean } {
  const { isSettled, ...results } = useResultsSoFar(...args)
  const settled = useRef(results)
  useEffect(() => {
    if (isSettled) settled.current = results
  })
  return { ...(isSettled ? results : settled.current), isSettled }
}

/**
 * Every kind of item while nothing is typed; else what is typed read as a
 * passage or a web address, then the kinds that start with it, then
 * everything the church has by that name.
 */
function useResultsSoFar(
  query: string,
  scheduleId: number,
  windows: AddItemWindows,
  onOpenLibrary: (typed: string) => void,
): AddItemResults & { isSettled: boolean } {
  const { t } = useTranslation('common')
  const typed = query.trim()
  const kinds = useAddItemKinds(windows, () => onOpenLibrary(''))
  const { songs, isSettled: areSongsSettled } = useSongMatches(typed && query)
  const { passage, isSettled: isPassageSettled } = usePassageMatch(typed)
  const { typedPage, usedPages } = useWebPageMatches(
    typed,
    !!windows.onAddMedia,
  )
  const videos = useVideoMatches(typed, !!windows.onAddMedia)
  const programs = useProgramMatches(typed, scheduleId, !!windows.onAddProgram)
  const scenes = useSceneMatches(typed, !!windows.onAddScene)

  if (!typed) {
    return {
      groups: [{ id: 'kinds', results: kinds }],
      foundFor: typed,
      isSettled: true,
    }
  }

  const start = normalizeForSearch(typed)
  const named = kinds.filter(({ title }) =>
    normalizeForSearch(title).startsWith(start),
  )
  const others = kinds.filter(
    (kind) => !named.includes(kind) && matchesWords(typed, kind.title),
  )
  const allSongs = {
    key: 'allSongs',
    icon: Search,
    title: t('addMenu.allSongs', { count: songs.length }),
    opens: () => onOpenLibrary(query),
    staysHere: true,
  }

  /** What the church has by that name: the group that fits best comes first. */
  const found: AddItemGroup[] = byNameTyped(typed, [
    {
      id: 'songs',
      label: t('addMenu.songs'),
      results: songs.slice(0, MOST_SONGS).map(songMatch),
    },
    {
      id: 'web-pages',
      label: t('addMenu.webPagesUsed'),
      results: usedPages,
    },
    { id: 'videos', label: t('addMenu.videos'), results: videos },
    { id: 'programs', label: t('addMenu.programs'), results: programs },
    { id: 'scenes', label: t('addMenu.scenes'), results: scenes },
  ]).map((group) =>
    group.id === 'songs'
      ? songs.length > MOST_SONGS
        ? { ...group, results: [...group.results, allSongs] }
        : group
      : { ...group, results: group.results.slice(0, MOST_OTHERS) },
  )

  const groups: AddItemGroup[] = [
    {
      id: 'passage',
      label: t('addMenu.verseteTineri'),
      results: passage ? [passage] : [],
    },
    {
      id: 'web-address',
      label: t('addMenu.webPage'),
      results: typedPage ? [typedPage] : [],
    },
    { id: 'kinds', label: t('addMenu.kinds'), results: named },
    ...found,
    { id: 'other-kinds', label: t('addMenu.kinds'), results: others },
  ]
  return {
    groups: groups.filter(({ results }) => results.length > 0),
    foundFor: typed,
    // A passage, an address or a kind is first whatever songs come after it.
    isSettled:
      isPassageSettled &&
      (!!passage || !!typedPage || named.length > 0 || areSongsSettled),
  }
}
