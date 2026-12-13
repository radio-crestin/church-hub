import { type ReactNode, useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { isMobile } from '~/config'
import {
  getLocalUsers,
  LOGGED_OUT_FLAG,
  login,
  PairingRequiredError,
} from '~/features/users/service'
import type { LocalUser } from '~/features/users/types'
import { usePermissions } from '~/provider/permissions-provider'
import { Button } from '~/ui/button'
import { LoginScreen } from './LoginScreen'

/** A wait of the app's own: the loading page stays over it (hideLoadingScreen). */
function FullScreenSpinner() {
  return (
    <div
      className="flex min-h-screen items-center justify-center bg-app"
      data-app-pending
    >
      <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-fg-label" />
    </div>
  )
}

function ConnectionLost({ onRetry }: { onRetry?: () => void }) {
  const { t } = useTranslation('common')
  const { refresh } = usePermissions()
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-app p-8 text-center">
      <h1 className="text-base font-semibold text-fg">
        {t('errors.connectionLostTitle')}
      </h1>
      <p className="max-w-md text-sm text-fg-label">
        {t('errors.connectionLost')}
      </p>
      <Button onClick={() => (onRetry ? onRetry() : refresh())}>
        {t('buttons.retry')}
      </Button>
    </div>
  )
}

/**
 * Gates the app behind a local login. The persisted `user_auth` cookie acts as
 * an auto-login token — as long as it's valid, the operator is signed back in
 * as the LAST USER on the next launch and the app opens directly. The picker
 * only shows when there is no valid session.
 *
 * Behaviour:
 *  - Persisted session → render the app (last user auto-signed-in).
 *  - No session + a single passwordless account (fresh install) → silent login.
 *  - No session + anything else → account picker.
 *
 * On mobile the existing token/connection flow (MobileConnectionGuard) handles
 * auth, so this gate steps aside.
 */
export function LoginGate({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading, isConnectionError, refresh } =
    usePermissions()
  const [users, setUsers] = useState<LocalUser[] | null>(null)
  const [listError, setListError] = useState(false)
  const [autoLoginTried, setAutoLoginTried] = useState(false)
  const [autoLoggingIn, setAutoLoggingIn] = useState(false)
  // Set when a deliberate logout is detected (LOGGED_OUT_FLAG), so we show the
  // picker instead of instantly auto-signing a sole passwordless account back
  // in. Checked at runtime in the auto-login effect (logout refreshes the
  // context rather than reloading, so a mount-time read would miss it).
  const [skipSoleAutoLogin, setSkipSoleAutoLogin] = useState(false)
  // The sole account's auto-login from another device opened a pairing: the
  // login screen asks for its code straight away.
  const [pendingPairing, setPendingPairing] = useState<{
    user: LocalUser
    pairingId: string
  } | null>(null)

  // Only fetch the user list when we actually need it (picker or sole
  // auto-login). When a session is already valid we skip straight to the app.
  const needsList =
    !isMobile() && !isLoading && !isConnectionError && !isAuthenticated

  useEffect(() => {
    if (!needsList || users !== null) return
    let cancelled = false
    getLocalUsers()
      .then((list) => {
        if (!cancelled) setUsers(list)
      })
      .catch(() => {
        // Surface the failure instead of rendering an empty account picker.
        if (!cancelled) setListError(true)
      })
    return () => {
      cancelled = true
    }
  }, [needsList, users])

  // A single passwordless account requires no choice — unless the user just
  // logged out on purpose, in which case we show the picker so they stay out.
  // The accounts every install starts with (Public, Worship Team) are no
  // choice on the PC.
  const choices = users?.filter((user) => !user.isDefaultAccount)
  const soleChoice =
    choices?.length === 1 && !choices[0].hasPassword ? choices[0] : null
  const soleAutoLogin = !!soleChoice && !skipSoleAutoLogin

  // Auto-login that single passwordless account (fresh install).
  useEffect(() => {
    if (!needsList || !soleChoice || autoLoginTried) return
    if (soleAutoLogin) {
      // A deliberate logout suppresses this one auto-login so the user stays out.
      try {
        if (sessionStorage.getItem(LOGGED_OUT_FLAG) === '1') {
          sessionStorage.removeItem(LOGGED_OUT_FLAG)
          setSkipSoleAutoLogin(true)
          return
        }
      } catch {
        // sessionStorage unavailable — fall through to normal auto-login.
      }
      setAutoLoginTried(true)
      setAutoLoggingIn(true)
      const user = soleChoice
      login(user.id)
        .then(() => refresh())
        // Refused, or from another device, where it needs a pairing code:
        // show the login screen instead of spinning forever.
        .catch((err) => {
          if (err instanceof PairingRequiredError) {
            setPendingPairing({ user, pairingId: err.pairingId })
          }
          setSkipSoleAutoLogin(true)
        })
        .finally(() => setAutoLoggingIn(false))
    }
  }, [needsList, soleChoice, autoLoginTried, soleAutoLogin, refresh])

  // LoginScreen already called `login()`, which set the session cookie via its
  // fetch response (it round-trips cross-site in the desktop webview). A pure
  // context `refresh()` re-reads /api/auth/me and renders the app as the chosen
  // user — no page navigation/reload, which is unreliable in the packaged
  // desktop webview (app on `tauri.localhost`, sidecar on `localhost`).
  const handleSelected = useCallback(() => {
    void refresh()
  }, [refresh])

  if (isMobile()) return <>{children}</>
  if (isLoading) return <FullScreenSpinner />
  if (isConnectionError) return <ConnectionLost />
  if (listError)
    return (
      <ConnectionLost
        onRetry={() => {
          setListError(false)
          setUsers(null) // re-triggers the user-list fetch
          refresh()
        }}
      />
    )
  // Persisted session = auto-login as the last user. No picker.
  if (isAuthenticated) return <>{children}</>
  if (users === null || autoLoggingIn) return <FullScreenSpinner />
  if (soleAutoLogin) return <FullScreenSpinner />

  return (
    <LoginScreen
      users={users}
      onLoggedIn={handleSelected}
      initialPairing={pendingPairing}
    />
  )
}
