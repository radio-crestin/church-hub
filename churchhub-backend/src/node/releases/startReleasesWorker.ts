import { fileURLToPath } from 'node:url'
import { Worker } from 'node:worker_threads'
import { readReleaseSettings } from './releaseSettings'

/** In the container the whole server is one file, and this thread's another next to it. */
const ENTRY = import.meta.url.endsWith('.ts') ? './releasesWorker.ts' : './releases-worker.mjs'
/** Building the song site's files takes about half of it; past it the thread ends, not the hub. */
const MAX_HEAP_MB = 640
const RESTART_MS = 60 * 60 * 1000

/**
 * On Church Hub's own hub: starts the thread that keeps its copies of the
 * app's releases up to date, and again an hour after it ends. A trouble in
 * it never touches the hub's other work.
 */
export function startReleasesWorker(): void {
  const settings = readReleaseSettings(process.env)
  if (!settings) return
  console.log(`[releases] copied from ${settings.downloads}, checked every ${settings.checkEveryMs / 1000} s`)
  const start = () => {
    const worker = new Worker(fileURLToPath(new URL(ENTRY, import.meta.url).href), {
      resourceLimits: { maxOldGenerationSizeMb: MAX_HEAP_MB },
    })
    worker.on('error', (error) => console.error('[releases] the copying stopped:', error))
    worker.on('exit', () => setTimeout(start, RESTART_MS).unref())
    worker.unref()
  }
  start()
}
