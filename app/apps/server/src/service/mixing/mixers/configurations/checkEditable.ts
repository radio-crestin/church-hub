import { findConfiguration } from './findConfiguration'
import { MixingInputError } from '../../console/mixingErrors'
import type { MixerRef } from '../types'

/** Throws unless configuration `configId` is this mixer's and a saved one: the default one keeps itself. */
export function checkEditable(mixer: MixerRef, configId: number): void {
  if (findConfiguration(mixer, configId).isDefault) {
    throw new MixingInputError(
      'The default configuration keeps itself: it is not renamed, deleted or saved over',
    )
  }
}
