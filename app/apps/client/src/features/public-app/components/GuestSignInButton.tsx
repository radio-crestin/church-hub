import { useTranslation } from 'react-i18next'

import { getAppRuntime } from '~/features/app-runtime'
import { GoogleMark } from './GoogleMark'
import { useSwitcherChurches } from '../hooks/useSwitcherChurches'
import { startWebSignIn } from '../service/webSignIn'

/**
 * Under a guest's user row (a web app with no church): "Sign in with
 * Google", shaped like the row above it so it reads as part of the
 * sidebar (as tall: 52px beside a name and role, 48px on a phone or
 * collapsed). Gone once this browser is signed in. Collapsed: the G alone.
 */
export function GuestSignInButton({ isCollapsed }: { isCollapsed: boolean }) {
  const { t } = useTranslation('users')
  const isGuest = getAppRuntime() === 'guest'
  const account = useSwitcherChurches('', isGuest)
  if (!isGuest || account.loading || account.email) return null

  const label = t('webAccount.signIn')
  return (
    <button
      type="button"
      onClick={() => startWebSignIn(null)}
      title={isCollapsed ? label : undefined}
      aria-label={isCollapsed ? label : undefined}
      className={`mt-1 flex h-12 w-full items-center gap-3 rounded-lg border border-line-strong bg-panel px-3 text-sm font-medium text-fg transition-colors hover:bg-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus md:px-2 ${isCollapsed ? 'md:justify-center' : 'md:h-13'}`}
      data-testid="guest-sign-in"
    >
      {/* As wide as the user's avatar, so the label lines up with the name. */}
      <span className="flex h-8 w-8 shrink-0 items-center justify-center">
        <GoogleMark className="h-[18px] w-[18px]" />
      </span>
      <span className={`truncate ${isCollapsed ? 'md:hidden' : ''}`}>
        {label}
      </span>
    </button>
  )
}
