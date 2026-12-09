import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button/Button'
import type { ChurchMenuRequest } from '../../service/churchMenuRequest'
import { startWebSignIn } from '../../service/webSignIn'
import { GoogleMark } from '../GoogleMark'

export type SignInFor = Extract<ChurchMenuRequest, { kind: 'signInFor' }>

interface ChurchMenuSignInProps {
  /** The last sign-in came back failed. */
  failed: boolean
  /** A church's page someone shared, to sign in for: back on it after Google. */
  signInFor: SignInFor | null
}

/**
 * The church menu signed out: signing in with Google (then every church
 * of the account is here), and why; for a shared page, which church it is
 * and that only its people see it.
 */
export function ChurchMenuSignIn({ failed, signInFor }: ChurchMenuSignInProps) {
  const { t } = useTranslation('sidebar')
  const church = signInFor?.church
  return (
    <div
      className="space-y-3 px-1.5 pb-1.5 pt-1"
      data-testid="church-menu-sign-in-block"
    >
      <div className="space-y-1">
        <p className="text-sm font-medium text-fg">
          {church
            ? t('churchMenu.signInFor', { church })
            : t('churchMenu.signInTitle')}
        </p>
        <p className="text-xs text-fg-hint">
          {church
            ? t('churchMenu.signInForHint', { church })
            : t('churchMenu.signInHint')}
        </p>
      </div>
      <Button
        variant="outline"
        className="h-11 w-full md:h-9"
        onClick={() => startWebSignIn(signInFor?.target ?? {})}
        data-testid="church-menu-sign-in"
      >
        <GoogleMark className="h-4 w-4" />
        {t('churchMenu.signIn')}
      </Button>
      {failed && (
        <p role="alert" className="text-sm font-medium text-fg">
          {t('churchMenu.signInFailed')}
        </p>
      )}
    </div>
  )
}
