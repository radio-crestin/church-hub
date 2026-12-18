import { readFileSync } from 'node:fs'

/** A config file's text; null when there is none yet. */
export function readConfigText(file: string): string | null {
  try {
    return readFileSync(file, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
}
