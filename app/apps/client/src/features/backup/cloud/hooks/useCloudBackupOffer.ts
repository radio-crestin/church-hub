import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { useCloudBackupStatus } from './useCloudBackupQueries'

/**
 * Whether to offer the cloud backups (CloudBackupOffer): this computer can
 * have them and isn't signed in to them; `isPending` until that is known. A
 * sign-in while they are offered is confirmed, and `onSignedIn` called.
 */
export function useCloudBackupOffer(enabled: boolean, onSignedIn: () => void) {
  const { t } = useTranslation('settings')
  const { showToast } = useToast()
  const { data: status, isLoading } = useCloudBackupStatus(enabled)
  const isOffered = enabled && status?.available === true && !status.signedIn
  const isSignedIn = status?.signedIn === true
  const wasOffered = useRef(false)

  useEffect(() => {
    if (isOffered) wasOffered.current = true
    if (!isSignedIn || !wasOffered.current) return
    wasOffered.current = false
    showToast(t('sections.backup.cloud.on'), 'success')
    onSignedIn()
  }, [isOffered, isSignedIn, onSignedIn, showToast, t])

  return { isOffered, isPending: isLoading }
}
