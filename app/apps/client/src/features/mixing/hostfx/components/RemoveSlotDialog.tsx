import { useTranslation } from 'react-i18next'

import { ConfirmModal } from '~/ui/modal'
import { useToast } from '~/ui/toast'
import { useHostFxAction } from '../hooks/useHostFxAction'
import type { RemovedSlot, SlotRouting } from '../types'
import { hostFxErrorText } from '../utils/hostFxErrorText'

interface RemoveSlotDialogProps {
  slot: SlotRouting
  onClose: () => void
}

/** Removing a slot puts back every console value it changed, and its effects go with it: asked once, since the chain can't be undone. */
export function RemoveSlotDialog({ slot, onClose }: RemoveSlotDialogProps) {
  const { t } = useTranslation('mixing')
  const { showToast } = useToast()
  const remove = useHostFxAction<object, RemovedSlot>('host_fx_routing_remove')
  return (
    <ConfirmModal
      isOpen
      title={t('hostFx.remove.title', { name: slot.name })}
      message={t('hostFx.remove.message', { count: slot.chain.length })}
      confirmLabel={t('hostFx.remove.confirm')}
      cancelLabel={t('hostFx.cancel')}
      variant="danger"
      isLoading={remove.isPending}
      testId="hostfx-remove-dialog"
      onCancel={onClose}
      onConfirm={() =>
        remove.mutate(
          { slotId: slot.slotId },
          {
            onSuccess: (removed) => {
              showToast(
                removed.complete
                  ? t('hostFx.remove.done', { name: slot.name })
                  : t('hostFx.remove.partial'),
                removed.complete ? 'success' : 'error',
              )
              onClose()
            },
            onError: (error) => showToast(hostFxErrorText(error, t), 'error'),
          },
        )
      }
    />
  )
}
