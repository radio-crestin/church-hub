/**
 * Long work (a publish, an upload) run one job at a time per key: running it
 * again while it runs joins the job already running instead of starting a
 * second one. Routes start it in the background and answer at once, so no
 * request waits longer than the server keeps it open; the job's state is
 * read with `isRunning`.
 */
export function createJobRunner<Key, Result>() {
  const jobs = new Map<Key, Promise<Result>>()
  return {
    /** Runs `work` for `key`, or returns the job already running for it. */
    run(key: Key, work: () => Promise<Result>): Promise<Result> {
      const running = jobs.get(key)
      if (running) return running
      const job = work().finally(() => jobs.delete(key))
      jobs.set(key, job)
      return job
    },
    isRunning: (key: Key): boolean => jobs.has(key),
    /** Waits for `key`'s job to end, if one runs; never throws. */
    async ended(key: Key): Promise<void> {
      await jobs.get(key)?.catch(() => undefined)
    },
  }
}
