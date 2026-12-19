import { posix } from 'node:path'

/** Whether a link at `path` pointing to `target` stays inside its own plug-in (a macOS bundle's Versions/Current). */
export function linkStaysInside(path: string, target: string): boolean {
  if (target.startsWith('/') || target.includes('\\')) return false
  const bundle = path.split('/')[0]
  const resolved = posix.normalize(posix.join(posix.dirname(path), target))
  return resolved === bundle || resolved.startsWith(`${bundle}/`)
}
