import {
  listActiveConfigurations,
  upsertActiveConfiguration,
} from './activeConfigurations'
import { checkEditable } from './checkEditable'
import { checkedName } from './checkedName'
import { readConfigurationRow } from './configurationRow'
import { findConfiguration } from './findConfiguration'
import { findMixer } from './findMixer'
import { inConfigurationTurn } from './inConfigurationTurn'
import { logConfiguration } from './logConfiguration'
import { MixingInputError } from '../../console/mixingErrors'
import { emitMixingEvent } from '../../mixingEvents'
import { deleteScene } from '../../scenes/deleteScene'
import { renameScene } from '../../scenes/upsertScene'
import type { MixerWriter } from '../changes/types'
import type { MixerConfiguration, MixerRef } from '../types'
import {
  deleteVirtualConfig,
  upsertVirtualConfig,
} from '../virtual/virtualConfigs'

/** Renames a mixer's configuration (any console's, connected or not). In Changes, with Undo, as a delete is. */
export function renameConfiguration(
  ref: MixerRef,
  configId: number,
  newName: string,
  writer: MixerWriter,
): MixerConfiguration {
  checkEditable(ref, configId)
  const name = checkedName(newName)
  const before = readConfigurationRow(ref, configId)
  const renamed =
    ref.kind === 'virtual'
      ? upsertVirtualConfig({ id: configId, name })
      : renameScene(configId, name)
  if (!renamed) throw new MixingInputError('No such configuration')
  const change = { what: 'renamed', name: renamed.name, before } as const
  logConfiguration(findMixer(ref), configId, change, writer)
  emitMixingEvent({ type: 'mixers' })
  const { id, createdAt, updatedAt } = renamed
  return { id, name: renamed.name, createdAt, updatedAt }
}

/** Deletes a mixer's configuration; a mixer on it stays as it sounds, on its default one. */
export function deleteConfiguration(
  ref: MixerRef,
  configId: number,
  writer: MixerWriter,
): Promise<void> {
  return inConfigurationTurn(ref, async () => {
    checkEditable(ref, configId)
    const { name } = findConfiguration(ref, configId)
    const before = readConfigurationRow(ref, configId)
    if (ref.kind === 'virtual') deleteVirtualConfig(configId)
    else deleteScene(configId)
    const change = { what: 'deleted', name, before } as const
    logConfiguration(findMixer(ref), configId, change, writer)
    if (listActiveConfigurations()[ref.id]?.configId === configId) {
      upsertActiveConfiguration(ref.id, null)
    } else {
      emitMixingEvent({ type: 'mixers' })
    }
  })
}
