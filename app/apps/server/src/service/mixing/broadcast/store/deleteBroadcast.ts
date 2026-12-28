import { broadcastKey } from './readBroadcast'
import { deleteSetting, getSetting } from '../../../settings'

/** Forgets a removed virtual mixer's mix, if one was saved. */
export function deleteBroadcast(mixerId: string): void {
  const key = broadcastKey(mixerId)
  if (!getSetting('app_settings', key)) return
  const result = deleteSetting('app_settings', key)
  if (!result.success) {
    throw new Error(`Removing the mix failed: ${result.error}`)
  }
}
