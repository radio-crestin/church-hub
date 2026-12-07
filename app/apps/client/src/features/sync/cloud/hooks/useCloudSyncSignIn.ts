import { useCallback } from 'react'

import { useOwnerSignIn } from './useOwnerSignIn'
import { useSyncStatus } from '../../hooks/useSyncStatus'
import type { OwnerSignInIntent } from '../service'

/**
 * The sync status, and the Google sign-in for one of the owner's intents,
 * done once the status shows what it was for: sync on (connect), the church
 * owned (claim), or the owner signed in (manage, curate).
 */
export function useCloudSyncSignIn() {
  const { data: status, isLoading } = useSyncStatus()

  const isDone = useCallback(
    (intent: OwnerSignInIntent) => {
      if (!status?.ownerSession) return false
      if (intent === 'connect') return status.cloud !== null
      if (intent === 'claim') return Boolean(status.cloud?.ownerEmail)
      return true
    },
    [status],
  )

  return { status, isLoading, ...useOwnerSignIn(isDone) }
}
