import { execFile } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { basename } from 'node:path'

const STEP_TIMEOUT_MS = 30 * 60_000

/**
 * Runs one install step without blocking the server (an args array, never a
 * shell), its output appended to the log; rejects with the end of its stderr.
 */
export function runStep(
  command: string,
  args: string[],
  options: { env?: NodeJS.ProcessEnv; cwd?: string; log: string },
): Promise<string> {
  appendFileSync(options.log, `\n$ ${command} ${args.join(' ')}\n`)
  return new Promise((resolve, reject) => {
    execFile(
      command,
      args,
      {
        env: options.env ?? process.env,
        cwd: options.cwd,
        timeout: STEP_TIMEOUT_MS,
        maxBuffer: 64 * 1024 * 1024,
        windowsHide: true,
      },
      (error, stdout, stderr) => {
        appendFileSync(options.log, `${stdout}${stderr}`)
        if (!error) return resolve(stdout)
        const tail = (stderr || error.message).trim().split('\n').slice(-6)
        reject(
          new Error(
            `${basename(command)} ${args[0] ?? ''} failed: ${tail.join('\n')}`,
          ),
        )
      },
    )
  })
}
