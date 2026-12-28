import type { Permission } from '../../../users'
import { partOfMixKey } from '../virtual/virtualMixKey'

/** What hearing a mix needs. One microphone alone is heard before its fader and mute, off the air too: for who runs the mixer. */
export const listenPermission = (mixKey: string): Permission =>
  partOfMixKey(mixKey)?.kind === 'channel' ? 'mixing.control' : 'mixing.view'
