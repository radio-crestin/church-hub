import { Link2, Plus, Search } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useDebouncedValue } from '~/hooks/useDebouncedValue'
import { useMediaQuery } from '~/hooks/useMediaQuery'
import { ChurchMenuAccount } from './ChurchMenuAccount'
import { ChurchMenuRow } from './ChurchMenuRow'
import { LeaveChurchItem } from './LeaveChurchItem'
import {
  menuIconClass,
  menuIconSlotClass,
  menuItemClass,
} from './menuItemClass'
import {
  type SwitcherChurch,
  useSwitcherChurches,
} from '../../hooks/useSwitcherChurches'
import { goToChurch } from '../../service/goToChurch'
import { pageChurch } from '../../service/pageChurch'

/** From this many churches on, the menu offers a search (a super admin's always: every church). */
const SEARCH_FROM = 7

const divider = <div className="-mx-1 my-1 h-px shrink-0 bg-line" />

interface ChurchMenuPanelProps {
  signInFailed: boolean
  /** Opens joining or starting a church (JoinOrStartDialog). */
  onJoin: () => void
}

/**
 * The church menu's content: the account (signing in and out), the
 * account's churches and the ones this browser keeps, one tap to go to
 * another (a super admin searches every church), then joining or
 * starting one, and leaving the church open here.
 */
export function ChurchMenuPanel({
  signInFailed,
  onJoin,
}: ChurchMenuPanelProps) {
  const { t } = useTranslation('sidebar')
  const isPhone = !useMediaQuery('(min-width: 768px)')
  const [query, setQuery] = useState('')
  const [openingId, setOpeningId] = useState<string | null>(null)
  const [openFailed, setOpenFailed] = useState(false)
  const { debouncedValue: search } = useDebouncedValue(query.trim(), 250)
  const list = useSwitcherChurches(search, true)
  const currentId = pageChurch()?.churchId ?? null
  const signedIn = list.email !== null
  const searchable =
    list.superAdmin || query !== '' || list.churches.length >= SEARCH_FROM

  const open = (church: SwitcherChurch) => {
    setOpeningId(church.churchId)
    setOpenFailed(false)
    goToChurch(church).catch(() => {
      setOpeningId(null)
      setOpenFailed(true)
    })
  }

  const empty = !list.loading && list.churches.length === 0
  const emptyText = query
    ? t('churchMenu.noMatch')
    : signedIn
      ? t('churchMenu.noChurch')
      : null

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ChurchMenuAccount
        email={list.email}
        loading={list.loading}
        signInFailed={signInFailed}
      />
      {divider}

      {searchable && (
        <div className="relative shrink-0 pb-1">
          <Search
            strokeWidth={1.5}
            className="pointer-events-none absolute left-2.5 top-[calc(50%-2px)] h-4 w-4 -translate-y-1/2 text-fg-hint"
          />
          <input
            type="search"
            autoFocus={!isPhone}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t(
              list.superAdmin ? 'churchMenu.searchAll' : 'churchMenu.search',
            )}
            aria-label={t('churchMenu.search')}
            className="h-11 w-full rounded-[10px] bg-field pl-8 pr-3 text-base text-fg placeholder:text-fg-hint focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus md:h-9 md:text-sm"
            data-testid="church-menu-search"
          />
        </div>
      )}

      <div
        className="min-h-0 flex-1 overflow-y-auto"
        role="list"
        aria-label={t('churchMenu.churches')}
      >
        {list.churches.map((church) => (
          <div role="listitem" key={church.churchId}>
            <ChurchMenuRow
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
        {empty && emptyText && (
          <p
            className="px-1.5 py-2 text-sm text-fg-hint"
            data-testid="church-menu-empty"
          >
            {emptyText}
          </p>
        )}
        {(list.failed || openFailed) && (
          <p role="alert" className="px-1.5 py-2 text-sm text-fg">
            {t('churchMenu.failed')}
          </p>
        )}
      </div>

      {(list.churches.length > 0 || emptyText) && divider}
      <div className="shrink-0">
        <button
          type="button"
          onClick={onJoin}
          className={menuItemClass}
          data-testid="church-menu-join"
        >
          <span className={menuIconSlotClass}>
            {signedIn ? (
              <Plus strokeWidth={1.5} className={menuIconClass} />
            ) : (
              <Link2 strokeWidth={1.5} className={menuIconClass} />
            )}
          </span>
          <span className="truncate">
            {t(signedIn ? 'churchMenu.join' : 'churchMenu.joinWithLink')}
          </span>
        </button>
        <LeaveChurchItem />
      </div>
    </div>
  )
}
