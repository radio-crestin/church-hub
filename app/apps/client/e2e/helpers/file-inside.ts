import { resolve, sep } from 'node:path'

/**
 * The file a request's path names inside `root`, or null when the path
 * leads out of it.
 */
export function fileInside(root: string, path: string): string | null {
  const file = resolve(root, `.${sep}${path}`)
  if (!file.startsWith(root + sep)) return null
  return file
}
