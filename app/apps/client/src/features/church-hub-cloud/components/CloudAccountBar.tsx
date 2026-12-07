import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CircleUserRound, LogOut } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { cloudBackupQueryKey } from '~/features/backup'
import { signOutOfChurchHubCloud } from '~/features/sync'
import { Button } from '~/ui/button'
import { ConfirmModal } from '~/ui/modal'
import { useToast } from '~/ui/toast'

/**
 * The Google account this PC is signed in to Church Hub Cloud with, and
 * the one sign-out: cloud backup, the owner, and cloud sync of the church
 * that account owns. The church and the backups stay in the cloud.
 */
export function CloudAccountBar({ email }: { email: string }) {
  const { t } = useTranslation('settings')
  const { showToast } = useToast()
  const queryClient = useQueryClient()
  const [confirming, setConfirming] = useState(false)
  const signOut = useMutation({
    mutationFn: signOutOfChurchHubCloud,
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['sync'] })
      queryClient.invalidateQueries({ queryKey: cloudBackupQueryKey })
    },
  })

  const confirm = () =>
    signOut.mutate(undefined, {
      onSuccess: () =>
        showToast(t('sections.churchHubCloud.account.signedOut'), 'success'),
      onError: () =>
        showToast(t('sections.churchHubCloud.account.signOutFailed'), 'error'),
      onSettled: () => setConfirming(false),
    })

  return (
    <div
      className="flex flex-col items-start gap-3 rounded-xl border border-line p-4 sm:flex-row sm:items-center sm:justify-between"
      data-testid="cloud-account"
    >
      <div className="flex min-w-0 items-center gap-3">
        <CircleUserRound
          strokeWidth={1.5}
          className="h-5 w-5 shrink-0 text-fg-label"
        />
        <div className="min-w-0">
          <p className="text-xs text-fg-hint">
            {t('sections.churchHubCloud.account.signedInWith')}
          </p>
          <p
            className="break-all text-sm font-medium text-fg"
            data-testid="cloud-account-email"
          >
            {email}
          </p>
        </div>
      </div>
      <Button
        size="sm"
        variant="outline"
        className="shrink-0 whitespace-nowrap max-md:min-h-11"
        disabled={signOut.isPending}
        onClick={() => setConfirming(true)}
        data-testid="cloud-sign-out"
      >
        <LogOut strokeWidth={1.5} className="h-4 w-4" />
        {t('sections.churchHubCloud.account.signOut')}
      </Button>

      <ConfirmModal
        isOpen={confirming}
        title={t('sections.churchHubCloud.account.signOutTitle')}
        message={t('sections.churchHubCloud.account.signOutMessage')}
        confirmLabel={t('sections.churchHubCloud.account.signOut')}
        isLoading={signOut.isPending}
        onConfirm={confirm}
        onCancel={() => setConfirming(false)}
        testId="cloud-sign-out-confirm"
      />
    </div>
  )
}
