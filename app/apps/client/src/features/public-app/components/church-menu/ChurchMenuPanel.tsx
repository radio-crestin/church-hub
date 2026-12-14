import { useLocation } from '@tanstack/react-router'
import { Link2, Plus, Search } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { DeviceAppearanceChoices } from '~/features/device-appearance'
import { useDebouncedValue } from '~/hooks/useDebouncedValue'
import { ChurchMenuAccount } from './ChurchMenuAccount'
import { ChurchMenuCurrent } from './ChurchMenuCurrent'
import { ChurchMenuRow } from './ChurchMenuRow'
import {
  ChurchMenuSignIn,
  type SignInFor,
  type SignInNotice,
} from './ChurchMenuSignIn'
import {
  menuIconClass,
  menuIconSlotClass,
  menuItemClass,
} from './menuItemClass'
import {
  type SwitcherChurch,
  useSwitcherChurches,
} from '../../hooks/useSwitcherChurches'
import { samePageIn } from '../../service/churchAddress'
import { goToChurch } from '../../service/goToChurch'
import { pageChurch } from '../../service/pageChurch'

/** Past this many other churches the menu offers a search (a super admin's always: every church). */
const SEARCH_PAST = 5

const divider = <div className="-mx-1 my-1 h-px shrink-0 bg-line" />
const lineClass = 'py-2 pl-12 pr-1.5 text-sm'

interface ChurchMenuPanelProps {
  /** What the sign-in says first: the last one failed, or the account was deleted. */
  notice: SignInNotice | null
  signInFor: SignInFor | null
  /** Opens joining or starting a church (JoinOrStartDialog). */
  onJoin: () => void
}

/**
 * The church menu's content: signed out, the sign-in; the church open
 * here, once; the other churches to switch to, only when there are any
 * (the same page opens there when it can); joining or starting one; and,
 * signed in, the account and Sign out. Leaving the church is in Settings ›
 * Church Hub Cloud (LeaveChurchSection).
 */
export function ChurchMenuPanel({
  notice,
  signInFor,
  onJoin,
}: ChurchMenuPanelProps) {
  const { t } = useTranslation('sidebar')
  const { pathname } = useLocation()
  const [query, setQuery] = useState('')
  const [openingId, setOpeningId] = useState<string | null>(null)
  const [openFailed, setOpenFailed] = useState(false)
  const { debouncedValue: search } = useDebouncedValue(query.trim(), 250)
  const list = useSwitcherChurches(search, true)
  const current = pageChurch()
  const others = list.churches.filter(
    (church) => church.churchId !== current?.churchId,
  )
  const signedIn = list.email !== null
  const searchable =
    list.superAdmin || query !== '' || others.length > SEARCH_PAST
  const showOthers = others.length > 0 || query !== ''
  const noChurch =
    signedIn && !current && !showOthers && !list.loading && !list.failed
  const signInShown = !list.loading && !signedIn
  const listTitle = t(
    current
      ? 'churchMenu.switchTo'
      : list.superAdmin
        ? 'churchMenu.allChurches'
        : 'churchMenu.churches',
  )

  const open = (church: SwitcherChurch) => {
    setOpeningId(church.churchId)
    setOpenFailed(false)
    goToChurch(church, samePageIn(pathname)).catch(() => {
      setOpeningId(null)
      setOpenFailed(true)
    })
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {list.loading && !current && (
        <div className="min-h-12" aria-busy="true" />
      )}
      {signInShown && (
        <ChurchMenuSignIn notice={notice} signInFor={signInFor} />
      )}
      {signInShown && current && divider}
      {current && (
        <ChurchMenuCurrent
          church={current}
          city={
            list.churches.find((church) => church.churchId === current.churchId)
              ?.city ?? null
          }
        />
      )}

      {showOthers && (
        <section
          className="flex min-h-0 flex-1 flex-col"
          aria-label={listTitle}
        >
          {(current || signInShown) && divider}
          <h3 className="px-1.5 pb-1 pt-1 text-xs font-medium text-fg-hint">
            {listTitle}
          </h3>
          {searchable && (
            <div className="relative shrink-0 pb-1">
              <Search
                strokeWidth={1.5}
                className="pointer-events-none absolute left-2.5 top-[calc(50%-2px)] h-4 w-4 -translate-y-1/2 text-fg-hint"
              />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t(
                  list.superAdmin
                    ? 'churchMenu.searchAll'
                    : 'churchMenu.search',
                )}
                aria-label={t('churchMenu.search')}
                className="h-11 w-full rounded-[10px] bg-field pl-8 pr-3 text-base text-fg placeholder:text-fg-hint focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus md:h-9 md:text-sm"
                data-testid="church-menu-search"
              />
            </div>
          )}
          <div className="min-h-0 flex-1 overflow-y-auto" role="list">
            {others.map((church) => (
              <div role="listitem" key={church.churchId}>
                <ChurchMenuRow
                  church={church}
                  opening={church.churchId === openingId}
                  onOpen={() => open(church)}
                />
              </div>
            ))}
            {query !== '' && others.length === 0 && !list.loading && (
              <p className={`${lineClass} text-fg-hint`}>
                {t('churchMenu.noMatch')}
              </p>
            )}
          </div>
        </section>
      )}

      {noChurch && (
        <p
          className={`${lineClass} text-fg-hint`}
          data-testid="church-menu-empty"
        >
          {t('churchMenu.noChurch')}
        </p>
      )}
      {(list.failed || openFailed) && (
        <p role="alert" className={`${lineClass} text-fg`}>
          {t('churchMenu.failed')}
        </p>
      )}

      {divider}
      <button
        type="button"
        onClick={onJoin}
        className={`${menuItemClass} shrink-0`}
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

      <DeviceAppearanceChoices />

      {signedIn && list.email && (
        <>
          {divider}
          <ChurchMenuAccount email={list.email} />
        </>
      )}
    </div>
  )
}
