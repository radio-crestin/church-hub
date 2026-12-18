import { execFile } from 'node:child_process'

/** Whether a program runs here (`<command> --version` answers). */
export function commandWorks(command: string): Promise<boolean> {
  return new Promise((resolve) => {
    execFile(
      command,
      ['--version'],
      { timeout: 15_000, windowsHide: true },
      (error) => resolve(!error),
    )
  })
}
