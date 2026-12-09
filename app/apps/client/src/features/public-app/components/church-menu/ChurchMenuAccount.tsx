import { useQueryClient } from '@tanstack/react-query'
import { CircleUserRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button/Button'
import { menuIconClass, menuIconSlotClass } from './menuItemClass'
import { endWebSignIn } from '../../service/webSession'
import { startWebSignIn } from '../../service/webSignIn'
import { GoogleMark } from '../GoogleMark'

interface ChurchMenuAccountProps {
  /** The signed-in Google account; null: signed out. */
  email: string | null
  loading: boolean
  /** The last sign-in came back failed. */
  signInFailed: boolean
}

/**
 * The church menu's account, at its top: who is signed in, and signing
 * out; signed out, signing in with Google (then every church of the
 * account is here), and why.
 */
export function ChurchMenuAccount({
  email,
  loading,
  signInFailed,
}: ChurchMenuAccountProps) {
  const { t } = useTranslation('sidebar')
  const queryClient = useQueryClient()

  if (loading) return <div className="min-h-11 md:min-h-10" aria-busy="true" />

  if (email) {
    const signOut = async () => {
      await endWebSignIn()
      // Reset, not invalidated: the signed-in answer mustn't outlive the sign-out.
      await queryClient.resetQueries({ queryKey: ['church-switcher'] })
    }
    return (
      <div className="flex min-h-11 items-center gap-2.5 px-1.5 md:min-h-10">
        <span className={menuIconSlotClass}>
          <CircleUserRound strokeWidth={1.5} className={menuIconClass} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-xs text-fg-hint">
            {t('churchMenu.signedInAs')}
          </span>
          <span
            className="block truncate text-sm text-fg"
            title={email}
            data-testid="church-menu-email"
          >
            {email}
          </span>
        </span>
        <button
          type="button"
          onClick={() => void signOut()}
          className="flex min-h-11 shrink-0 items-center rounded-lg px-2 text-sm font-medium text-fg-label hover:bg-hover hover:text-fg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus md:min-h-8"
          data-testid="church-menu-sign-out"
        >
          {t('churchMenu.signOut')}
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-3 px-1.5 pb-1.5 pt-1">
      <div className="space-y-1">
        <p className="text-sm font-medium text-fg">
          {t('churchMenu.signInTitle')}
        </p>
        <p className="text-xs text-fg-hint">{t('churchMenu.signInHint')}</p>
      </div>
      <Button
        variant="outline"
        className="h-11 w-full md:h-9"
        onClick={() => startWebSignIn(null)}
        data-testid="church-menu-sign-in"
      >
        <GoogleMark className="h-4 w-4" />
        {t('churchMenu.signIn')}
      </Button>
      {signInFailed && (
        <p role="alert" className="text-sm font-medium text-fg">
          {t('churchMenu.signInFailed')}
        </p>
      )}
    </div>
  )
}
