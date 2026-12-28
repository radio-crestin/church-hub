import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { callMixingTool } from '../../../agents/service/callMixingTool'
import { broadcastErrorText } from '../../../broadcast/utils/broadcastErrorText'
import { MIXING_QUERY_KEY } from '../../../constants'
import { useMixingConsole } from '../../../hooks/useMixingConsole'
import { useMixers } from '../../hooks/useMixers'
import type { ChosenInput } from '../types'

interface NewVirtualMixer {
  name: string
  inputs: ChosenInput[]
}

/**
 * Makes a virtual mixer (mixer_create), and switches it on when it has a sound to mix and no other plays: its bars
 * move at once. Beside one that plays it stays off, so nothing that is heard now changes.
 */
export function useCreateVirtualMixer(onCreated: (id: string) => void) {
  const { t } = useTranslation('mixing')
  const { showToast } = useToast()
  const queryClient = useQueryClient()
  const { canControl } = useMixingConsole()
  const { data: mixers = [] } = useMixers()
  const isFree = mixers.every((mixer) => !mixer.virtual?.enabled)
  return useMutation({
    mutationFn: async ({ name, inputs }: NewVirtualMixer) => {
      const { id } = await callMixingTool<{ id: string }>('mixer_create', {
        ...(name.trim() && { name: name.trim() }),
        inputs,
      })
      if (canControl && isFree && inputs.length > 0) {
        await callMixingTool('broadcast_enable', {
          mixer: id,
          enabled: true,
        }).catch((error) => showToast(broadcastErrorText(error, t), 'error'))
      }
      return id
    },
    onSuccess: async (id) => {
      await queryClient.invalidateQueries({ queryKey: MIXING_QUERY_KEY })
      onCreated(id)
    },
    onError: (error) => showToast(broadcastErrorText(error, t), 'error'),
  })
}
