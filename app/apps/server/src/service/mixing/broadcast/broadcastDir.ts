import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { getDataDir } from '../../../utils/paths'

/** A folder of the broadcast mix's files in the app's data (`recordings`, `renders`), made when missing. */
export function broadcastDir(...parts: string[]): string {
  const dir = join(getDataDir(), 'mixing', 'broadcast', ...parts)
  mkdirSync(dir, { recursive: true })
  return dir
}
