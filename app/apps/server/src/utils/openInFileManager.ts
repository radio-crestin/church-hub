import { execFile, spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'

/**
 * Explorer, never hidden (`windowsHide` hides its window too) and never waited for: it exits with 1 when it opened the
 * folder, and may stay as long as its window. It reads its command line its own way, so the path is quoted here: a
 * space or a comma in it opens Documents otherwise.
 */
function openInExplorer(path: string, select: boolean): Promise<void> {
  const explorer = join(process.env.SystemRoot ?? 'C:\\Windows', 'explorer.exe')
  return new Promise((resolve, reject) => {
    const child = spawn(explorer, [`${select ? '/select,' : ''}"${path}"`], {
      stdio: 'ignore',
      windowsVerbatimArguments: true,
    })
    child.once('error', reject)
    child.once('spawn', () => {
      child.unref()
      resolve()
    })
  })
}

/**
 * Opens a file or a folder on this computer: in Finder, Explorer or Linux's file manager. `select` shows it in its
 * folder instead. Refuses a path that isn't there: Explorer would open Documents and say nothing.
 */
export function openInFileManager(
  path: string,
  { select = false }: { select?: boolean } = {},
): Promise<void> {
  if (!existsSync(path)) {
    return Promise.reject(new Error(`There is no ${path}`))
  }
  if (process.platform === 'win32') return openInExplorer(path, select)
  const [command, args] =
    process.platform === 'darwin'
      ? ['open', select ? ['-R', path] : [path]]
      : // Linux's file managers have no common "select this file".
        ['xdg-open', [select ? dirname(path) : path]]
  return new Promise((resolve, reject) => {
    execFile(command, args, { timeout: 10_000 }, (error) =>
      error ? reject(error) : resolve(),
    )
  })
}
