import { Search } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Input } from '~/ui/input'

export interface SubjectRow {
  id: string
  name: string
  /** The quiet line under the name: role, members, songs. */
  meta: string
}

export interface SubjectListProps {
  /** Undefined while they are read. */
  rows: SubjectRow[] | undefined
  selectedId: string | null
  onOpen: (id: string) => void
  searchLabel: string
  empty: string
  testId: string
}

/** A searchable list of people or bands, the open one filled grey. */
export function SubjectList({
  rows,
  selectedId,
  onOpen,
  searchLabel,
  empty,
  testId,
}: SubjectListProps) {
  const { t } = useTranslation('mixing')
  const [query, setQuery] = useState('')
  const needle = query.trim().toLocaleLowerCase()
  if (!rows)
    return (
      <p className="px-2 py-6 text-sm text-fg-hint" data-testid={testId}>
        {t('people.loading')}
      </p>
    )
  const shown = needle
    ? rows.filter((r) => r.name.toLocaleLowerCase().includes(needle))
    : rows

  return (
    <div className="flex flex-col gap-2" data-testid={testId}>
      {rows.length > 5 && (
        <div className="relative">
          <Search
            aria-hidden
            strokeWidth={1.5}
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-hint"
          />
          <Input
            type="search"
            aria-label={searchLabel}
            placeholder={searchLabel}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-9 max-md:h-11"
            data-testid={`${testId}-search`}
          />
        </div>
      )}
      {rows.length === 0 ? (
        <p className="px-2 py-6 text-sm text-fg-hint">{empty}</p>
      ) : shown.length === 0 ? (
        <p className="px-2 py-6 text-sm text-fg-hint">
          {t('people.noMatch', { query: query.trim() })}
        </p>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(16rem,100%),1fr))] gap-x-2">
          {shown.map((row) => (
            <li key={row.id}>
              <button
                type="button"
                onClick={() => onOpen(row.id)}
                aria-pressed={row.id === selectedId}
                data-testid={`${testId}-row-${row.id}`}
                className={`flex min-h-11 w-full flex-col items-start rounded-lg px-3 py-2 text-left focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus ${row.id === selectedId ? 'bg-selected' : 'hover:bg-hover'}`}
              >
                <span className="w-full truncate text-sm text-fg">
                  {row.name}
                </span>
                {row.meta && (
                  <span className="w-full truncate text-xs text-fg-hint">
                    {row.meta}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
