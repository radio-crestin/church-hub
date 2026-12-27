import { DEFAULT_CONFIGURATION } from './defaultConfiguration'
import { findMixer } from './findMixer'
import { MixingInputError } from '../../console/mixingErrors'
import { getScene } from '../../scenes/getScene'
import type { MixerConfiguration, MixerRef } from '../types'
import { getVirtualConfig } from '../virtual/virtualConfigs'

/** A mixer's configuration by its id, the default one too; throws when there's none, or it is another mixer's. */
export function findConfiguration(
  ref: MixerRef,
  configId: number,
): MixerConfiguration {
  const mixer = findMixer(ref)
  if (configId === DEFAULT_CONFIGURATION.id) return DEFAULT_CONFIGURATION
  const isVirtual = mixer.kind === 'virtual'
  const found = isVirtual ? getVirtualConfig(configId) : getScene(configId)
  const owner = 'mixerId' in found ? found.mixerId : found.consoleId
  const isKind =
    isVirtual || ('kind' in found && found.kind === 'configuration')
  if (!isKind || owner !== mixer.id) {
    throw new MixingInputError(`This configuration is not ${mixer.name}'s`)
  }
  return found
}
