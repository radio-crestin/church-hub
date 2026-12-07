import { LogOut } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/** Who is signed in on the web app, and the way out. */
export function AccountBar({
  email,
  onSignOut,
}: {
  email: string
  onSignOut: () => void
}) {
  const { t } = useTranslation('publicApp')
  return (
    <div className="flex min-w-0 items-center gap-2">
      <span
        className="truncate text-xs text-fg-hint"
        title={email}
        data-testid="web-signed-in-as"
      >
        {t('login.signedInAs', { email })}
      </span>
      <button
        type="button"
        onClick={onSignOut}
        className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-fg-label hover:bg-hover hover:text-fg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus md:min-h-8"
        data-testid="web-sign-out"
      >
        <LogOut strokeWidth={1.5} className="h-3.5 w-3.5" />
        {t('login.signOut')}
      </button>
    </div>
  )
}
