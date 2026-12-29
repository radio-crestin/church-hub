import { type SocketCredentials, socketHolds } from './socketAuth'
import type { Permission } from '../service/users'
import { wsLogger } from '../utils/fileLogger'

/** Longer than socketHolds remembers an answer, so each look is a fresh one. */
const RECHECK_MS = 3000

/**
 * A stream can stay open for hours, so the account that opened it is looked
 * up while it does: signed out, turned off or without any of the permissions
 * it `needed`, `onLost` is called, once. Only who signed in with a token has
 * an account to look up. Returns the stop.
 */
export function watchAccess(
  credentials: SocketCredentials,
  needed: readonly Permission[],
  onLost: () => void,
): () => void {
  if (!credentials.tokens?.length) return () => {}
  let stopped = false
  const stop = () => {
    stopped = true
    clearInterval(timer)
  }
  const timer = setInterval(() => {
    socketHolds(credentials, needed).then(
      (held) => {
        if (held || stopped) return
        stop()
        onLost()
      },
      (error: unknown) =>
        wsLogger.error(`Could not look up a stream's account: ${error}`),
    )
  }, RECHECK_MS)
  return stop
}
