import { UserX } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { DeletionFailedNotice } from '~/features/public-app/components/DeletionFailedNotice'
import {
  type DeletionFailure,
  startAccountDeletion,
} from '~/features/public-app/service/accountDeletion'
import { SettingsSection } from '~/features/settings'
import { Button } from '~/ui/button/Button'
import { ConfirmModal } from '~/ui/modal'
import type { WebAccount } from '../hooks/useWebAccount'

interface DeleteAccountSectionProps {
  account: WebAccount
  /** Why the last attempt didn't delete the account, when it came back here. */
  failure: DeletionFailure | null
}

/**
 * Settings › Church Hub Cloud on the web app, signed in, at the bottom:
 * deleting the Church Hub account, rare and not undone, after a
 * confirmation that names the churches it owns (they stay, without an
 * owner); the account's provider then signs it in again to confirm
 * (startAccountDeletion). Back here when that fails, saying why.
 */
export function DeleteAccountSection({
  account,
  failure: lastFailure,
}: DeleteAccountSectionProps) {
  const { t } = useTranslation('settings')
  const [confirming, setConfirming] = useState(false)
  const [starting, setStarting] = useState(false)
  const [failure, setFailure] = useState(lastFailure)
  const owned = account.churches.filter((church) => church.isOwner).length
  const message = [
    t('sections.churchHubCloud.deleteAccount.confirmMessage'),
    owned > 0 &&
      t('sections.churchHubCloud.deleteAccount.confirmOwner', { count: owned }),
  ]
    .filter(Boolean)
    .join(' ')

  const confirm = () => {
    setStarting(true)
    setFailure(null)
    startAccountDeletion(
      account.email,
      account.churches.map((church) => church.churchId),
    ).catch(() => {
      setStarting(false)
      setConfirming(false)
      setFailure({ error: 'failed', email: account.email })
    })
  }

  return (
    <SettingsSection
      title={t('sections.churchHubCloud.deleteAccount.title')}
      description={t('sections.churchHubCloud.deleteAccount.description', {
        email: account.email,
      })}
      testId="delete-account-section"
    >
      <Button
        variant="outline"
        className="max-md:min-h-11"
        onClick={() => setConfirming(true)}
        data-testid="delete-account"
      >
        <UserX strokeWidth={1.5} className="h-4 w-4" />
        {t('sections.churchHubCloud.deleteAccount.button')}
      </Button>
      {failure && (
        <div className="mt-3">
          <DeletionFailedNotice failure={failure} />
        </div>
      )}
      <ConfirmModal
        isOpen={confirming}
        title={t('sections.churchHubCloud.deleteAccount.confirmTitle')}
        message={message}
        confirmLabel={t('sections.churchHubCloud.deleteAccount.button')}
        cancelLabel={t('sections.churchHubCloud.deleteAccount.cancel')}
        variant="danger"
        isLoading={starting}
        testId="delete-account-confirm"
        onConfirm={confirm}
        onCancel={() => setConfirming(false)}
      />
    </SettingsSection>
  )
}
