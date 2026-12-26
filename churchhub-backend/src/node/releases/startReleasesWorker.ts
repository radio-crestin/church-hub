import { fork } from 'node:child_process'
import { once } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { readReleaseSettings } from './releaseSettings'

/** In the container the whole server is one file, and this process's another next to it. */
const ENTRY = import.meta.url.endsWith('.ts') ? './releasesWorker.ts' : './releases-worker.mjs'
/** Building the song site's files takes about half of it. */
const MAX_HEAP_MB = 512
const RESTART_MS = 15 * 60 * 1000

/**
 * On Church Hub's own hub: starts the process that keeps its copies of the
 * app's releases up to date, and again a while after it ends. A process of
 * its own, not a thread: a thread out of memory takes the hub down with it.
 */
export async function startReleasesWorker(): Promise<void> {
  const settings = readReleaseSettings(process.env)
  if (!settings) return
  console.log(`[releases] copied from ${settings.downloads}, checked every ${settings.checkEveryMs / 1000} s`)
  for (;;) {
    const worker = fork(fileURLToPath(new URL(ENTRY, import.meta.url).href), {
      execArgv: [`--max-old-space-size=${MAX_HEAP_MB}`],
    })
    const why = await once(worker, 'exit').then(
      ([code, signal]) => signal ?? `code ${code}`,
      (error: Error) => error.message
    )
    console.error(`[releases] the copying stopped (${why}), and starts again in ${RESTART_MS / 60_000} minutes`)
    await sleep(RESTART_MS)
  }
}
