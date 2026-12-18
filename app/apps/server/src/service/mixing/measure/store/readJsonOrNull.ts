import { existsSync, readFileSync } from 'node:fs'

/** A JSON file's content, or null when there is no such file. */
export function readJsonOrNull<T>(file: string): T | null {
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as T) : null
}
