import { writeFileSync } from 'node:fs'

import { dataFolderFile } from './dataFolderFile'
import { DATA_NOTICE_FILE } from './readDataNotice'
import type { DataNotice } from './types'

/** Leaves a notice for the administrator; a newer one replaces it. */
export function saveDataNotice(notice: DataNotice): void {
  writeFileSync(
    dataFolderFile(DATA_NOTICE_FILE),
    `${JSON.stringify(notice, null, 2)}\n`,
  )
}
