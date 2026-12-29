import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { useMixingToolAction } from '../../agents/hooks/useMixingToolAction'
import { useVirtualMixerArg } from '../../mixers/virtual/context/VirtualMixerContext'
import { broadcastErrorText } from '../utils/broadcastErrorText'

/**
 * One broadcast tool as an action on the desk's virtual mixer: the broadcast area is read again when it settles, and
 * a refusal (a setup the mix can't run, on air, no permission) is said in a toast. No confirmation: Changes undoes it.
 */
export function useBroadcastAction<I extends object, T = unknown>(
  name: string,
) {
  const { t } = useTranslation('mixing')
  const { showToast } = useToast()
  const { mixer } = useVirtualMixerArg()
  const action = useMixingToolAction<I & { mixer?: string }, T>(
    'broadcast',
    name,
  )
  const { mutate } = action
  const run = useCallback(
    (input: I, onDone?: (result: T) => void) =>
      mutate(
        { ...input, ...(mixer && { mixer }) },
        {
          onSuccess: onDone,
          onError: (error) => showToast(broadcastErrorText(error, t), 'error'),
        },
      ),
    [mixer, mutate, showToast, t],
  )
  return { ...action, run }
}
