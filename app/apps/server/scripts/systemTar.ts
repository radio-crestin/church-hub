import { join } from 'node:path'

/**
 * Windows' own bsdtar, by its path: a Git Bash PATH finds GNU tar first,
 * which reads no zip and takes `C:` for a remote host.
 */
export const SYSTEM_TAR =
  process.platform === 'win32'
    ? join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe')
    : 'tar'
