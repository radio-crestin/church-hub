import { Search } from 'lucide-react'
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
import { matchesWords } from '../utils/matchesWords'

/** Songs listed here; the rest are one row away, in the library. */
const MOST_SONGS = 8
const MOST_OTHERS = 5

interface AddItemResults {
  groups: AddItemGroup[]
  /** The first result is for what is typed now, and stays the first. */
  isSettled: boolean
}

/**
 * What one can add: every kind of item while nothing is typed; else what is
 * typed read as a passage or a web address, then the kinds that start with
 * it, then everything the church has by that name.
 */
export function useAddItemResults(
  typed: string,
  scheduleId: number,
  windows: AddItemWindows,
  onOpenLibrary: (typed: string) => void,
): AddItemResults {
  const { t } = useTranslation('common')
  const kinds = useAddItemKinds(windows, () => onOpenLibrary(''))
  const { songs, isSettled: areSongsSettled } = useSongMatches(typed)
  const { passage, isSettled: isPassageSettled } = usePassageMatch(typed)
  const { typedPage, usedPages } = useWebPageMatches(
    typed,
    !!windows.onAddMedia,
  )
  const videos = useVideoMatches(typed, !!windows.onAddMedia)
  const programs = useProgramMatches(typed, scheduleId, !!windows.onAddProgram)
  const scenes = useSceneMatches(typed, !!windows.onAddScene)

  if (!typed) {
    return { groups: [{ id: 'kinds', results: kinds }], isSettled: true }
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
    opens: () => onOpenLibrary(typed),
    staysHere: true,
  }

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
    {
      id: 'songs',
      label: t('addMenu.songs'),
      results: [
        ...songs.slice(0, MOST_SONGS).map(songMatch),
        ...(songs.length > MOST_SONGS ? [allSongs] : []),
      ],
    },
    {
      id: 'web-pages',
      label: t('addMenu.webPagesUsed'),
      results: usedPages,
    },
    {
      id: 'videos',
      label: t('addMenu.videos'),
      results: videos.slice(0, MOST_OTHERS),
    },
    {
      id: 'programs',
      label: t('addMenu.programs'),
      results: programs.slice(0, MOST_OTHERS),
    },
    {
      id: 'scenes',
      label: t('addMenu.scenes'),
      results: scenes.slice(0, MOST_OTHERS),
    },
    { id: 'other-kinds', label: t('addMenu.kinds'), results: others },
  ]
  return {
    groups: groups.filter(({ results }) => results.length > 0),
    isSettled:
      isPassageSettled &&
      (!!passage || !!typedPage || named.length > 0 || areSongsSettled),
  }
}
