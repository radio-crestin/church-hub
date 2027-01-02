import { createHandoverTunnel } from '~/features/browser-server/service/handoverTunnel'
import { installTunnel, waitBeforeRetry } from '~/features/remote-access'
import type { Tunnel } from '~/features/remote-access/tunnel/createTunnel'
import { queryClient } from '~/provider/QueryClientProvider'
import { getStoredUserToken } from '~/service/api-url'
import { createLogger } from '~/utils/logger'
import { changeServer } from './changeServer'
import { setLookForPc, setPcSearch } from './pcSearch'
import { untilHandsFree, watchHands } from './untilHandsFree'

const logger = createLogger('app-runtime')

/** What the pages asked is still waiting for its answer until then (fetcher gives it 15 s). */
const ASKS_WAIT_MS = 12_000
/** Tries again after 1 s, 2 s, 4 s … at most 15 s. */
const RETRY_FIRST_MS = 1000
const RETRY_MAX_MS = 15_000

interface Behind {
  /** The address the pages know the computer by. */
  apiOrigin: string
  /** One try to reach the computer, ready to answer; it fails when it isn't. */
  connect: () => Promise<Tunnel>
  /** The app's traffic goes through this tunnel from now on. */
  use: (tunnel: Tunnel) => void
}

/** A request whose time is up ends at once, never sent once the computer is there. */
function untilStopped<T>(answer: Promise<T>, signal?: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    answer.then(resolve, reject)
    signal?.addEventListener('abort', () => reject(signal.reason), {
      once: true,
    })
  })
}

/** Tries `connect` until it works, sooner when the user asks (lookForPc). */
async function keepTrying(connect: () => Promise<Tunnel>): Promise<Tunnel> {
  let trying: Promise<Tunnel | null> | null = null
  const tryOnce = () => {
    trying ??= connect()
      .catch((error) => {
        logger.info('The church computer is not reachable from here', error)
        return null
      })
      .finally(() => {
        trying = null
      })
    return trying
  }
  let asked = () => {}
  setLookForPc(async () => {
    const found = tryOnce()
    asked()
    return (await found) !== null
  })
  for (let attempt = 0; ; attempt++) {
    const tunnel = await tryOnce()
    if (tunnel) return tunnel
    setPcSearch('notFound')
    await Promise.race([
      waitBeforeRetry(Math.min(RETRY_MAX_MS, RETRY_FIRST_MS * 2 ** attempt)),
      new Promise<void>((resolve) => {
        asked = resolve
      }),
    ])
  }
}

/**
 * The app opens before its church computer is reached: this device keeps no
 * copy of the church, so what the pages ask waits, and is answered once the
 * computer is there. One long in coming is said to be away, and tried again
 * until it answers; the pages are then drawn anew, where the user is, once
 * their hands are free.
 */
export async function connectBehindApp({
  apiOrigin,
  connect,
  use,
}: Behind): Promise<void> {
  watchHands()
  setPcSearch('looking')
  const waiting = createHandoverTunnel()
  const request: Tunnel['request'] = (message, signal) =>
    untilStopped(waiting.tunnel.request(message, signal), signal)
  installTunnel({ ...waiting.tunnel, request }, apiOrigin)

  const since = Date.now()
  const late = setTimeout(() => setPcSearch('notFound'), ASKS_WAIT_MS)
  const signedInAs = getStoredUserToken()
  const tunnel = await keepTrying(connect)
  clearTimeout(late)
  setLookForPc(null)
  use(tunnel)
  setPcSearch('found')
  logger.info('Connected to the church computer behind the app')
  // Signed in anew on the way: what waits was asked with the old sign-in.
  const answersAsked =
    Date.now() - since < ASKS_WAIT_MS && getStoredUserToken() === signedInAs
  if (answersAsked) return waiting.use(tunnel)

  void queryClient.refetchQueries({ type: 'active' })
  await untilHandsFree(new AbortController().signal)
  await changeServer(async () => {})
}
