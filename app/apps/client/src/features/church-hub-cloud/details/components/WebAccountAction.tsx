import { useQueryClient } from '@tanstack/react-query'
import { LogIn, LogOut } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { endWebSignIn } from '~/features/public-app/service/webSession'
import { Button } from '~/ui/button'
import { webAccountQueryKey } from '../hooks/useWebAccount'

/**
 * The web app's own sign-in: signing out of the kept Google sign-in (the
 * church stays open on this device), or signing in at /login.
 */
export function WebAccountAction({ signedIn }: { signedIn: boolean }) {
  const { t } = useTranslation('settings')
  const queryClient = useQueryClient()

  if (!signedIn) {
    return (
      <a
        href={`${import.meta.env.BASE_URL}login`}
        className="inline-flex h-8 items-center gap-2 rounded-lg px-3 text-sm font-medium text-fg-label transition-colors hover:bg-hover hover:text-fg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:min-h-11"
        data-testid="cloud-details-sign-in"
      >
        <LogIn strokeWidth={1.5} className="h-4 w-4" />
        {t('sections.cloudDetails.signIn')}
      </a>
    )
  }

  const signOut = () =>
    endWebSignIn()
      .catch(() => undefined)
      .finally(() => queryClient.setQueryData(webAccountQueryKey, null))

  return (
    <Button
      size="sm"
      variant="ghost"
      className="max-md:min-h-11"
      onClick={signOut}
      data-testid="cloud-details-sign-out"
    >
      <LogOut strokeWidth={1.5} className="h-4 w-4" />
      {t('sections.churchHubCloud.account.signOut')}
    </Button>
  )
}
