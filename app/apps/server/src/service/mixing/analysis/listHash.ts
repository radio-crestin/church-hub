import { createHash } from 'node:crypto'

import type { LibraryList } from './types'

/** Of the library list: a changed list (an app update) installs again. */
export const listHash = (list: LibraryList) =>
  createHash('sha256').update(JSON.stringify(list)).digest('hex').slice(0, 16)
