import { useTranslation } from 'react-i18next'

import { ConfirmModal } from '~/ui/modal'

interface RemoveConfirmProps {
  /** Who or what would go; null keeps it closed. */
  name: string | null
  message: string
  removing: boolean
  onConfirm: () => void
  onCancel: () => void
  testId: string
}

/** Asks before removing a performer or a band: their notes and saved sounds go with them and can't come back. */
export function RemoveConfirm({
  name,
  message,
  removing,
  onConfirm,
  onCancel,
  testId,
}: RemoveConfirmProps) {
  const { t } = useTranslation('mixing')
  return (
    <ConfirmModal
      isOpen={name !== null}
      title={t('people.removeTitle', { name: name ?? '' })}
      message={message}
      confirmLabel={t('stage.remove')}
      variant="danger"
      isLoading={removing}
      onConfirm={onConfirm}
      onCancel={onCancel}
      testId={testId}
    />
  )
}
