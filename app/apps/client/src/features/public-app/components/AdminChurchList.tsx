import { Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useDebouncedValue } from '~/hooks/useDebouncedValue'
import { AdminChurchRow } from './AdminChurchRow'
import { ListMessage } from './ListMessage'
import { LoadMoreButton } from './LoadMoreButton'
import { useAdminChurches } from '../hooks/useAdminChurches'
import type { MemberChurchesPage } from '../service/webSignIn'

interface AdminChurchListProps {
  ticket: string
  first: MemberChurchesPage
  onOpen: (churchId: string) => void
}

/**
 * Every church on the service, for a Church Hub super admin: the ones they
 * are a user of first, the rest by name, searched on the backend (by name,
 * place or a user's email) and loaded a page at a time.
 */
export function AdminChurchList({
  ticket,
  first,
  onOpen,
}: AdminChurchListProps) {
  const { t } = useTranslation('publicApp')
  const [query, setQuery] = useState('')
  const { debouncedValue: search } = useDebouncedValue(query.trim(), 300)
  const {
    data,
    isLoading,
    isError,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
  } = useAdminChurches(ticket, search, first)
  const churches = useMemo(() => {
    const all = data?.pages.flatMap((page) => page.churches) ?? []
    const others = all
      .filter((church) => church.access === 'admin')
      .sort((a, b) => a.name.localeCompare(b.name))
    return [...all.filter((church) => church.access === 'member'), ...others]
  }, [data])

  return (
    <div className="space-y-3" data-testid="admin-churches">
      <div className="relative">
        <Search
          strokeWidth={1.5}
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-hint"
        />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('login.admin.search')}
          aria-label={t('login.admin.search')}
          className="h-11 w-full rounded-[10px] bg-field pl-9 pr-3 text-base text-fg placeholder:text-fg-hint focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus md:h-9 md:text-sm"
          data-testid="admin-church-search"
        />
      </div>
      {isLoading ? (
        <div className="h-40 rounded-xl bg-field" aria-busy="true" />
      ) : isError ? (
        <ListMessage>{t('login.admin.failed')}</ListMessage>
      ) : churches.length > 0 ? (
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-panel">
          {churches.map((church) => (
            <AdminChurchRow
              key={church.churchId}
              church={church}
              onOpen={onOpen}
            />
          ))}
        </ul>
      ) : (
        <ListMessage testId="admin-churches-empty">
          {hasNextPage
            ? t('login.admin.noMatchYet')
            : search
              ? t('login.admin.noMatch')
              : t('login.admin.noChurches')}
        </ListMessage>
      )}
      {hasNextPage && (
        <LoadMoreButton
          label={
            search ? t('login.admin.searchMore') : t('login.admin.showMore')
          }
          busy={isFetchingNextPage}
          onClick={() => fetchNextPage()}
          testId="admin-churches-more"
        />
      )}
    </div>
  )
}
