import { useTranslation } from 'react-i18next'

import { ConfirmModal } from '~/ui/modal'
import { useKeepDataLocal } from '../hooks/useKeepDataLocal'

interface KeepLocalConfirmProps {
  isOpen: boolean
  /** A guest church: nobody owns it, so it can't be brought back. */
  isGuest: boolean
  onClose: () => void
}

/**
 * Asks before going back to this computer only, saying what stays where:
 * the data here, an owned church and its backups in the cloud.
 */
export function KeepLocalConfirm({
  isOpen,
  isGuest,
  onClose,
}: KeepLocalConfirmProps) {
  const { t } = useTranslation('settings')
  const keepLocal = useKeepDataLocal()

  return (
    <ConfirmModal
      isOpen={isOpen}
      title={t('sections.churchHubCloud.localOnly.title')}
      message={t(
        isGuest
          ? 'sections.churchHubCloud.localOnly.guestMessage'
          : 'sections.churchHubCloud.localOnly.message',
      )}
      confirmLabel={t(
        isGuest
          ? 'sections.cloudSync.on.turnOff'
          : 'sections.churchHubCloud.account.signOut',
      )}
      isLoading={keepLocal.isPending}
      onConfirm={() => keepLocal.mutate(isGuest, { onSettled: onClose })}
      onCancel={onClose}
      testId="cloud-local-confirm"
    />
  )
}
