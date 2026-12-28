import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { useMixingMutation } from '../../hooks/useMixingMutation'
import { useUndoMixChange } from '../../hooks/useUndoMixChange'
import { restoreToast } from '../../utils/restoreToast'
import {
  applyMixerConfiguration,
  deleteMixerConfiguration,
  renameMixerConfiguration,
  saveMixerConfiguration,
} from '../service/mixerConfigurations'
import { configurationName } from '../utils/configurationName'

/**
 * Saving, switching, renaming and deleting a mixer's configurations. A
 * switch is previewed first (`preview`), then says what it did with Undo
 * (one change group), as a restore does.
 */
export function useMixerConfigurationActions() {
  const { t, i18n } = useTranslation('mixing')
  const { showToast } = useToast()
  const undo = useUndoMixChange()

  const save = useMixingMutation(
    (input: {
      mixerId: string
      configuration: { name: string } | { configId: number }
    }) => saveMixerConfiguration(input.mixerId, input.configuration),
    'mixing-write',
  )
  const preview = useMixingMutation(
    ({ mixerId, configId }: { mixerId: string; configId: number }) =>
      applyMixerConfiguration(mixerId, configId, true),
  )
  const apply = useMixingMutation(
    async ({ mixerId, configId }: { mixerId: string; configId: number }) => {
      const result = await applyMixerConfiguration(mixerId, configId, false)
      const name = configurationName(result.configuration, t)
      const toast = restoreToast(
        result,
        {
          failed: (address) => t('scenes.restoreFailed', { address }),
          partly: (address) => t('mixers.switchedPartly', { name, address }),
          done: (count) => t('mixers.switched', { name, count }),
          nothing: () => t('mixers.switchedSame', { name }),
          onlySetup: (kinds) => t('scenes.onlySetupDiffers', { name, kinds }),
        },
        t,
        i18n.language,
      )
      const { groupId } = toast
      showToast(toast.message, toast.kind, {
        duration: toast.duration,
        action: groupId
          ? {
              label: t('changes.undo'),
              onClick: () => undo.mutate({ target: { groupId } }),
            }
          : undefined,
      })
      return result
    },
    'mixing-write',
  )
  const rename = useMixingMutation(
    (input: { mixerId: string; configId: number; name: string }) =>
      renameMixerConfiguration(input.mixerId, input.configId, input.name),
  )
  const remove = useMixingMutation(
    ({ mixerId, configId }: { mixerId: string; configId: number }) =>
      deleteMixerConfiguration(mixerId, configId),
  )
  return { save, preview, apply, rename, remove }
}
