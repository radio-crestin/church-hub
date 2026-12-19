import { VIRTUAL_DEVICE_KEY } from './readVirtualDevice'
import { deleteSetting } from '../../../../settings'
import { emitMixingEvent } from '../../../mixingEvents'

/** Takes the broadcast mix off the device list: it follows whichever console is chosen again, in that console's room. Its memory stays. */
export function deleteVirtualDevice(): void {
  const result = deleteSetting('app_settings', VIRTUAL_DEVICE_KEY)
  if (!result.success) {
    throw new Error(`Removing the broadcast mix failed: ${result.error}`)
  }
  emitMixingEvent({ type: 'consoles' })
}
