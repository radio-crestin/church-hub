import { rmSync } from 'node:fs'

import { dataFolderFile } from './dataFolderFile'
import { DATA_NOTICE_FILE } from './readDataNotice'

/** Hides the notice for good: the administrator has read it. */
export function dismissDataNotice(): void {
  rmSync(dataFolderFile(DATA_NOTICE_FILE), { force: true })
}
