import { useQueryClient } from '@tanstack/react-query'
import { LogIn, LogOut } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { accountMenuIcon, accountMenuItem } from './accountMenuItem'
import { useSwitcherChurches } from '../hooks/useSwitcherChurches'
import { endWebSignIn } from '../service/webSession'
import { LOGIN_PATH } from '../service/webSignIn'

/**
 * The web app's Google sign-in, in the account menu: signed out, a way to
 * sign in (and see every church of the account in the church switcher);
 * signed in, a way to sign out.
 */
export function WebAccountItem() {
  const { t } = useTranslation('users')
  const queryClient = useQueryClient()
  const account = useSwitcherChurches('', true)

  if (account.loading) return <div className="min-h-11 md:min-h-8" />

  if (account.email) {
    const label = t('webAccount.signOut', { email: account.email })
    const signOut = async () => {
      await endWebSignIn()
      // Reset, not invalidated: the signed-in answer mustn't outlive the sign-out.
      await queryClient.resetQueries({ queryKey: ['church-switcher'] })
    }
    return (
      <button
        type="button"
        onClick={() => void signOut()}
        className={accountMenuItem}
        title={label}
        data-testid="account-menu-sign-out"
      >
        <LogOut strokeWidth={1.5} className={accountMenuIcon} />
        <span className="truncate">{label}</span>
      </button>
    )
  }

  return (
    <a
      href={LOGIN_PATH}
      className={accountMenuItem}
      data-testid="account-menu-sign-in"
    >
      <LogIn strokeWidth={1.5} className={accountMenuIcon} />
      <span className="truncate">{t('webAccount.signIn')}</span>
    </a>
  )
}
