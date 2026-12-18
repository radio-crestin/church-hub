import { chmodSync, mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

/**
 * Writes JSON whole or not at all (a temp file renamed over it). `mode`
 * (e.g. 0o600 for a file holding a token) is set before the rename, so the
 * file never exists with wider permissions; Windows keeps its folder's ACL.
 */
export function writeJsonFile(
  file: string,
  value: unknown,
  mode?: number,
): void {
  mkdirSync(dirname(file), { recursive: true })
  const temp = `${file}.${process.pid}.tmp`
  writeFileSync(temp, `${JSON.stringify(value, null, 2)}\n`, { mode })
  if (mode !== undefined) chmodSync(temp, mode)
  renameSync(temp, file)
}
