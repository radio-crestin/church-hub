import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { useCanPresent, usePresentTemporarySong } from '~/features/presentation'
import { groupByDay } from '~/utils/groupByDay'
import { SongShownRow } from './SongShownRow'
import type { SongShown } from '../types'

interface SongsShownListProps {
  entries: SongShown[]
  activeSongId?: number
  onOpenSong: (songId: number) => void
  /** Asks for more once its end is near; left out when there are none. */
  onLoadMore?: () => void
}

/** The songs shown, newest first, under the day they were. */
export function SongsShownList({
  entries,
  activeSongId,
  onOpenSong,
  onLoadMore,
}: SongsShownListProps) {
  const { t, i18n } = useTranslation('songs')
  const canPresent = useCanPresent()
  const presentSong = usePresentTemporarySong()
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const end = endRef.current
    if (!end || !onLoadMore) return
    const observer = new IntersectionObserver(
      ([entry]) => entry?.isIntersecting && onLoadMore(),
      { rootMargin: '200px' },
    )
    observer.observe(end)
    return () => observer.disconnect()
  }, [onLoadMore])

  const days = groupByDay(entries, ({ shownAt }) => shownAt, i18n.language, {
    today: t('shown.today'),
    yesterday: t('shown.yesterday'),
  })

  return (
    <div className="flex flex-col gap-2 p-1.5">
      {days.map(({ day, label, items }) => (
        <section key={day} aria-label={label}>
          <h3 className="sticky top-0 z-10 bg-panel px-2 py-1.5 text-xs font-medium text-fg-hint">
            {label}
          </h3>
          {items.map((entry) => (
            <SongShownRow
              key={entry.id}
              entry={entry}
              isActive={entry.songId !== null && entry.songId === activeSongId}
              onOpen={onOpenSong}
              onPresent={
                canPresent
                  ? (songId) => presentSong.mutate({ songId, slideIndex: 0 })
                  : undefined
              }
            />
          ))}
        </section>
      ))}
      <div ref={endRef} aria-hidden className="h-px" />
    </div>
  )
}
