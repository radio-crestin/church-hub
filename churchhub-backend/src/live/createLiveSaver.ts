import type { LiveRecord } from './types'

/** After a failed save (the bucket down), the next try waits this long. */
const RETRY_AFTER_ERROR_MS = 2_000
/** Conditional writes lost in a row before a save counts as failed. */
const MAX_CONFLICTS = 5

/** Saves one church's live state as it changes. */
export interface LiveSaver {
  /** The live state changed: save it soon. */
  changed(): void
  /** Saves now what is not saved yet; resolves once saved (or the save failed). */
  flush(): Promise<void>
  /** Nothing waits to be saved, and no save is on its way. */
  idle(): boolean
}

export interface LiveSaverOptions {
  /** The object's ETag when it was read (null: there is none yet). */
  etag: string | null
  /** The newest state, at the moment a write starts. */
  latest: () => LiveRecord
  read: () => Promise<{ record: LiveRecord; etag: string } | null>
  /** The new ETag, or null when the condition failed (412). */
  write: (record: LiveRecord, etag: string | null) => Promise<string | null>
  /** Another writer (replica) saved a newer state than ours: take it. */
  adopt: (record: LiveRecord) => void
  /** At most one write starts in each interval. */
  intervalMs: number
}

/**
 * Saves the state "in real time" without a write per change: at most one
 * write in flight, and none within `intervalMs` of the last one's start; a
 * change arriving meanwhile is merged into the next write, which always
 * carries the newest state, so the last one is never dropped. Writes are
 * conditional on the ETag last written or read: a lost one reads the object
 * again, adopts a newer seq found there, else writes again on its ETag.
 */
export function createLiveSaver(options: LiveSaverOptions): LiveSaver {
  let etag = options.etag
  let dirty = false
  let notBefore = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let running: Promise<boolean> | null = null

  async function save(record: LiveRecord): Promise<void> {
    for (let attempt = 0; attempt < MAX_CONFLICTS; attempt++) {
      const written = await options.write(record, etag)
      if (written !== null) {
        etag = written
        return
      }
      const stored = await options.read()
      etag = stored?.etag ?? null
      if (stored && stored.record.seq > record.seq) return options.adopt(stored.record)
    }
    throw new Error(`lost ${MAX_CONFLICTS} conditional writes in a row`)
  }

  function start(): Promise<boolean> {
    dirty = false
    notBefore = Date.now() + options.intervalMs
    const saving = save(options.latest())
      .then(
        () => true,
        (error: Error) => {
          console.error('[live] saving a live state failed, retrying:', error.message)
          dirty = true
          notBefore = Date.now() + RETRY_AFTER_ERROR_MS
          return false
        }
      )
      .finally(() => {
        running = null
        schedule()
      })
    running = saving
    return saving
  }

  function schedule(): void {
    if (!dirty || running || timer) return
    timer = setTimeout(() => {
      timer = undefined
      void start()
    }, Math.max(0, notBefore - Date.now()))
  }

  return {
    changed() {
      dirty = true
      schedule()
    },
    async flush() {
      while (running || dirty) {
        if (timer !== undefined) clearTimeout(timer)
        timer = undefined
        if (!(await (running ?? start()))) return
      }
    },
    idle: () => !dirty && !running && timer === undefined,
  }
}
