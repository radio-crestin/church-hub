import { useQueryClient } from '@tanstack/react-query'
import { LogIn, LogOut } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { endWebSignIn } from '~/features/public-app/service/webSession'
import { startWebSignIn } from '~/features/public-app/service/webSignIn'
import { Button } from '~/ui/button'
import { webAccountQueryKey } from '../hooks/useWebAccount'

/**
 * The web app's own sign-in: signing out of the kept Google sign-in (the
 * church stays open on this device), or signing in with Google (back in
 * the app, its church menu lists the account's churches).
 */
export function WebAccountAction({ signedIn }: { signedIn: boolean }) {
  const { t } = useTranslation('settings')
  const queryClient = useQueryClient()

  if (!signedIn) {
    return (
      <Button
        size="sm"
        variant="ghost"
        className="max-md:min-h-11"
        onClick={() => startWebSignIn(null)}
        data-testid="cloud-details-sign-in"
      >
        <LogIn strokeWidth={1.5} className="h-4 w-4" />
        {t('sections.cloudDetails.signIn')}
      </Button>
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
