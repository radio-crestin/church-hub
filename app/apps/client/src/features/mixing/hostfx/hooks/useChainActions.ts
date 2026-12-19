import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { useHostFxAction } from './useHostFxAction'
import { useSetEffect } from './useSetEffect'
import { hostFxErrorText } from '../utils/hostFxErrorText'

/** What a slot's chain can be asked: add an effect (at the end), set one, take one out. A refusal is said in a toast. */
export function useChainActions(slotId: string) {
  const { t } = useTranslation('mixing')
  const { showToast } = useToast()
  const add = useHostFxAction<object>('host_fx_add')
  const remove = useHostFxAction<object>('host_fx_remove')
  const set = useSetEffect()
  const onError = (error: unknown) =>
    showToast(hostFxErrorText(error, t), 'error')
  return {
    adding: add.isPending,
    addEffect: (effect: string) => add.mutate({ slotId, effect }, { onError }),
    removeEffect: (effectId: string) =>
      remove.mutate({ slotId, effectId }, { onError }),
    setEffect: (
      effectId: string,
      change: {
        params?: Record<string, number>
        bypass?: boolean
        preset?: string
      },
    ) => set.mutate({ slotId, effectId, ...change }),
  }
}
