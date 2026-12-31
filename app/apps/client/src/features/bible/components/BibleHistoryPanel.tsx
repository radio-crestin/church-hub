import { ChevronDown, History, Search, SearchX, Trash2 } from 'lucide-react'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'

import { useCanPresent } from '~/features/presentation/hooks/useCanPresent'
import { useEffectOnChange } from '~/hooks/useEffectOnChange'
import { ConfirmModal } from '~/ui/modal'
import { EmptyState } from '~/ui/page'
import { getScrollContainer } from '~/ui/scroll/getScrollContainer'
import { smoothScrollTo } from '~/ui/scroll/smoothScrollTo'
import { ClearSearchButton } from '~/ui/search'
import { normalizeForSearch } from '~/utils/normalizeForSearch'
import { saveTextFile } from '~/utils/saveTextFile'
import {
  BibleHistoryExportMenu,
  type BibleHistoryExportScope,
} from './BibleHistoryExportMenu'
import { BibleHistoryItem } from './BibleHistoryItem'
import { useBibleHistory, useClearHistory } from '../hooks'
import type { BibleHistoryItem as BibleHistoryItemType } from '../types'
import { formatHistoryAsSchedule } from '../utils/formatHistoryAsSchedule'
import { getLastSessionItems } from '../utils/getLastSessionItems'

const ITEMS_PER_PAGE = 20

interface BibleHistoryPanelProps {
  onSelectVerse: (item: BibleHistoryItemType) => void
  /** A double-click: show the verse on screen right away. */
  onPresentVerse: (item: BibleHistoryItemType) => void
  /**
   * Renders a chevron beside the title so the panel behaves like the song
   * page's Marcaje section: the body folds away while the header — and its
   * export/clear actions — stay reachable.
   */
  isCollapsed?: boolean
  onToggleCollapse?: () => void
}

interface GroupedHistory {
  date: string
  dateLabel: string
  items: BibleHistoryItemType[]
}

function formatDateLabel(
  date: Date,
  t: (key: string) => string,
  language: string,
): string {
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const yesterday = new Date(today)
  yesterday.setDate(yesterday.getDate() - 1)
  const itemDate = new Date(date.getFullYear(), date.getMonth(), date.getDate())

  if (itemDate.getTime() === today.getTime()) {
    return t('history.today')
  }
  if (itemDate.getTime() === yesterday.getTime()) {
    return t('history.yesterday')
  }
  return date.toLocaleDateString(language, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
}

function groupHistoryByDay(
  items: BibleHistoryItemType[],
  t: (key: string) => string,
  language: string,
): GroupedHistory[] {
  const groups = new Map<string, BibleHistoryItemType[]>()

  for (const item of items) {
    const date = new Date(item.createdAt)
    const dateKey = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`

    if (!groups.has(dateKey)) {
      groups.set(dateKey, [])
    }
    groups.get(dateKey)!.push(item)
  }

  return Array.from(groups.entries()).map(([dateKey, groupItems]) => ({
    date: dateKey,
    dateLabel: formatDateLabel(new Date(groupItems[0].createdAt), t, language),
    items: groupItems,
  }))
}

export function BibleHistoryPanel({
  onSelectVerse,
  onPresentVerse,
  isCollapsed = false,
  onToggleCollapse,
}: BibleHistoryPanelProps) {
  const { t, i18n } = useTranslation('bible')
  const panelRef = useRef<HTMLDivElement>(null)
  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const loadMoreRef = useRef<HTMLDivElement>(null)
  const [visibleCount, setVisibleCount] = useState(ITEMS_PER_PAGE)
  const previousItemCountRef = useRef(0)

  const { data: historyItems = [], isLoading } = useBibleHistory()
  const canClear = useCanPresent()
  const clearHistoryMutation = useClearHistory()
  const [isClearAsked, setIsClearAsked] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const searchInputRef = useRef<HTMLInputElement>(null)

  // Filter items by search query. Folded on both sides so "psalmi" finds
  // "Psalmi" and "cantare" finds "cântare".
  const filteredItems = useMemo(() => {
    if (!searchQuery.trim()) return historyItems
    const q = normalizeForSearch(searchQuery)
    return historyItems.filter(
      (item) =>
        normalizeForSearch(item.reference).includes(q) ||
        normalizeForSearch(item.text).includes(q),
    )
  }, [historyItems, searchQuery])

  // The newest of them, as far as the list is scrolled, by day
  const visibleGroupedHistory = useMemo(
    () =>
      groupHistoryByDay(
        filteredItems.slice(-visibleCount).reverse(),
        t,
        i18n.language,
      ),
    [filteredItems, visibleCount, t, i18n.language],
  )

  const totalItems = filteredItems.length
  const hasMore = visibleCount < totalItems

  // On a phone the page itself scrolls, and its tabs share it: opened from the
  // middle of a chapter, the list would start weeks back. Once, not again when
  // the kept page comes back to the screen.
  const isOpenedRef = useRef(false)
  useLayoutEffect(() => {
    if (isOpenedRef.current || !panelRef.current) return
    isOpenedRef.current = true
    getScrollContainer(panelRef.current).scrollTop = 0
  }, [])

  // Scroll to top when new item is added
  useEffect(() => {
    if (historyItems.length > previousItemCountRef.current) {
      const container = scrollContainerRef.current
      if (container) smoothScrollTo(container, 0)
    }
    previousItemCountRef.current = historyItems.length
  }, [historyItems.length])

  // Infinite scroll with IntersectionObserver
  useEffect(() => {
    const loadMoreElement = loadMoreRef.current
    if (!loadMoreElement || !hasMore) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setVisibleCount((prev) => Math.min(prev + ITEMS_PER_PAGE, totalItems))
        }
      },
      { threshold: 0.1 },
    )

    observer.observe(loadMoreElement)
    return () => observer.disconnect()
  }, [hasMore, totalItems])

  // Reset visible count when history or search changes
  useEffectOnChange(() => {
    setVisibleCount(ITEMS_PER_PAGE)
  }, [filteredItems.length])

  const handleClear = useCallback(() => {
    setIsClearAsked(false)
    clearHistoryMutation.mutate()
  }, [clearHistoryMutation])

  // The most recent sitting, used both for the menu's counter and its export.
  const sessionItems = useMemo(
    () => getLastSessionItems(historyItems),
    [historyItems],
  )

  const handleExport = useCallback(
    async (scope: BibleHistoryExportScope) => {
      const isSession = scope === 'session'
      const items = isSession ? sessionItems : historyItems
      if (items.length === 0) return

      const content = formatHistoryAsSchedule(items, {
        title: isSession
          ? t('history.exportTitleSession')
          : t('history.exportTitle'),
        help: t('history.exportHelp'),
      })
      const day = new Date().toISOString().split('T')[0]
      const defaultFilename = isSession
        ? `bible-history-session-${day}.schedule.txt`
        : `bible-history-${day}.schedule.txt`

      await saveTextFile({
        content,
        defaultFilename,
        filterName: t('schedules:fileTypes.text'),
      })
    },
    [historyItems, sessionItems, t],
  )

  return (
    <div
      ref={panelRef}
      className="bg-panel rounded-xl border border-line flex flex-col overflow-hidden h-full"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-line flex-shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          {onToggleCollapse ? (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-expanded={!isCollapsed}
              aria-label={
                isCollapsed ? t('history.expand') : t('history.collapse')
              }
              data-testid="bible-history-collapse"
              className="-ml-1 flex h-5 w-5 shrink-0 items-center justify-center rounded text-fg-hint transition-transform hover:bg-hover"
            >
              <ChevronDown
                size={14}
                className={`transition-transform duration-200 ${isCollapsed ? '-rotate-90' : ''}`}
                strokeWidth={1.75}
              />
            </button>
          ) : null}
          <History className="w-4 h-4 text-fg-label" strokeWidth={1.5} />
          <span className="text-sm font-medium text-fg">
            {t('history.title')}
          </span>
          {historyItems.length > 0 && (
            <span className="text-xs text-fg-hint tabular-nums">
              ({searchQuery ? `${filteredItems.length}/` : ''}
              {historyItems.length})
            </span>
          )}
        </div>
        {historyItems.length > 0 && (
          <div className="flex items-center gap-0.5">
            <BibleHistoryExportMenu
              sessionCount={sessionItems.length}
              totalCount={historyItems.length}
              onExport={handleExport}
            />
            {canClear && (
              <button
                type="button"
                onClick={() => setIsClearAsked(true)}
                disabled={clearHistoryMutation.isPending}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-fg-label hover:bg-danger-tint hover:text-danger transition-colors disabled:opacity-50"
                aria-label={t('history.clear')}
              >
                <Trash2 className="w-4 h-4" strokeWidth={1.5} />
              </button>
            )}
          </div>
        )}
      </div>

      {isCollapsed ? null : (
        <>
          {/* Search */}
          {historyItems.length > 3 && (
            <div className="px-3 py-1.5 border-b border-line flex-shrink-0">
              <div className="relative">
                <Search
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-fg-hint"
                  strokeWidth={1.75}
                />
                <input
                  ref={searchInputRef}
                  data-slide-navigation=""
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t('history.searchPlaceholder')}
                  className="w-full h-8 pl-8 pr-7 text-sm bg-field rounded-[10px] text-fg placeholder:text-fg-hint focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus"
                />
                {searchQuery && (
                  <ClearSearchButton
                    inputRef={searchInputRef}
                    onClear={() => setSearchQuery('')}
                    size={14}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-fg-hint hover:text-fg-label"
                  />
                )}
              </div>
            </div>
          )}

          {/* Content */}
          <div
            ref={scrollContainerRef}
            className="flex flex-1 flex-col overflow-y-auto scrollbar-thin min-h-0"
          >
            {isLoading ? (
              <div className="px-4 py-6 text-center text-sm text-fg-hint">
                ...
              </div>
            ) : historyItems.length === 0 ? (
              <EmptyState icon={History} title={t('history.empty')} />
            ) : filteredItems.length === 0 ? (
              <EmptyState icon={SearchX} title={t('history.noResults')} />
            ) : (
              <div className="p-1.5 flex flex-col gap-2">
                {visibleGroupedHistory.map((group) => (
                  <div key={group.date}>
                    {/* Date Header */}
                    <div className="sticky top-0 z-10 bg-panel px-2 py-1.5">
                      <span className="text-xs font-medium text-fg-hint">
                        {group.dateLabel}
                      </span>
                    </div>
                    {/* Items for this day */}
                    <div className="flex flex-col gap-0.5">
                      {group.items.map((item) => (
                        <BibleHistoryItem
                          key={item.id}
                          item={item}
                          onClick={() => onSelectVerse(item)}
                          onDoubleClick={() => onPresentVerse(item)}
                        />
                      ))}
                    </div>
                  </div>
                ))}
                {/* Load more trigger */}
                {hasMore && (
                  <div
                    ref={loadMoreRef}
                    className="py-2 text-center text-xs text-fg-hint"
                  >
                    ...
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      )}
      <ConfirmModal
        isOpen={isClearAsked}
        title={t('history.clearTitle')}
        message={t('history.clearMessage')}
        confirmLabel={t('history.clear')}
        onConfirm={handleClear}
        onCancel={() => setIsClearAsked(false)}
        variant="danger"
        testId="bible-history-clear-confirm"
      />
    </div>
  )
}
