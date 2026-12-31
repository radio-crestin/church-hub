import { History, Loader2, Search, SearchX, Trash2 } from 'lucide-react'
import { useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useCanPresent } from '~/features/presentation'
import { HideSectionButton } from '~/features/workspace'
import { useDebouncedValue } from '~/hooks/useDebouncedValue'
import { PanelHeaderButton } from '~/ui/menu'
import { ConfirmModal } from '~/ui/modal'
import { EmptyState } from '~/ui/page'
import { useOpenAtTop } from '~/ui/scroll/useOpenAtTop'
import { ClearSearchButton } from '~/ui/search'
import { SongsShownList } from './SongsShownList'
import { useClearSongsShown } from '../hooks/useClearSongsShown'
import { useSongsShown } from '../hooks/useSongsShown'

/** Fewer than this many need no search. */
const SEARCH_FROM = 4

interface SongsShownPanelProps {
  /** The song whose page this is. */
  activeSongId?: number
  onOpenSong: (songId: number) => void
  /** Hides the section, where a bar beside the page can bring it back. */
  onHide?: () => void
}

/** Istoric beside the songs: every song shown on the screens, and when. */
export function SongsShownPanel({
  activeSongId,
  onOpenSong,
  onHide,
}: SongsShownPanelProps) {
  const { t } = useTranslation('songs')
  const [query, setQuery] = useState('')
  const { debouncedValue: search } = useDebouncedValue(query.trim(), 200)
  const [isClearAsked, setIsClearAsked] = useState(false)
  const panelRef = useRef<HTMLElement>(null)
  useOpenAtTop(panelRef)
  const searchRef = useRef<HTMLInputElement>(null)
  const canClear = useCanPresent()
  const clear = useClearSongsShown()

  const total = useSongsShown().data?.pages[0]?.total ?? 0
  const {
    data,
    isPending,
    isError,
    failureCount,
    hasNextPage,
    isFetching,
    fetchNextPage,
  } = useSongsShown(search)
  const entries = data?.pages.flatMap(({ items }) => items) ?? []
  const loadMore = useCallback(() => void fetchNextPage(), [fetchNextPage])

  return (
    <section
      ref={panelRef}
      aria-label={t('shown.title')}
      data-testid="songs-shown-panel"
      className="flex h-full flex-col overflow-hidden rounded-xl border border-line bg-panel"
    >
      <div className="flex flex-none items-center gap-1 border-b border-line px-3 py-2">
        <div className="flex min-h-7 min-w-0 flex-1 items-center gap-2">
          <History
            className="h-4 w-4 flex-none text-fg-label"
            strokeWidth={1.5}
            aria-hidden
          />
          <h2 className="min-w-0 truncate text-sm font-medium text-fg">
            {t('shown.title')}
            {total > 0 && (
              <span className="ml-2 text-xs font-normal text-fg-hint tabular-nums">
                ({search && data ? `${data.pages[0]?.total}/` : ''}
                {total})
              </span>
            )}
          </h2>
        </div>
        {canClear && total > 0 && (
          <PanelHeaderButton
            onClick={() => setIsClearAsked(true)}
            disabled={clear.isPending}
            aria-label={t('shown.clear')}
            data-testid="songs-shown-clear"
          >
            <Trash2 size={14} strokeWidth={1.75} />
          </PanelHeaderButton>
        )}
        {onHide && (
          <HideSectionButton
            title={t('shown.title')}
            onHide={onHide}
            testId="songs-shown-hide"
          />
        )}
      </div>

      {total >= SEARCH_FROM && (
        <div className="relative flex-none border-b border-line px-3 py-1.5">
          <Search
            className="absolute top-1/2 left-5.5 h-3.5 w-3.5 -translate-y-1/2 text-fg-hint"
            strokeWidth={1.75}
          />
          <input
            ref={searchRef}
            data-slide-navigation=""
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('shown.searchPlaceholder')}
            aria-label={t('shown.searchPlaceholder')}
            data-testid="songs-shown-search"
            className="h-8 w-full rounded-[10px] bg-field pr-7 pl-8 text-sm text-fg placeholder:text-fg-hint focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus"
          />
          {query && (
            <ClearSearchButton
              inputRef={searchRef}
              onClear={() => setQuery('')}
              size={14}
              className="absolute top-1/2 right-5 -translate-y-1/2 text-fg-hint hover:text-fg"
            />
          )}
        </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto scrollbar-thin">
        {isPending ? (
          <Loader2
            size={14}
            className="m-3 animate-spin text-fg-hint"
            // The start screen waits for the first answer, not for the next tries.
            data-app-pending={failureCount === 0 || undefined}
          />
        ) : isError && !data ? (
          <p className="px-3.5 py-3 text-sm text-danger" role="alert">
            {t('shown.loadError')}
          </p>
        ) : entries.length > 0 ? (
          <SongsShownList
            entries={entries}
            activeSongId={activeSongId}
            onOpenSong={onOpenSong}
            onLoadMore={hasNextPage && !isFetching ? loadMore : undefined}
          />
        ) : search ? (
          <EmptyState icon={SearchX} title={t('shown.noResults')} />
        ) : (
          <EmptyState icon={History} title={t('shown.empty')} />
        )}
      </div>

      <ConfirmModal
        isOpen={isClearAsked}
        title={t('shown.clearTitle')}
        message={t('shown.clearMessage')}
        confirmLabel={t('shown.clear')}
        onConfirm={() => {
          setIsClearAsked(false)
          clear.mutate()
        }}
        onCancel={() => setIsClearAsked(false)}
        variant="danger"
        testId="songs-shown-clear-confirm"
      />
    </section>
  )
}
