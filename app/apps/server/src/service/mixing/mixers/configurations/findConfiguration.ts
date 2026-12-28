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
  if (mixer.kind === 'virtual') return getVirtualConfig(configId)
  const scene = getScene(configId)
  if (scene.kind !== 'configuration' || scene.consoleId !== mixer.id) {
    throw new MixingInputError(`This configuration is not ${mixer.name}'s`)
  }
  return scene
}
