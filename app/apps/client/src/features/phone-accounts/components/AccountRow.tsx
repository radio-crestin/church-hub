import { ChevronRight, LogOut } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { PhoneAccount } from '../types'
import { accountLabels } from '../utils/accountLabels'

interface AccountRowProps {
  account: PhoneAccount
  /** The account the phone is connecting to: not picked again. */
  connecting: boolean
  onPick: () => void
  onSignOut: () => void
}

/** One remembered account: who, where and how it signed in; Sign out at its end. */
export function AccountRow({
  account,
  connecting,
  onPick,
  onSignOut,
}: AccountRowProps) {
  const { t } = useTranslation('settings')
  const { title, place } = accountLabels(account)
  const way = t(
    account.joined
      ? 'sections.apiUrl.accounts.viaInvite'
      : 'sections.apiUrl.accounts.viaCode',
  )
  const initials = title.slice(0, 1).toUpperCase()

  return (
    <li
      className="flex items-center"
      data-testid="phone-account-row"
      data-current={connecting}
    >
      <button
        type="button"
        onClick={onPick}
        disabled={connecting}
        aria-current={connecting || undefined}
        className="flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2 pl-3 pr-1 text-left transition-colors enabled:hover:bg-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus"
      >
        <span
          aria-hidden="true"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-field text-sm font-medium text-fg-label"
        >
          {initials}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-fg">
            {title}
          </span>
          <span className="block truncate text-xs text-fg-hint">
            {[place, way].filter(Boolean).join(' · ')}
          </span>
        </span>
        {connecting ? (
          <span className="shrink-0 text-xs text-fg-hint">
            {t('sections.apiUrl.accounts.connecting')}
          </span>
        ) : (
          <ChevronRight
            aria-hidden="true"
            strokeWidth={1.5}
            className="h-4 w-4 shrink-0 text-fg-label"
          />
        )}
      </button>
      <button
        type="button"
        onClick={onSignOut}
        aria-label={t('sections.apiUrl.accounts.signOut', { name: title })}
        data-testid="phone-account-sign-out"
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-fg-label transition-colors hover:bg-danger-tint hover:text-danger focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus"
      >
        <LogOut strokeWidth={1.5} className="h-4 w-4" />
      </button>
    </li>
  )
}
