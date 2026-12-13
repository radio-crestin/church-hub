import type { LibraryManifest } from '@church-hub/song-formats'
import { useQuery } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { PublicSource } from '../service/churchPage'
import { fetchManifest } from '../service/publicLibrary'

/** Songs listed at once; the search narrows the rest. */
const SHOWN = 100

const plain = (text: string) =>
  text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')

interface ChurchSongsProps {
  source: PublicSource
  onOpen: (manifest: LibraryManifest, songId: string) => void
}

/** The church's public songs: searched by title, a tap opens one. */
export function ChurchSongs({ source, onOpen }: ChurchSongsProps) {
  const { t } = useTranslation('publicApp')
  const [query, setQuery] = useState('')
  const {
    data: manifest,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['public-manifest', source.manifestUrl],
    queryFn: () => fetchManifest(source.manifestUrl),
  })
  const songs = useMemo(() => {
    const words = plain(query).split(/\s+/).filter(Boolean)
    return (manifest?.songs ?? [])
      .filter((song) => words.every((word) => plain(song.title).includes(word)))
      .sort((a, b) => a.title.localeCompare(b.title))
  }, [manifest, query])

  if (isLoading) {
    return <div className="h-40 rounded-xl bg-field" aria-busy="true" />
  }
  if (error || !manifest) {
    return (
      <p className="py-8 text-center text-sm text-fg-hint">
        {t('church.songsUnavailable')}
      </p>
    )
  }

  return (
    <div className="space-y-3" data-testid="church-songs">
      <div className="relative">
        <Search
          strokeWidth={1.5}
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-hint"
        />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('church.searchSongs', { count: manifest.songCount })}
          aria-label={t('church.searchSongs', { count: manifest.songCount })}
          className="h-11 w-full rounded-[10px] border border-line-strong bg-field pl-9 pr-3 text-base text-fg placeholder:text-fg-hint focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus md:h-9 md:text-sm"
          data-testid="church-song-search"
        />
      </div>
      {songs.length === 0 ? (
        <p className="py-8 text-center text-sm text-fg-hint">
          {t('church.noSongs')}
        </p>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-panel">
          {songs.slice(0, SHOWN).map((song) => (
            <li key={song.id}>
              <button
                type="button"
                onClick={() => onOpen(manifest, song.id)}
                className="flex min-h-11 w-full items-center px-4 py-2.5 text-left text-sm text-fg-body hover:bg-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus"
                data-testid="church-song"
              >
                {song.title}
              </button>
            </li>
          ))}
        </ul>
      )}
      {songs.length > SHOWN && (
        <p className="text-center text-xs text-fg-hint">
          {t('church.moreSongs', { count: songs.length - SHOWN })}
        </p>
      )}
    </div>
  )
}
