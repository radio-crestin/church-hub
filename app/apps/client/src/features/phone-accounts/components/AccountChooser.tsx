import { Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { AccountRow } from './AccountRow'
import type { PhoneAccounts } from '../hooks/usePhoneAccounts'

/**
 * The accounts this phone signed into, the latest first: one tap opens
 * one (no new sign-in), its end signs out of it alone; then "Add another
 * account". On the start screen and while connecting (usePhoneAccounts).
 */
export function AccountChooser({
  accounts,
  currentId,
  pick,
  signOut,
  add,
}: PhoneAccounts) {
  const { t } = useTranslation('settings')

  return (
    <ul
      data-testid="phone-accounts"
      className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-panel"
    >
      {accounts.map((account) => (
        <AccountRow
          key={account.id}
          account={account}
          connecting={account.id === currentId}
          onPick={() => pick(account)}
          onSignOut={() => signOut(account)}
        />
      ))}
      <li>
        <button
          type="button"
          onClick={add}
          data-testid="phone-account-add"
          className="flex min-h-12 w-full items-center gap-3 px-3 text-left text-sm font-medium text-fg transition-colors hover:bg-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus"
        >
          <span
            aria-hidden="true"
            className="flex h-8 w-8 shrink-0 items-center justify-center"
          >
            <Plus strokeWidth={1.5} className="h-4 w-4 text-fg-label" />
          </span>
          {t('sections.apiUrl.accounts.add')}
        </button>
      </li>
    </ul>
  )
}
