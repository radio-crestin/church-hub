import { VIRTUAL_MIXERS_KEY } from './readVirtualMixers'
import { upsertSetting } from '../../../../settings'
import { emitMixingEvent } from '../../../mixingEvents'
import type { VirtualMixers } from '../types'

/** Saves the list of virtual mixers and which one plays, and tells the Mixing pages. */
export function writeVirtualMixers(next: VirtualMixers): void {
  const result = upsertSetting('app_settings', {
    key: VIRTUAL_MIXERS_KEY,
    value: JSON.stringify(next),
  })
  if (!result.success) {
    throw new Error(`Saving the virtual mixers failed: ${result.error}`)
  }
  emitMixingEvent({ type: 'mixers' })
}
