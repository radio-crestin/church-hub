/**
 * Whether a session file's path stays inside its folder: relative, `/`
 * separated, with no empty, `.` or `..` part, and no `\`, `:` or NUL.
 */
export function safeRelativePath(path: string): boolean {
  if (!path || path.startsWith('/') || /[\\:\0]/.test(path)) return false
  return path
    .split('/')
    .every((part) => part !== '' && part !== '.' && part !== '..')
}
