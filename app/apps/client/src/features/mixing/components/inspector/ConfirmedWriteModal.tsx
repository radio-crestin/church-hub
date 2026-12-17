import { useTranslation } from 'react-i18next'

import { ConfirmModal } from '~/ui/modal'
import type { PendingWrite } from '../../hooks/useConfirmedWrite'

interface ConfirmedWriteModalProps {
  pending: PendingWrite | null
  onConfirm: () => void
  onCancel: () => void
}

/** "Change Ch 1 source to IN 2?": what writes to the console at once, in every scene. */
export function ConfirmedWriteModal({
  pending,
  onConfirm,
  onCancel,
}: ConfirmedWriteModalProps) {
  const { t } = useTranslation('mixing')
  return (
    <ConfirmModal
      isOpen={pending !== null}
      title={t('inspector.confirm.title', {
        name: pending?.name ?? '',
        value: pending?.valueText ?? '',
      })}
      message={t('inspector.confirm.message')}
      confirmLabel={t('inspector.confirm.action')}
      variant="danger"
      testId="mixing-confirm-write"
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  )
}
