import { constantTimeEqual } from '../../utils/constantTimeEqual'
import { deviceStands } from '../deviceStands'
import type { ChurchState, DeviceRecord, SyncStore } from '../state/ChurchState'
import { readCachedChurch } from '../state/churchCache'
import { readChurch } from '../state/readChurch'
import { readSignature } from './readSignature'
import { type ReadView, readView } from './readView'

type IsAdmin = (admin: NonNullable<DeviceRecord['admin']>) => boolean

/**
 * The church and what the device behind a read address may see of it now;
 * null when the address isn't one the service made, or its device or user
 * no longer stands. `latest`: the church as it is this moment, not as
 * remembered for some seconds (readCachedChurch).
 */
export async function readingDevice(
  store: SyncStore,
  address: { churchId: string; deviceId: string; signature: string },
  isAdmin: IsAdmin,
  { latest = false } = {}
): Promise<{ state: ChurchState; view: ReadView } | null> {
  const { churchId, deviceId, signature } = address
  const signed = await readSignature(store.secret, churchId, deviceId)
  if (!constantTimeEqual(signature, signed)) return null
  const church = await (latest ? readChurch : readCachedChurch)(store, churchId)
  const device = church?.state.devices.find((candidate) => candidate.id === deviceId)
  if (!church || !device || device.isServer || !deviceStands(device, isAdmin)) return null
  const view = readView(church.state, device.userId)
  return view && { state: church.state, view }
}
