import { sep } from 'node:path'

/** Whether `path` is the plug-in at `bundle` or a file in it. */
export function insideBundle(path: string, bundle: string): boolean {
  return path === bundle || path.startsWith(`${bundle}${sep}`)
}
