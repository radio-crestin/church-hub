import { writeFileSync } from 'node:fs'

import { dataFolderFile } from './dataFolderFile'
import { APP_VERSION_FILE } from './readLastAppVersion'

/** Records that this version opened the data (after its migrations ran). */
export function rememberAppVersion(version: string): void {
  writeFileSync(
    dataFolderFile(APP_VERSION_FILE),
    `${JSON.stringify({ version })}\n`,
  )
}
