import { useQueryClient } from '@tanstack/react-query'
import { LogIn, LogOut, Plus, Search } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useDebouncedValue } from '~/hooks/useDebouncedValue'
import { ChurchSwitcherRow } from './ChurchSwitcherRow'
import { useSwitcherChurches } from '../../hooks/useSwitcherChurches'
import { goToChurch } from '../../service/goToChurch'
import { endWebSignIn } from '../../service/webSession'
import { ADD_CHURCH_PATH, LOGIN_PATH } from '../../service/webSignIn'

const footerItem =
  'flex min-h-11 w-full items-center gap-2 rounded-lg px-1.5 text-sm font-medium text-fg hover:bg-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus md:min-h-9'

/**
 * The church switcher's panel: the account's churches (a super admin
 * searches every church) and the ones this browser keeps, one tap to go
 * to another; starting or joining one more; signing out of the web app.
 */
export function ChurchSwitcherPanel({
  currentId,
}: {
  currentId: string | null
}) {
  const { t } = useTranslation('sidebar')
  const queryClient = useQueryClient()
  const [query, setQuery] = useState('')
  const [openingId, setOpeningId] = useState<string | null>(null)
  const [openFailed, setOpenFailed] = useState(false)
  const { debouncedValue: search } = useDebouncedValue(query.trim(), 250)
  const list = useSwitcherChurches(search, true)

  const open = (churchId: string, name: string) => {
    setOpeningId(churchId)
    setOpenFailed(false)
    goToChurch({ churchId, name }).catch(() => {
      setOpeningId(null)
      setOpenFailed(true)
    })
  }

  const signOut = async () => {
    await endWebSignIn()
    await queryClient.invalidateQueries({ queryKey: ['church-switcher'] })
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
              onOpen={() => open(church.churchId, church.name)}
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

      <div className="-mx-0 mt-1 border-t border-line px-1 pt-1">
        {!list.signedIn && !list.loading && (
          <a
            href={LOGIN_PATH}
            className={footerItem}
            data-testid="church-switcher-sign-in"
          >
            <LogIn strokeWidth={1.5} className="h-4 w-4 text-fg-label" />
            {t('churchSwitcher.signIn')}
          </a>
        )}
        <a
          href={ADD_CHURCH_PATH}
          className={footerItem}
          data-testid="church-switcher-add"
        >
          <Plus strokeWidth={1.5} className="h-4 w-4 text-fg-label" />
          {t('churchSwitcher.add')}
        </a>
        {list.email && (
          <button
            type="button"
            onClick={() => void signOut()}
            className={footerItem}
            data-testid="church-switcher-sign-out"
          >
            <LogOut
              strokeWidth={1.5}
              className="h-4 w-4 shrink-0 text-fg-label"
            />
            <span className="truncate">
              {t('churchSwitcher.signOut', { email: list.email })}
            </span>
          </button>
        )}
      </div>
    </div>
  )
}
