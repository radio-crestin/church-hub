import { existsSync } from 'node:fs'
import { basename, join } from 'node:path'

import { trackFiles } from './trackFiles'

/** AI Mixing names a recording's folder by when it started and on what: "2026-10-14T09-28-36_x32". */
export const FOLDER_NAME = /^(\d{4}-\d\d-\d\d)T(\d\d)-(\d\d)-(\d\d)_/

/** Whether a folder is one of AI Mixing's recordings: it has its details file, or its name and its tracks. */
export function isRecordingFolder(dir: string): boolean {
  if (existsSync(join(dir, 'recording.json'))) return true
  return FOLDER_NAME.test(basename(dir)) && trackFiles(dir).length > 0
}
