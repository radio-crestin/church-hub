import { Plus, Search } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useDebouncedValue } from '~/hooks/useDebouncedValue'
import { ChurchSwitcherRow } from './ChurchSwitcherRow'
import {
  type SwitcherChurch,
  useSwitcherChurches,
} from '../../hooks/useSwitcherChurches'
import { goToChurch } from '../../service/goToChurch'
import { ADD_CHURCH_PATH } from '../../service/loginPath'

/**
 * The church switcher's panel: the account's churches (a super admin
 * searches every church) and the ones this browser keeps, one tap to go
 * to another; starting or joining one more (signing in and out of the
 * web app is in the account menu: WebAccountItem).
 */
export function ChurchSwitcherPanel({
  currentId,
}: {
  currentId: string | null
}) {
  const { t } = useTranslation('sidebar')
  const [query, setQuery] = useState('')
  const [openingId, setOpeningId] = useState<string | null>(null)
  const [openFailed, setOpenFailed] = useState(false)
  const { debouncedValue: search } = useDebouncedValue(query.trim(), 250)
  const list = useSwitcherChurches(search, true)

  const open = (church: SwitcherChurch) => {
    setOpeningId(church.churchId)
    setOpenFailed(false)
    goToChurch(church).catch(() => {
      setOpeningId(null)
      setOpenFailed(true)
    })
  }

  return (
    <div className="flex max-h-[min(32rem,70dvh)] flex-col">
      <div className="relative px-1 pb-1">
        <Search
          strokeWidth={1.5}
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-hint"
        />
        <input
          type="search"
          autoFocus
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t(
            list.superAdmin
              ? 'churchSwitcher.searchAll'
              : 'churchSwitcher.search',
          )}
          aria-label={t('churchSwitcher.search')}
          className="h-11 w-full rounded-[10px] bg-field pl-8 pr-3 text-base text-fg placeholder:text-fg-hint focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus md:h-9 md:text-sm"
          data-testid="church-switcher-search"
        />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-1" role="list">
        {list.churches.map((church) => (
          <div role="listitem" key={church.churchId}>
            <ChurchSwitcherRow
              church={church}
              current={church.churchId === currentId}
              opening={church.churchId === openingId}
              onOpen={() => open(church)}
            />
          </div>
        ))}
        {list.loading && (
          <div
            className="mx-1.5 my-1.5 h-8 rounded-lg bg-field"
            aria-busy="true"
          />
        )}
        {!list.loading && list.churches.length === 0 && (
          <p className="px-1.5 py-2 text-sm text-fg-hint">
            {t('churchSwitcher.empty')}
          </p>
        )}
        {(list.failed || openFailed) && (
          <p role="alert" className="px-1.5 py-2 text-sm text-fg">
            {t('churchSwitcher.failed')}
          </p>
        )}
      </div>

      <div className="mt-1 border-t border-line px-1 pt-1">
        <a
          href={ADD_CHURCH_PATH}
          className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-1.5 text-sm font-medium text-fg hover:bg-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus md:min-h-9"
          data-testid="church-switcher-add"
        >
          {/* As wide as a church's avatar, so the label lines up with the names. */}
          <span className="flex w-8 shrink-0 justify-center">
            <Plus strokeWidth={1.5} className="h-4 w-4 text-fg-label" />
          </span>
          <span className="truncate">{t('churchSwitcher.add')}</span>
        </a>
      </div>
    </div>
  )
}
