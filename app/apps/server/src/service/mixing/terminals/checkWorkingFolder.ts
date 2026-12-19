import { statSync } from 'node:fs'
import { isAbsolute } from 'node:path'

import { TerminalError } from './TerminalError'

/** A folder the person chose to work in: a full path to a folder that exists. */
export function checkWorkingFolder(folder: string): string {
  if (!isAbsolute(folder)) {
    throw new TerminalError('The folder is a full path, like /Users/me/mix')
  }
  try {
    if (statSync(folder).isDirectory()) return folder
  } catch {
    // Missing: said below.
  }
  throw new TerminalError(`There is no folder ${folder}`)
}
