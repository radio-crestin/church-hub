import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

import { constraintsFile } from './constraintsFile'
import type { LibraryList } from './types'

/** Of the library list and its constraints: a change in either (an app update) installs again. */
export const listHash = (list: LibraryList) =>
  createHash('sha256')
    .update(JSON.stringify(list))
    .update(readFileSync(constraintsFile()))
    .digest('hex')
    .slice(0, 16)
