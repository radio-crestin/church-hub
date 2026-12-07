import type { Bindings, SyncReadiness } from '../types'
import { probeConditionalWrites, syncBuckets } from '../sync/probeConditionalWrites'

/** Waits before each new probe after a failed one: a passing retry enables sync. */
const RETRY_DELAYS_MS = [2_000, 10_000, 30_000]

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** What went wrong on any sync bucket: nothing when conditional writes work. */
async function probeAll(env: Bindings, buckets: string[]): Promise<string[]> {
  try {
    const results = await Promise.all(buckets.map((name) => probeConditionalWrites(env, name)))
    return results.flat()
  } catch (error) {
    return [`probe failed: ${(error as Error).message}`]
  }
}

/**
 * Probes the sync buckets for conditional writes at startup, again after
 * each delay while it fails, and hands out the bindings each request runs
 * with: until a probe passes (or for good, if every one fails) they lack
 * SYNC_SECRET, and SYNC_READINESS tells /health/ready where the probe
 * stands, so /sync answers its own 503 not_configured (CORS and all), and a
 * store that would let concurrent writers overwrite each other is never
 * written to.
 */
export function createSyncGuard(
  env: Bindings,
  retryDelaysMs: number[] = RETRY_DELAYS_MS
): () => Bindings {
  const buckets = syncBuckets(env)
  if (!env.SYNC_SECRET || !env.S3_ENDPOINT || buckets.length === 0) {
    const off: Bindings = { ...env, SYNC_READINESS: 'off' }
    return () => off
  }
  let readiness: SyncReadiness = 'starting'
  void (async () => {
    for (const delay of [0, ...retryDelaysMs]) {
      await sleep(delay)
      const failures = await probeAll(env, buckets)
      if (failures.length === 0) {
        readiness = 'enabled'
        console.log('[sync] conditional writes verified')
        return
      }
      console.warn(`[sync] the bucket refuses safe writes: ${failures.join('; ')}`)
    }
    readiness = 'disabled'
    console.error('[sync] every conditional-write probe failed, sync disabled')
  })()
  return () =>
    readiness === 'enabled'
      ? { ...env, SYNC_READINESS: readiness }
      : { ...env, SYNC_SECRET: undefined, SYNC_READINESS: readiness }
}
