import { MixingInputError } from '../../console/mixingErrors'
import { getActiveConsole } from '../getActiveConsole'

/** AI Mixing's deviceId, when given, must be the chosen console: Church Hub works with one at a time. */
export function checkDeviceId(deviceId: string | undefined): void {
  if (deviceId === undefined) return
  const active = getActiveConsole().console
  if (active?.id === deviceId) return
  throw new MixingInputError(
    `Church Hub works with one console at a time, and ${deviceId} isn't the chosen one (${active?.id ?? 'none is chosen'}): connect it first (osc_connect_device), or omit deviceId`,
  )
}
