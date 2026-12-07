import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useState } from 'react'

import { ensureBackendAnswers } from '~/features/backend-status'
import { cloudBackupQueryKey } from '~/features/backup'
import type { ChurchProfileInput } from '~/features/church-profile/service/churchProfile'
import { openAuthUrl } from '~/features/livestream/utils'
import { syncStatusQueryKey } from '../../hooks/useSyncStatus'
import { type OwnerSignInIntent, startOwnerSignIn } from '../service'

/** How often the status is read while the browser sign-in is open. */
const POLL_MS = 1500
/** The sign-in is given up on after this long. */
const SIGN_IN_TIMEOUT_MS = 3 * 60 * 1000

/**
 * The Church Hub Cloud sign-in: opens the Google sign-in in the browser and
 * watches the sync status until what it was for has happened (`isDone`,
 * from the latest status). Returns the intent being signed in for while
 * waiting, else null.
 */
export function useOwnerSignIn(isDone: (intent: OwnerSignInIntent) => boolean) {
  const queryClient = useQueryClient()
  const [waitingFor, setWaitingFor] = useState<OwnerSignInIntent | null>(null)
  const [error, setError] = useState<string | null>(null)
  const done = waitingFor !== null && isDone(waitingFor)

  useEffect(() => {
    if (!waitingFor) return
    if (done) {
      setWaitingFor(null)
      // The same sign-in signs in to cloud backup too (Church Hub Cloud).
      queryClient.invalidateQueries({ queryKey: cloudBackupQueryKey })
      return
    }
    const poll = setInterval(
      () => queryClient.invalidateQueries({ queryKey: syncStatusQueryKey }),
      POLL_MS,
    )
    const giveUp = setTimeout(() => setWaitingFor(null), SIGN_IN_TIMEOUT_MS)
    return () => {
      clearInterval(poll)
      clearTimeout(giveUp)
    }
  }, [waitingFor, done, queryClient])

  const signIn = useCallback(
    async (intent: OwnerSignInIntent, profile?: ChurchProfileInput) => {
      setError(null)
      try {
        await ensureBackendAnswers('sync')
        const { authUrl } = await startOwnerSignIn(intent, profile)
        setWaitingFor(intent)
        await openAuthUrl(authUrl, { popupName: 'church-hub-owner' })
      } catch (failure) {
        setWaitingFor(null)
        setError(failure instanceof Error ? failure.message : 'sign_in_failed')
      }
    },
    [],
  )

  return { signIn, waitingFor, error }
}
