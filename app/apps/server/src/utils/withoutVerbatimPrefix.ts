/**
 * A Windows path without its extended-length prefix (`\\?\C:\…` → `C:\…`,
 * `\\?\UNC\server\share` → `\\server\share`), as Tauri gives its resource
 * folder: Bun's require can't load a module from such a path.
 */
export function withoutVerbatimPrefix(path: string): string {
  if (path.startsWith('\\\\?\\UNC\\')) return `\\\\${path.slice(8)}`
  if (path.startsWith('\\\\?\\')) return path.slice(4)
  return path
}
