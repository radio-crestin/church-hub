import { useTranslation } from 'react-i18next'

import {
  type BibleLocation,
  bibleLocationName,
} from '~/features/bible/utils/bibleLocationName'
import { useSchedule } from '~/features/schedules/hooks/useSchedule'
import { useLocalId } from '~/features/shared-links/hooks/useLocalId'
import { BUILTIN_ITEMS } from '~/features/sidebar-config/constants'
import { useSong } from '~/features/songs/hooks/useSong'
import type { TrailPage } from '../service/pageTrail'

const itemOf = (page: TrailPage | null, section: string) =>
  page?.pathname.match(new RegExp(`^/${section}/([^/]+)`))?.[1] ?? ''

/** The place in the Bible an address names. */
function bibleLocation({ search }: TrailPage): BibleLocation {
  const { q, bookName, chapter } = search
  return {
    searchQuery: typeof q === 'string' ? q : undefined,
    bookName: typeof bookName === 'string' ? bookName : undefined,
    chapter: chapter === undefined ? undefined : Number(chapter),
  }
}

/**
 * What a page is called where a way back leads to it: a song's or a program's
 * title, a place in the Bible, else its section as the menu names it.
 * Undefined for a page with no name of its own.
 */
export function usePageName(page: TrailPage | null): string | undefined {
  const { t } = useTranslation(['sidebar', 'bible'])
  const songId = useLocalId('songs', itemOf(page, 'songs'))
  const { data: song } = useSong(songId.state === 'found' ? songId.id : null)
  const scheduleId = useLocalId('schedules', itemOf(page, 'schedules'))
  const { data: schedule } = useSchedule(
    scheduleId.state === 'found' ? scheduleId.id : undefined,
  )

  if (!page) return undefined
  if (/^\/bible\/?$/.test(page.pathname)) {
    return bibleLocationName(bibleLocation(page), {
      bible: t('bible:title'),
      search: t('bible:navigation.search'),
    })
  }
  const title = song?.title ?? schedule?.title
  if (title) return title
  const section = Object.values(BUILTIN_ITEMS).find(
    ({ to }) => page.pathname === to || page.pathname.startsWith(`${to}/`),
  )
  return section && t(section.labelKey)
}
