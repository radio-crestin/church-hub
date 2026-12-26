import { Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useAddLinkSource } from '~/features/song-sources/hooks/useLinkSources'
import { useToast } from '~/ui/toast'
import type { CatalogLibrary } from '../service/songSourcesApi'

/** A library another church shares, added as a song source in one click. */
export function CatalogLibraryRow({ library }: { library: CatalogLibrary }) {
  const { t } = useTranslation('songDiscovery')
  const { showToast } = useToast()
  const addSource = useAddLinkSource()

  const add = () =>
    addSource
      .mutateAsync(library.manifestUrl)
      .catch((error: Error) =>
        showToast(
          t('songSources.links.addFailed', { error: error.message }),
          'error',
        ),
      )

  return (
    <li
      className="flex items-center gap-3 px-4 py-2"
      data-testid={`song-library-${library.sourceId}`}
    >
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-fg">{library.name}</p>
        <p className="mt-0.5 text-xs text-fg-hint">
          {library.publisher} ·{' '}
          {t('libraries.songs', { count: library.songCount })}
        </p>
      </div>
      <button
        type="button"
        onClick={() => void add()}
        disabled={addSource.isPending}
        aria-label={`${t('libraries.add')} ${library.name}`}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-field px-3 py-1.5 text-sm font-medium text-fg-body transition-colors hover:bg-hover disabled:opacity-50"
      >
        <Plus className="h-4 w-4" />
        {t('libraries.add')}
      </button>
    </li>
  )
}
