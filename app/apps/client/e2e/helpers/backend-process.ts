import { BACKEND_DIR } from './backend-dependencies'
import { killAndWait } from './kill-and-wait'
import { spawnTracked } from './spawn-tracked'

const BOOT_TIMEOUT_MS = 60_000

export interface BackendProcess {
  /**
   * Resolves once it has printed every `ready` line; rejects, after killing
   * it, when it exits, prints the `failed` line or is not ready in time.
   */
  ready: Promise<void>
  /** Everything the process printed so far. */
  log: () => string
  /** Kills it, with whatever it started, and waits for it to exit. */
  stop: () => Promise<void>
}

interface ReadySignals {
  /** Lines that must all have been printed before the process is ready. */
  ready: RegExp[]
  /** A line that means it never will be. */
  failed?: RegExp
  /** A module Bun loads before the script (`--preload`). */
  preload?: string
}

/**
 * Runs a churchhub-backend script on Bun, as a church would self-host it.
 * Returns at once, so a caller holds what to stop before it awaits `ready`:
 * a beforeAll that times out while it boots still stops it in its afterAll.
 */
export function startBackendProcess(
  script: string,
  env: Record<string, string>,
  { ready, failed, preload }: ReadySignals,
): BackendProcess {
  const child = spawnTracked(
    process.platform === 'win32' ? 'bun.exe' : 'bun',
    [...(preload ? ['--preload', preload] : []), script],
    {
      cwd: BACKEND_DIR,
      env: { ...process.env, ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  )
  let output = ''
  const stop = () => killAndWait([child])
  const booted = new Promise<void>((resolve, reject) => {
    const fail = (why: string) => {
      clearTimeout(timer)
      void stop().then(() => reject(new Error(`${script} ${why}:\n${output}`)))
    }
    const timer = setTimeout(() => fail('not ready'), BOOT_TIMEOUT_MS)
    const onData = (chunk: Buffer) => {
      output += chunk.toString()
      if (failed?.test(output)) fail('refused to start')
      else if (ready.every((line) => line.test(output))) {
        clearTimeout(timer)
        resolve()
      }
    }
    child.stdout?.on('data', onData)
    child.stderr?.on('data', onData)
    child.on('exit', (code) => fail(`exited (${code})`))
  })
  return { ready: booted, log: () => output, stop }
}
