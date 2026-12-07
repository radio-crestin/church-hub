import type { LibraryManifest } from '@church-hub/song-formats'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { fetchSongVerses } from '../service/publicLibrary'

interface ChurchSongViewProps {
  manifestUrl: string
  manifest: LibraryManifest
  songId: string
  churchName: string
  onBack: () => void
}

/** A verse's label as a reader says it: V1 → "Verse 1", C → "Chorus". */
function useVerseLabel() {
  const { t } = useTranslation('publicApp')
  return (label: string) => {
    const [, kind, number] = label.match(/^([A-Z])(\d*)$/) ?? []
    const name = kind ? t(`church.verse.${kind}`, { defaultValue: '' }) : ''
    return name ? `${name}${number ? ` ${number}` : ''}` : label
  }
}

/** One of the church's public songs: its words, verse by verse. */
export function ChurchSongView({
  manifestUrl,
  manifest,
  songId,
  churchName,
  onBack,
}: ChurchSongViewProps) {
  const { t } = useTranslation('publicApp')
  const verseLabel = useVerseLabel()
  const { data: song, isLoading } = useQuery({
    queryKey: ['public-song', manifestUrl, songId],
    queryFn: () => fetchSongVerses(manifestUrl, manifest, songId),
  })

  useEffect(() => {
    if (song) document.title = `${song.title} · ${churchName}`
  }, [song, churchName])

  return (
    <article data-testid="church-song-view">
      <button
        type="button"
        onClick={onBack}
        className="-ml-2 mb-4 flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm text-fg-label hover:bg-hover hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
      >
        <ArrowLeft strokeWidth={1.5} className="h-4 w-4" />
        {t('church.allSongs')}
      </button>
      {isLoading ? (
        <div className="h-64 rounded-xl bg-field" aria-busy="true" />
      ) : !song ? (
        <p className="py-8 text-center text-sm text-fg-hint">
          {t('church.songGone')}
        </p>
      ) : (
        <>
          <h2 className="text-2xl font-semibold tracking-[-0.02em] text-fg">
            {song.title}
          </h2>
          <div className="mt-8 space-y-7">
            {song.verses.map((verse, index) => (
              <section key={index} data-testid="church-song-verse">
                <h3 className="mb-1.5 text-xs font-medium text-fg-hint">
                  {verseLabel(verse.label)}
                </h3>
                {verse.lines.map((line, number) => (
                  <p key={number} className="text-lg leading-snug text-fg">
                    {line}
                  </p>
                ))}
              </section>
            ))}
          </div>
        </>
      )}
    </article>
  )
}
