import { useTranslation } from 'react-i18next'

import type { ChurchMenuRequest } from '../../service/churchMenuRequest'
import { SignInButtons } from '../sign-in/SignInButtons'

export type SignInFor = Extract<ChurchMenuRequest, { kind: 'signInFor' }>

/** What the sign-in says first: the last one failed, or the account was deleted (Apple's access ended, or not confirmed). */
export type SignInNotice =
  | 'signInFailed'
  | 'accountDeleted'
  | 'accountDeletedAppleKept'

/** The notice a request to open the menu brings, if any. */
export function signInNoticeOf(
  request: ChurchMenuRequest | null,
): SignInNotice | null {
  if (request?.kind === 'failed') return 'signInFailed'
  if (request?.kind !== 'deleted') return null
  return request.appleRevokeFailed
    ? 'accountDeletedAppleKept'
    : 'accountDeleted'
}

interface ChurchMenuSignInProps {
  notice: SignInNotice | null
  /** A church's page someone shared, to sign in for: back on it after the sign-in. */
  signInFor: SignInFor | null
}

/**
 * The church menu signed out: signing in with Apple or Google (then every
 * church of the account is here), and why; for a shared page, which church it is
 * and that only its people see it.
 */
export function ChurchMenuSignIn({ notice, signInFor }: ChurchMenuSignInProps) {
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
      {notice && (
        <p
          role={notice === 'signInFailed' ? 'alert' : 'status'}
          className="text-sm font-medium text-fg"
          data-testid="church-menu-notice"
        >
          {t(`churchMenu.${notice}`)}
        </p>
      )}
    </div>
  )
}
