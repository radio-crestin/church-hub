import { existsSync } from 'node:fs'
import { extname } from 'node:path'

/** `file`, or `name (2).ext`, `name (3).ext`… the first that isn't there yet: an export never overwrites. */
export function freePath(file: string, taken: ReadonlySet<string>): string {
  const ext = extname(file)
  const stem = file.slice(0, file.length - ext.length)
  let candidate = file
  for (let n = 2; existsSync(candidate) || taken.has(candidate); n++) {
    candidate = `${stem} (${n})${ext}`
  }
  return candidate
}
