import { LogOut } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/** The way out of the web app's kept sign-in. */
export function SignOutButton({ onSignOut }: { onSignOut: () => void }) {
  const { t } = useTranslation('publicApp')
  return (
    <button
      type="button"
      onClick={onSignOut}
      className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-fg-label hover:bg-hover hover:text-fg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus md:min-h-8"
      data-testid="web-sign-out"
    >
      <LogOut strokeWidth={1.5} className="h-4 w-4" />
      {t('login.signOut')}
    </button>
  )
}
