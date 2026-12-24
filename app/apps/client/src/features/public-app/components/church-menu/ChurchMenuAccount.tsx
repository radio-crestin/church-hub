import { useQueryClient } from '@tanstack/react-query'
import { LogOut } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import {
  menuIconClass,
  menuIconSlotClass,
  menuItemClass,
} from './menuItemClass'
import { endWebSignIn } from '../../service/webSession'

/**
 * The church menu's foot, signed in: the account, once, as quiet
 * context (whole, wrapping), and Sign out.
 */
export function ChurchMenuAccount({ email }: { email: string }) {
  const { t } = useTranslation('sidebar')
  const queryClient = useQueryClient()

  const signOut = async () => {
    await endWebSignIn()
    // Reset, not invalidated: the signed-in answer mustn't outlive the sign-out.
    await queryClient.resetQueries({ queryKey: ['church-switcher'] })
  }

  return (
    <div>
      <p
        className="break-all py-1 pl-12 pr-1.5 text-xs text-fg-hint"
        data-tooltip={t('churchMenu.signedInAs')}
        data-testid="church-menu-email"
      >
        {email}
      </p>
      <button
        type="button"
        onClick={() => void signOut()}
        className={menuItemClass}
        data-testid="church-menu-sign-out"
      >
        <span className={menuIconSlotClass}>
          <LogOut strokeWidth={1.5} className={menuIconClass} />
        </span>
        <span className="truncate">{t('churchMenu.signOut')}</span>
      </button>
    </div>
  )
}
