import { Search, WifiOff } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { filterLibrarySongs } from '~/features/public-app/utils/filterLibrarySongs'
import { BackButton, Button } from '~/ui/button'
import { EmptyState, Page, PageHeader, PagePanel } from '~/ui/page'
import { LibrarySongRow } from './LibrarySongRow'
import { useChurchHubLibrary } from '../hooks/useChurchHubLibrary'

/** Songs listed at once; the search narrows the rest. */
const SHOWN = 100

/**
 * "Download songs" on a phone without a church computer: Church Hub's
 * library, read from the backend, searched by title; each song is added
 * with a tap. The phone app ships no songs.
 */
export function ChurchHubLibraryScreen({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation('songDiscovery')
  const { t: tSidebar } = useTranslation('sidebar')
  const [query, setQuery] = useState('')
  const library = useChurchHubLibrary()
  const songs = useMemo(
    () => filterLibrarySongs(library.data?.manifest.songs ?? [], query),
    [library.data, query],
  )

  return (
    <Page>
      <div className="flex items-start gap-2">
        <BackButton
          destination={tSidebar('navigation.songs')}
          onClick={onBack}
          testId="discovery-back"
          className="md:mt-1"
        />
        <div className="min-w-0 flex-1">
          <PageHeader
            title={t('churchHubLibrary.title')}
            description={t('churchHubLibrary.description')}
          />
        </div>
      </div>
      <PagePanel testId="church-hub-library">
        {library.isPending ? (
          <div className="h-40 rounded-xl bg-field" aria-busy="true" />
        ) : library.isError ? (
          <EmptyState
            icon={WifiOff}
            title={t('churchHubLibrary.unavailable')}
            hint={t('churchHubLibrary.unavailableHint')}
            action={
              <Button variant="outline" onClick={() => library.refetch()}>
                {t('churchHubLibrary.retry')}
              </Button>
            }
          />
        ) : (
          <>
            <div className="relative">
              <Search
                strokeWidth={1.5}
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-fg-hint"
              />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t('churchHubLibrary.search', {
                  count: library.data.manifest.songCount,
                })}
                aria-label={t('churchHubLibrary.search', {
                  count: library.data.manifest.songCount,
                })}
                className="h-11 w-full rounded-[10px] bg-field pr-3 pl-9 text-base text-fg placeholder:text-fg-hint focus:ring-1 focus:ring-focus focus:outline-none focus:ring-inset md:h-9 md:text-sm"
                data-testid="library-search"
              />
            </div>
            {songs.length === 0 ? (
              <p className="py-8 text-center text-sm text-fg-hint">
                {t('churchHubLibrary.noSongs')}
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {songs.slice(0, SHOWN).map((song) => (
                  <LibrarySongRow
                    key={song.id}
                    library={library.data}
                    song={song}
                  />
                ))}
              </ul>
            )}
            {songs.length > SHOWN && (
              <p className="text-center text-xs text-fg-hint">
                {t('churchHubLibrary.moreSongs', {
                  count: songs.length - SHOWN,
                })}
              </p>
            )}
          </>
        )}
      </PagePanel>
    </Page>
  )
}
