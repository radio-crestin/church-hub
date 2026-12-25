import { CalendarDays, Search } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useWaitingCounts } from '~/features/program-proposals'
import { EmptyLibraryPage, useSyncUpdatesMap } from '~/features/sync'
import { EmptyState } from '~/ui/page'
import { ClearSearchButton } from '~/ui/search'
import { ScheduleCard } from './ScheduleCard'
import { useSchedules, useSearchSchedules } from '../hooks'
import type { Schedule, ScheduleSearchResult } from '../types'

interface ScheduleListProps {
  onScheduleClick: (scheduleId: number) => void
  onSaveClick?: (scheduleId: number) => void
  savingScheduleId?: number | null
}

export function ScheduleList({
  onScheduleClick,
  onSaveClick,
  savingScheduleId,
}: ScheduleListProps) {
  const { t } = useTranslation('schedules')
  const [searchQuery, setSearchQuery] = useState('')
  const searchInputRef = useRef<HTMLInputElement>(null)
  const { data: schedules, isLoading: schedulesLoading } = useSchedules()
  const waitingCounts = useWaitingCounts()
  const { data: searchResults, isLoading: searchLoading } =
    useSearchSchedules(searchQuery)

  const isSearching = searchQuery.length > 0
  const isLoading = isSearching ? searchLoading : schedulesLoading

  // Unseen "changed on another device" sync entries, keyed by schedule id.
  const syncUpdatesMap = useSyncUpdatesMap('schedule')

  const displaySchedules = useMemo(() => {
    if (isSearching && searchResults) {
      return searchResults.map((result: ScheduleSearchResult) => ({
        id: result.id,
        title: result.title,
        description: result.description,
        itemCount: result.itemCount,
        matchedContent: result.matchedContent,
      }))
    }
    return [...(schedules ?? [])]
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((schedule: Schedule) => ({
        id: schedule.id,
        title: schedule.title,
        description: schedule.description,
        itemCount: schedule.itemCount,
        createdAt: schedule.createdAt,
      }))
  }, [isSearching, searchResults, schedules])

  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="relative">
        <Search
          className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-fg-hint"
          strokeWidth={1.5}
        />
        <input
          ref={searchInputRef}
          data-slide-navigation=""
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={t('search.placeholder')}
          className={`w-full pl-10 py-2 bg-field border border-transparent rounded-[10px] text-fg placeholder:text-fg-hint focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus transition-colors ${
            searchQuery ? 'pr-9' : 'pr-4'
          }`}
        />
        {searchQuery && (
          <ClearSearchButton
            inputRef={searchInputRef}
            onClear={() => setSearchQuery('')}
          />
        )}
      </div>

      {isLoading ? (
        <div className="grid gap-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 bg-field rounded-lg animate-pulse" />
          ))}
        </div>
      ) : displaySchedules.length === 0 ? (
        <EmptyLibraryPage>
          <EmptyState
            icon={CalendarDays}
            title={
              isSearching
                ? t('search.noResults', { query: searchQuery })
                : t('noSchedules')
            }
            hint={isSearching ? undefined : t('noSchedulesDescription')}
          />
        </EmptyLibraryPage>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {isSearching && (
            <p className="text-sm text-fg-hint">
              {t('search.resultsCount', { count: displaySchedules.length })}
            </p>
          )}
          {displaySchedules.map((schedule) => (
            <ScheduleCard
              key={schedule.id}
              schedule={schedule}
              onClick={() => onScheduleClick(schedule.id)}
              onSaveClick={onSaveClick}
              isSaving={savingScheduleId === schedule.id}
              syncChangeKind={syncUpdatesMap.get(schedule.id)}
              waitingCount={waitingCounts.get(schedule.id) ?? 0}
            />
          ))}
        </div>
      )}
    </div>
  )
}
