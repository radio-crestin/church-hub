import { Search, Sparkles } from 'lucide-react'
import { useDeferredValue, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { PermissionGate } from '~/ui/PermissionGate'
import { EmptyState, Page } from '~/ui/page'
import { ClearSearchButton } from '~/ui/search'
import { useToast } from '~/ui/toast'
import { AddSourceLink } from './AddSourceLink'
import { ChangedSongList } from './ChangedSongList'
import { ChangedSongPanel } from './ChangedSongPanel'
import { CollectionFilter } from './CollectionFilter'
import { DiscoveryHeader } from './DiscoveryHeader'
import { SongChecklist } from './SongChecklist'
import { SongLibraries } from './SongLibraries'
import { SongSyncStopped } from './SongSyncStopped'
import { SourceChecklist } from './SourceChecklist'
import { StagedSongPanel } from './StagedSongPanel'
import {
  type ChangedItem,
  useChangedSelection,
} from '../hooks/useChangedSelection'
import { useChangedSongs } from '../hooks/useChangedSongs'
import { useCollectionFilter } from '../hooks/useCollectionFilter'
import { useDiscoverySelection } from '../hooks/useDiscoverySelection'
import { useImportSelected } from '../hooks/useImportSelected'
import { useLackingSongs } from '../hooks/useLackingSongs'
import { useSongSources } from '../hooks/useSongSources'
import { useSongUpdates } from '../hooks/useSongUpdates'
import { useSourceErrors } from '../hooks/useSourceErrors'
import { useOpenedSongFileSources } from '../opened-files/openedSongFiles'
import { foldForSearch } from '../utils/foldForSearch'
import { searchSongs } from '../utils/searchSongs'

interface SongDiscoveryScreenProps {
  /** Only this source is ticked at first: an opened song file, or a source picked in a notification. */
  focusSourceId?: string
  onBack?: () => void
}

/**
 * Song discovery: every source's songs the library lacks, in one list, all
 * picked at first (but a catalogue's, a whole site to pick from by book and
 * theme), and (with syncing without approval off) the library songs
 * a source changed, each with its old and new lyrics to update or keep.
 * Untick a source or a song to leave it out, search on the left, review a
 * song on the right, then apply them all with one button.
 */
export function SongDiscoveryScreen({
  focusSourceId,
  onBack,
}: SongDiscoveryScreenProps) {
  const { t } = useTranslation('songDiscovery')
  const { showToast } = useToast()
  const { data: serverSources = [] } = useSongSources()
  const openedFiles = useOpenedSongFileSources()
  const sources = useMemo(
    () => [...openedFiles, ...serverSources],
    [openedFiles, serverSources],
  )
  const { state, isRunning, checkNow, recount } = useSongUpdates()
  const lacking = useLackingSongs(sources, state?.finishedAt ?? null)
  const selection = useDiscoverySelection(
    lacking.entries,
    sources,
    focusSourceId,
  )
  const { importSelected, isImporting } = useImportSelected(sources)
  const changedEntries = useChangedSongs(sources, state?.finishedAt ?? null)
  const changed = useChangedSelection(changedEntries, selection.isSourceChecked)
  const errors = useSourceErrors()

  const [query, setQuery] = useState('')
  const [openTempId, setOpenTempId] = useState<string | null>(null)
  const [openChangedKey, setOpenChangedKey] = useState<string | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  const collectionFilter = useCollectionFilter(selection.items, sources)
  // Typing never waits for a list of tens of thousands.
  const searched = useDeferredValue(query)
  const visible = useMemo(
    () => searchSongs(collectionFilter.filtered, searched),
    [collectionFilter.filtered, searched],
  )
  const visibleChanged = useMemo(() => {
    const folded = foldForSearch(query.trim())
    if (!folded) return changed.items
    return changed.items.filter((item) =>
      foldForSearch(item.library.title).includes(folded),
    )
  }, [changed.items, query])
  const picked = selection.items.filter((item) => item.selected)
  const pickedChanged = changed.items.filter((item) => item.selected)
  const openItem = selection.items.find((item) => item.tempId === openTempId)
  const openChanged = changed.items.find((item) => item.key === openChangedKey)
  const sourceNames = useMemo(
    () => new Map(sources.map((s) => [s.id, s.name])),
    [sources],
  )
  const counts = new Map(
    lacking.loaded.map((s) => [
      s.id,
      (selection.countBySource.get(s.id) ?? 0) +
        (changed.countBySource.get(s.id) ?? 0),
    ]),
  )

  const checkAgain = () =>
    void checkNow({
      force: true,
      sourceIds: sources
        .filter((s) => s.origin !== 'file' && selection.isSourceChecked(s.id))
        .map((s) => s.id),
    })

  const openSong = (tempId: string) => {
    setOpenTempId(tempId)
    setOpenChangedKey(null)
  }
  const openChangedSong = (key: string) => {
    setOpenChangedKey(key)
    setOpenTempId(null)
  }

  const resolveChanged = async (
    items: ChangedItem[],
    action: 'update' | 'keep',
  ) => {
    try {
      await changed.resolve(items, action)
      if (items.some((item) => item.key === openChangedKey)) {
        setOpenChangedKey(null)
      }
      showToast(
        t(action === 'update' ? 'toast.updated' : 'toast.kept', {
          count: items.length,
        }),
        'success',
      )
    } catch (error) {
      showToast(t('toast.updateFailed', { error: String(error) }), 'error')
    }
  }

  const handleApply = async () => {
    if (pickedChanged.length > 0) await resolveChanged(pickedChanged, 'update')
    if (picked.length > 0) await handleImport()
  }

  const handleImport = async () => {
    try {
      const imported = await importSelected(picked)
      selection.markImported(imported)
      if (openTempId && imported.includes(openTempId)) setOpenTempId(null)
      // The server counts each source's waiting songs again.
      for (const source of sources) {
        if (source.origin === 'file') continue
        if (picked.some((i) => i.sourceId === source.id)) recount(source.id)
      }
      showToast(t('toast.imported', { count: imported.length }), 'success')
    } catch (error) {
      showToast(t('toast.importFailed', { error: String(error) }), 'error')
    }
  }

  const emptyText = lacking.isLoading
    ? null
    : selection.items.length === 0 && changed.items.length === 0
      ? t('allPresent')
      : null

  return (
    <Page>
      <DiscoveryHeader
        onBack={onBack}
        selectedCount={picked.length + pickedChanged.length}
        totalCount={selection.items.length + changed.items.length}
        includesUpdates={pickedChanged.length > 0}
        onImport={() => void handleApply()}
        isImporting={isImporting || changed.isResolving}
        isChecking={isRunning}
        checkedAt={state?.finishedAt ?? null}
        onCheckAgain={checkAgain}
      />

      <SongSyncStopped />

      <div className="flex min-h-0 flex-1 flex-col gap-4 lg:flex-row">
        <aside className="flex min-h-0 w-full flex-col gap-3 lg:w-96 lg:shrink-0">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-fg-hint" />
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t('search.placeholder')}
              aria-label={t('search.placeholder')}
              className="w-full h-9 rounded-[10px] border-0 bg-field pr-9 pl-9 text-sm text-fg placeholder:text-fg-hint focus:ring-1 focus:ring-inset focus:ring-focus focus:outline-none [&::-webkit-search-cancel-button]:hidden"
            />
            {query && (
              <ClearSearchButton
                inputRef={searchRef}
                onClear={() => setQuery('')}
              />
            )}
          </div>
          <SourceChecklist
            sources={sources}
            isChecked={selection.isSourceChecked}
            onToggle={selection.toggleSource}
            counts={counts}
            isLoading={lacking.isLoading || isRunning}
            failed={lacking.failed}
            errors={errors}
          />
          <PermissionGate permission="songs.edit">
            <AddSourceLink />
          </PermissionGate>
          <SongLibraries />
          {changed.items.length > 0 && (
            <ChangedSongList
              items={visibleChanged}
              sourceNames={sourceNames}
              openKey={openChangedKey}
              onOpen={openChangedSong}
              onSelect={changed.setSelected}
            />
          )}
          {collectionFilter.collections.length > 1 && (
            <CollectionFilter
              collections={collectionFilter.collections}
              value={collectionFilter.value}
              onChange={collectionFilter.setValue}
            />
          )}
          <SongChecklist
            items={visible}
            sourceNames={sourceNames}
            openTempId={openTempId}
            onOpen={openSong}
            onSelect={selection.setSelected}
          />
        </aside>

        <main className="flex min-h-0 flex-1 flex-col overflow-y-auto *:shrink-0">
          {openChanged ? (
            <ChangedSongPanel
              item={openChanged}
              sourceName={sourceNames.get(openChanged.sourceId) ?? ''}
              onUpdate={() => void resolveChanged([openChanged], 'update')}
              onKeep={() => void resolveChanged([openChanged], 'keep')}
              isResolving={changed.isResolving}
            />
          ) : openItem ? (
            <StagedSongPanel
              item={openItem}
              categoryName={
                sources.find((s) => s.id === openItem.sourceId)?.categoryName
              }
              onDraftChange={selection.setDraft}
            />
          ) : (
            <EmptyState
              icon={Sparkles}
              title={emptyText ?? t('selectPrompt')}
              panel
            />
          )}
        </main>
      </div>
    </Page>
  )
}
