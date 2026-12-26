import { ChevronDown, Library, Loader2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useHasPermission } from '~/provider/permissions-provider'
import { CatalogLibraryRow } from './CatalogLibraryRow'
import { SourceRow } from './SourceRow'
import { useLibraryCatalog } from '../hooks/useLibraryCatalog'
import { useSongSources } from '../hooks/useSongSources'

/** The id a catalog library has once it is added as a song source. */
const addedId = (sourceId: string) => `library-${sourceId}`

/**
 * Every library songs come from: Church Hub's own, then those the church
 * added, each turned on or off here; then those other churches listed in the
 * public catalog, each added in one click. Collapsed until opened, unless
 * `defaultOpen` (Settings › Songs).
 */
export function SongLibraries({
  defaultOpen = false,
}: {
  defaultOpen?: boolean
}) {
  const { t } = useTranslation('songDiscovery')
  const [open, setOpen] = useState(defaultOpen)
  const { data: sources = [] } = useSongSources()
  const catalog = useLibraryCatalog(open)
  const listed = new Map(
    catalog.data?.map((library) => [addedId(library.sourceId), library]),
  )
  const added = new Set(sources.map((source) => source.id))
  // A library goes on changing the songs it brought: adding one takes both rights.
  const mayAdd = useHasPermission('songs.edit')
  const toAdd = mayAdd ? [...listed].filter(([id]) => !added.has(id)) : []

  return (
    <section className="rounded-xl border border-line bg-panel">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm font-medium text-fg-body"
      >
        <Library className="h-4 w-4 text-fg-hint" />
        <span className="flex-1">{t('libraries.title')}</span>
        <ChevronDown
          className={`h-4 w-4 text-fg-hint ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && (
        <div className="border-t border-line" data-testid="song-libraries">
          {sources.length > 0 && (
            <p className="px-4 pt-3 pb-1 text-xs text-fg-hint">
              {t('libraries.hint')}
            </p>
          )}
          <ul className="max-h-96 divide-y divide-line overflow-y-auto">
            {sources.map((source) => (
              <SourceRow
                key={source.id}
                source={source}
                listed={listed.get(source.id)}
              />
            ))}
            {toAdd.map(([id, library]) => (
              <CatalogLibraryRow key={id} library={library} />
            ))}
          </ul>
          {catalog.isLoading && (
            <p className="flex items-center gap-2 border-t border-line px-4 py-3 text-sm text-fg-hint">
              <Loader2 className="h-4 w-4 animate-spin" />
              {t('libraries.loading')}
            </p>
          )}
          {catalog.error && (
            <p className="border-t border-line px-4 py-3 text-sm text-fg-hint">
              {t('libraries.failed')}
            </p>
          )}
          {catalog.data?.length === 0 && (
            <p className="border-t border-line px-4 py-3 text-sm text-fg-hint">
              {t('libraries.empty')}
            </p>
          )}
        </div>
      )}
    </section>
  )
}
