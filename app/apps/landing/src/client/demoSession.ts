import { demoSessionLockName } from '../../../client/src/features/demo/demoSession'

const KEY = 'church-hub-demo-session'
/** A reloaded tab's lock frees within this; a duplicated tab's original never lets go. */
const CLAIM_MS = 1000

/** Holds the lock `name` for the page's life; false if another tab keeps it. */
function hold(name: string): Promise<boolean> {
  return new Promise((resolve) => {
    navigator.locks
      .request(name, { signal: AbortSignal.timeout(CLAIM_MS) }, () => {
        resolve(true)
        return new Promise<never>(() => {})
      })
      .catch(() => resolve(false))
  })
}

function kept(): string | null {
  try {
    return sessionStorage.getItem(KEY)
  } catch {
    return null
  }
}

function keep(session: string) {
  try {
    sessionStorage.setItem(KEY, session)
  } catch {
    // Storage blocked: a reload starts a new session.
  }
}

/** Web Locks (with a timeout) and BroadcastChannel: Safari 16 and every other. */
const tabsCanShare = () =>
  'locks' in navigator &&
  typeof BroadcastChannel !== 'undefined' &&
  typeof AbortSignal.timeout === 'function'

/**
 * This tab's demo session (docs/landing-demo.md): its demo serves the
 * screen opened in a tab of its own on a channel of the session's own.
 * The tab holds it for its life and keeps it across a reload, so that
 * screen joins the demo started anew; a tab copied from this one finds it
 * held and takes a new one. Null where tabs can't share a server.
 */
export async function claimDemoSession(): Promise<string | null> {
  if (!tabsCanShare()) return null
  const previous = kept()
  if (previous && (await hold(demoSessionLockName(previous)))) return previous
  const session = crypto.randomUUID()
  await hold(demoSessionLockName(session))
  keep(session)
  return session
}
