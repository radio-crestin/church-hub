/**
 * A dropped file's path, quoted so the shell takes it literally: PowerShell
 * single quotes on Windows ('' for a quote), POSIX single quotes elsewhere.
 */
export function quotePath(path: string, windows: boolean): string {
  if (windows) {
    return /^[\w.\\/:-]+$/.test(path) ? path : `'${path.replace(/'/g, "''")}'`
  }
  return /^[\w@%+=:,./-]+$/.test(path)
    ? path
    : `'${path.replace(/'/g, `'\\''`)}'`
}
