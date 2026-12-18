import { join } from 'node:path'

import { getDataDir } from '../../../utils/paths'

/** Where a room's files live: its pictures, under the app's data folder. */
export function roomDir(roomId: string): string {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(roomId)) {
    throw new Error(`Not a room id: "${roomId}"`)
  }
  return join(getDataDir(), 'mixing', 'rooms', roomId)
}
