import {
  type ChurchBinding,
  listChurchBindings,
} from '~/features/public-app/service/churchBinding'
import type { JoinedDevice } from './joinedDevice'

/**
 * The church a joined device opens, as the service last described it (its
 * name, its computer's room): the phone keeps one binding a church, and a
 * second account of the same church its own. Null when it joined before the
 * phone kept its church.
 */
export function churchOfDevice(
  device: JoinedDevice | null | undefined,
): ChurchBinding | null {
  const joined = device?.church
  if (!joined) return null
  const kept = listChurchBindings().find(
    ({ churchId, token }) =>
      churchId === joined.churchId && token === device.token,
  )
  return kept ?? joined
}
