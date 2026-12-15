import type { Bindings, SyncReadiness } from '../types'
import { probeConditionalWrites, syncBuckets } from '../sync/probeConditionalWrites'

export interface SyncGuardTiming {
  /** Waits before each new probe after a failed one, while sync is starting. */
  retryDelaysMs: number[]
  /** One probe's deadline: a store that never answers fails it, not hangs it. */
  attemptTimeoutMs: number
  /** Once every startup probe has failed: the wait between later probes. */
  recheckMs: number
}

const TIMING: SyncGuardTiming = {
  retryDelaysMs: [2_000, 10_000, 30_000],
  attemptTimeoutMs: 20_000,
  recheckMs: 5 * 60_000,
}

/** A wait that never keeps the process alive on its own. */
const sleep = (ms: number) =>
  new Promise((resolve) => setTimeout(resolve, ms).unref?.())

/** What went wrong on any sync bucket, within the deadline: nothing when conditional writes work. */
async function probeAll(env: Bindings, buckets: string[], timeoutMs: number): Promise<string[]> {
  const signal = AbortSignal.timeout(timeoutMs)
  try {
    const results = await Promise.all(
      buckets.map((name) => probeConditionalWrites(env, name, signal))
    )
    return results.flat()
  } catch (error) {
    if (signal.aborted) return [`no answer within ${timeoutMs / 1000} s`]
    return [`probe failed: ${(error as Error).message}`]
  }
}

/**
 * Probes the sync buckets for conditional writes at startup, again after
 * each delay while it fails, and hands out the bindings each request runs
 * with: until a probe passes they lack SYNC_SECRET, and SYNC_READINESS tells
 * /health/ready where the probe stands, so /sync answers its own 503
 * not_configured (CORS and all), and a store that would let concurrent
 * writers overwrite each other is never written to. Every probe has a
 * deadline, so startup ends within a bounded time either way. Once every
 * startup probe has failed, the backend serves without sync (`disabled`:
 * ready, since signaling, sign-in and live rooms don't need it) and keeps
 * probing every `recheckMs`, so a store that comes back enables sync
 * without a restart.
 */
export function createSyncGuard(env: Bindings, timing: SyncGuardTiming = TIMING): () => Bindings {
  const buckets = syncBuckets(env)
  if (!env.SYNC_SECRET || !env.S3_ENDPOINT || buckets.length === 0) {
    const off: Bindings = { ...env, SYNC_READINESS: 'off' }
    return () => off
  }
  let readiness: SyncReadiness = 'starting'
  const startupDelays = [0, ...timing.retryDelaysMs]

  const probe = async (label: string): Promise<boolean> => {
    const startedAt = Date.now()
    const failures = await probeAll(env, buckets, timing.attemptTimeoutMs)
    const took = `${Date.now() - startedAt} ms`
    if (failures.length === 0) {
      readiness = 'enabled'
      console.log(`[sync] conditional writes verified (${label}, ${took}): sync enabled`)
      return true
    }
    console.warn(`[sync] conditional-write probe failed (${label}, ${took}): ${failures.join('; ')}`)
    return false
  }

  void (async () => {
    for (const [index, delay] of startupDelays.entries()) {
      await sleep(delay)
      if (await probe(`probe ${index + 1} of ${startupDelays.length}`)) return
    }
    readiness = 'disabled'
    console.error(
      `[sync] every startup probe failed: sync disabled, probing again every ${timing.recheckMs / 1000} s`
    )
    while (readiness === 'disabled') {
      await sleep(timing.recheckMs)
      await probe('recheck')
    }
  })()

  return () =>
    readiness === 'enabled'
      ? { ...env, SYNC_READINESS: readiness }
      : { ...env, SYNC_SECRET: undefined, SYNC_READINESS: readiness }
}
