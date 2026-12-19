import { findMixer } from './findMixer'
import { MixingInputError } from '../../console/mixingErrors'
import { getScene } from '../../scenes/getScene'
import type { MixerRef } from '../types'
import { getVirtualConfig } from '../virtual/virtualConfigs'

/** Throws unless configuration `configId` is this mixer's (MixingNotFoundError when there's none). */
export function checkConfigurationOwner(ref: MixerRef, configId: number): void {
  const mixer = findMixer(ref)
  if (mixer.kind === 'virtual') {
    getVirtualConfig(configId)
    return
  }
  const scene = getScene(configId)
  if (scene.kind !== 'configuration' || scene.consoleId !== mixer.id) {
    throw new MixingInputError(`This configuration is not ${mixer.name}'s`)
  }
}
