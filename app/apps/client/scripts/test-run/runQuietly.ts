import { spawn } from 'node:child_process'

interface QuietCommand {
  /** What the log calls it. */
  name: string
  command: string[]
  cwd: string
}

/**
 * Runs a command beside others, its output printed in one piece when it
 * ends, so lines of two never mix. Resolves to whether it passed.
 */
export function runQuietly({
  name,
  command: [bin, ...args],
  cwd,
}: QuietCommand): Promise<boolean> {
  const started = Date.now()
  return new Promise((resolve, reject) => {
    const run = spawn(bin as string, args, {
      cwd,
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 15 * 60_000,
    })
    const output: Buffer[] = []
    run.stdout.on('data', (chunk) => output.push(chunk))
    run.stderr.on('data', (chunk) => output.push(chunk))
    run.once('error', reject)
    run.once('close', (code) => {
      const seconds = Math.round((Date.now() - started) / 1000)
      process.stdout.write(
        `\n[test] ${name}: ${code === 0 ? 'passed' : 'FAILED'} in ${seconds} s\n${Buffer.concat(output)}`,
      )
      resolve(code === 0)
    })
  })
}
