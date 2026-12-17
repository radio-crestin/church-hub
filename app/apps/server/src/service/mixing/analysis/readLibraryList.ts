import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { pythonPackageDir } from './pythonPackageDir'
import type { LibraryList } from './types'

export function readLibraryList(): LibraryList {
  const file = join(pythonPackageDir(), 'libraries.json')
  return JSON.parse(readFileSync(file, 'utf-8')) as LibraryList
}
