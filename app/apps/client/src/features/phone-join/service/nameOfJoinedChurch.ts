import { churchOfDevice } from './churchOfDevice'
import type { JoinedDevice } from './joinedDevice'

/** The church a phone joined by an invite; undefined until the church has a name. */
export const nameOfJoinedChurch = (device: JoinedDevice | null | undefined) =>
  churchOfDevice(device)?.churchName ?? device?.churchName
