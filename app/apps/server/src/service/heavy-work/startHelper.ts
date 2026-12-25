import { HEAVY_JOB_FLAG } from './heavyJobFlag'
import type { FromHelper, ToHelper } from './types'
import { isCompiledSidecar } from '../../utils/isCompiledSidecar'

/** A helper that was told to end and hasn't by then is stopped. */
const END_WITHIN_MS = 3000

export interface Helper {
  pid: number
  send(message: ToHelper): void
  /** Ends it once it has let go of the database. */
  end(): void
  /** Stops it at once, whatever it does. */
  stop(): void
  /** Resolves when the process is gone, with how it ended. */
  exited: Promise<string>
  onMessage: (message: FromHelper) => void
}

/**
 * The helper is the server's own program started with a flag of its own; from
 * source, only the flag's file, so the rest of the server isn't read.
 */
function helperCommand(): string[] {
  return isCompiledSidecar()
    ? [process.execPath, HEAVY_JOB_FLAG]
    : [
        process.execPath,
        `${import.meta.dir}/helper/heavyJobEntry.ts`,
        HEAVY_JOB_FLAG,
      ]
}

/**
 * Starts a process for heavy jobs: unlike a thread, it can always be stopped,
 * and it takes nothing down with it when it crashes.
 */
export function startHelper(): Helper {
  const child = Bun.spawn(helperCommand(), {
    stdio: ['ignore', 'inherit', 'inherit'],
    windowsHide: true,
    serialization: 'advanced',
    ipc: (message: FromHelper) => helper.onMessage(message),
  })
  const helper: Helper = {
    pid: child.pid,
    send: (message) => child.send(message),
    end: () => {
      child.disconnect()
      const timer = setTimeout(helper.stop, END_WITHIN_MS)
      void child.exited.then(() => clearTimeout(timer))
    },
    stop: () => child.kill('SIGKILL'),
    exited: child.exited.then(
      () => `ended (${child.signalCode ?? `code ${child.exitCode}`})`,
    ),
    onMessage: () => {},
  }
  return helper
}
