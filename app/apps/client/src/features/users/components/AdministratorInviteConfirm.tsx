import { useTranslation } from 'react-i18next'

import { ConfirmModal } from '~/ui/modal/ConfirmModal'

interface AdministratorInviteConfirmProps {
  /** The administrator account the link or QR code signs in as. */
  name: string
  onConfirm: () => void
  onCancel: () => void
}

/**
 * Asked before a link or QR code that signs someone in as an administrator
 * is shown: whoever gets it controls everything.
 */
export function AdministratorInviteConfirm({
  name,
  onConfirm,
  onCancel,
}: AdministratorInviteConfirmProps) {
  const { t } = useTranslation('settings')
  return (
    <ConfirmModal
      isOpen
      variant="danger"
      title={t('sections.users.modals.administratorInvite.title')}
      message={t('sections.users.modals.administratorInvite.message', {
        name,
      })}
      confirmLabel={t('sections.users.modals.administratorInvite.confirm')}
      cancelLabel={t('sections.users.modals.cancel')}
      onConfirm={onConfirm}
      onCancel={onCancel}
      testId="administrator-invite-confirm"
    />
  )
}
