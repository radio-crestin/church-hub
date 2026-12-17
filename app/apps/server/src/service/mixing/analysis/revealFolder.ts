import { execFile } from 'node:child_process'

/** Opens a folder in Finder, Explorer or the file manager on this PC. */
export function revealFolder(dir: string): Promise<string> {
  const command =
    process.platform === 'darwin'
      ? 'open'
      : process.platform === 'win32'
        ? 'explorer'
        : 'xdg-open'
  return new Promise((resolve, reject) => {
    execFile(
      command,
      [dir],
      { timeout: 10_000, windowsHide: true },
      (error) => {
        // Explorer exits with 1 even when it opened the folder.
        if (error && process.platform !== 'win32') {
          reject(new Error(`Could not open ${dir}: ${error.message}`))
        } else resolve(dir)
      },
    )
  })
}
