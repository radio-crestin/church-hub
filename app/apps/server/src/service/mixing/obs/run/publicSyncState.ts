import { syncState } from './syncState'

/** What the phone's flash page may read about its test (by its token): how it went, nothing about OBS. */
export function publicSyncState(token: string) {
  const { run } = syncState()
  if (!run || run.token !== token) return null
  return {
    status: run.status,
    error: run.error ?? null,
    cameras:
      run.results?.map((r) => ({
        name: r.name,
        delayMs: r.delayMs,
        problem: r.problem ?? null,
      })) ?? [],
  }
}
