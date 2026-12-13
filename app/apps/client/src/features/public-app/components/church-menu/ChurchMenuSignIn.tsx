import { useTranslation } from 'react-i18next'

import type { ChurchMenuRequest } from '../../service/churchMenuRequest'
import { SignInButtons } from '../sign-in/SignInButtons'

export type SignInFor = Extract<ChurchMenuRequest, { kind: 'signInFor' }>

interface ChurchMenuSignInProps {
  /** The last sign-in came back failed. */
  failed: boolean
  /** A church's page someone shared, to sign in for: back on it after the sign-in. */
  signInFor: SignInFor | null
}

/**
 * The church menu signed out: signing in with Apple or Google (then every
 * church of the account is here), and why; for a shared page, which church it is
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
      <SignInButtons start={signInFor?.target} testId="church-menu-sign-in" />
      {failed && (
        <p role="alert" className="text-sm font-medium text-fg">
          {t('churchMenu.signInFailed')}
        </p>
      )}
    </div>
  )
}
