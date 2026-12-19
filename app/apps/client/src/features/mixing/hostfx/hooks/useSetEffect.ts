import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { callMixingTool } from '../../agents/service/callMixingTool'
import { HOSTFX_QUERY_KEY, hostFxKey } from '../constants'
import type { HostFxRouting } from '../types'
import { hostFxErrorText } from '../utils/hostFxErrorText'

export interface EffectChange {
  slotId: string
  effectId: string
  params?: Record<string, number>
  bypass?: boolean
  /** A built-in effect's preset by name. */
  preset?: string
}

/**
 * Sets an effect's parameters or bypass (host_fx_set). The slot shows the
 * change at once and goes back if the server refuses it, said in a toast.
 */
export function useSetEffect() {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const { t } = useTranslation('mixing')
  const key = hostFxKey('routing')
  return useMutation({
    mutationFn: (change: EffectChange) => callMixingTool('host_fx_set', change),
    onMutate: async ({ slotId, effectId, params, bypass }) => {
      await queryClient.cancelQueries({ queryKey: key })
      const before = queryClient.getQueryData<HostFxRouting>(key)
      queryClient.setQueryData<HostFxRouting>(
        key,
        (current) =>
          current && {
            ...current,
            slots: current.slots.map((slot) =>
              slot.slotId !== slotId
                ? slot
                : {
                    ...slot,
                    chain: slot.chain.map((effect) =>
                      effect.id !== effectId
                        ? effect
                        : {
                            ...effect,
                            bypass: bypass ?? effect.bypass,
                            params: { ...effect.params, ...params },
                          },
                    ),
                  },
            ),
          },
      )
      return { before }
    },
    onError: (error, _change, context) => {
      queryClient.setQueryData(key, context?.before)
      showToast(hostFxErrorText(error, t), 'error')
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: HOSTFX_QUERY_KEY }),
  })
}
