import { type ReactNode, useEffect } from 'react'

import { isMobile } from '~/config'
import {
  ConnectingActions,
  rememberPhoneAccount,
} from '~/features/phone-accounts'
import { usePermissions } from '~/provider/permissions-provider'
import { ApiUrlSetup } from './ApiUrlSetup'

interface MobileConnectionGuardProps {
  children: ReactNode
}

/**
 * Guards the app on mobile devices - shows API URL setup when:
 * - Connection to server fails
 * - User is not authenticated (access denied)
 *
 * This allows users to reconfigure the server URL and token when they can't connect.
 */
export function MobileConnectionGuard({
  children,
}: MobileConnectionGuardProps) {
  const { isLoading, isConnectionError, isAuthenticated, userName } =
    usePermissions()

  // The phone's account chooser names it after its user.
  useEffect(() => {
    if (isMobile() && userName) rememberPhoneAccount({ userName })
  }, [userName])

  // Only apply this guard on mobile
  if (!isMobile()) {
    return <>{children}</>
  }

  // Wait for initial auth check, with the ways out of it
  if (isLoading) {
    return (
      <div
        data-app-pending
        className="min-h-dvh flex items-center justify-center bg-app px-4"
      >
        <div className="flex w-full max-w-sm flex-col items-center gap-6">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-fg-label" />
          <div className="w-full">
            <ConnectingActions />
          </div>
        </div>
      </div>
    )
  }

  // Show API URL setup when connection fails or user is not authenticated
  if (isConnectionError || !isAuthenticated) {
    return (
      // The new address is saved: the app starts over on it.
      <ApiUrlSetup onComplete={() => window.location.reload()} />
    )
  }

  return <>{children}</>
}
