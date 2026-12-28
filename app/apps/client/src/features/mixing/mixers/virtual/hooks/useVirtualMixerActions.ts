import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { useMixingToolAction } from '../../../agents/hooks/useMixingToolAction'
import { broadcastErrorText } from '../../../broadcast/utils/broadcastErrorText'
import { useUndoMixChange } from '../../../hooks/useUndoMixChange'

/** Renaming and removing a virtual mixer; a removal says so, with Undo beside it. */
export function useVirtualMixerActions() {
  const { t } = useTranslation('mixing')
  const { showToast } = useToast()
  const undo = useUndoMixChange()
  const onError = (error: unknown) =>
    showToast(broadcastErrorText(error, t), 'error')
  const rename = useMixingToolAction<{ deviceId: string; name: string }>(
    'broadcast',
    'device_update',
  )
  const remove = useMixingToolAction<{ deviceId: string }, { groupId: string }>(
    'broadcast',
    'device_remove',
  )
  return {
    isPending: rename.isPending || remove.isPending,
    rename: (deviceId: string, name: string) =>
      rename.mutate({ deviceId, name }, { onError }),
    // Not in mutate's own callbacks, which a closed window never gets: the mixer may be gone from the list, and its
    // settings with it, before the answer is here.
    remove: (deviceId: string, name: string, onRemoved: () => void) =>
      void remove.mutateAsync({ deviceId }).then(({ groupId }) => {
        onRemoved()
        showToast(t('virtual.settings.removed', { name }), 'success', {
          duration: 8000,
          action: {
            label: t('changes.undo'),
            onClick: () => undo.mutate({ target: { groupId } }),
          },
        })
      }, onError),
  }
}
