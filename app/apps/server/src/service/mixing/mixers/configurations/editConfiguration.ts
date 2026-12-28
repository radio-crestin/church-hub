import {
  listActiveConfigurations,
  upsertActiveConfiguration,
} from './activeConfigurations'
import { checkEditable } from './checkEditable'
import { checkedName } from './checkedName'
import { inConfigurationTurn } from './inConfigurationTurn'
import { MixingInputError } from '../../console/mixingErrors'
import { emitMixingEvent } from '../../mixingEvents'
import { deleteScene } from '../../scenes/deleteScene'
import { renameScene } from '../../scenes/upsertScene'
import type { MixerConfiguration, MixerRef } from '../types'
import {
  deleteVirtualConfig,
  upsertVirtualConfig,
} from '../virtual/virtualConfigs'

/** Renames a mixer's configuration (any console's, connected or not). */
export function renameConfiguration(
  ref: MixerRef,
  configId: number,
  newName: string,
): MixerConfiguration {
  checkEditable(ref, configId)
  const name = checkedName(newName)
  const renamed =
    ref.kind === 'virtual'
      ? upsertVirtualConfig({ id: configId, name })
      : renameScene(configId, name)
  if (!renamed) throw new MixingInputError('No such configuration')
  emitMixingEvent({ type: 'mixers' })
  const { id, createdAt, updatedAt } = renamed
  return { id, name: renamed.name, createdAt, updatedAt }
}

/** Deletes a mixer's configuration; a mixer on it stays as it sounds, on its default one. */
export function deleteConfiguration(
  ref: MixerRef,
  configId: number,
): Promise<void> {
  return inConfigurationTurn(ref, async () => {
    checkEditable(ref, configId)
    if (ref.kind === 'virtual') deleteVirtualConfig(configId)
    else deleteScene(configId)
    if (listActiveConfigurations()[ref.id]?.configId === configId) {
      upsertActiveConfiguration(ref.id, null)
    } else {
      emitMixingEvent({ type: 'mixers' })
    }
  })
}
