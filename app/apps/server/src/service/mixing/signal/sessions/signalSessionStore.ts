import { toSignalPageView } from './toSignalPageView'
import type { PhoneState, SignalEvent, SignalSession } from './types'
import { MixingConflictError } from '../../console/mixingErrors'
import { mixingLogger } from '../../logger'
import { emitMixingEvent } from '../../mixingEvents'

type Listener = (event: SignalEvent) => void

interface Entry {
  session: SignalSession
  phone: PhoneState | null
  listeners: Set<Listener>
  /** The one check running on it: aborted when the session ends or expires. */
  check: AbortController | null
  expiry: ReturnType<typeof setTimeout>
}

/**
 * The phone test-signal sessions, in memory: they live three hours, and the
 * agent, the page and the app all reach them in this one process, so a change
 * is pushed to whoever listens instead of being written and polled.
 */
const entries = new Map<string, Entry>()

const ID = /^[0-9a-f]{24}$/

function entryOf(id: string): Entry | null {
  if (!ID.test(id)) return null
  const entry = entries.get(id)
  if (!entry) return null
  if (entry.session.expiresAtMs <= Date.now()) {
    expire(id, entry)
    return null
  }
  return entry
}

/** A live session, or null when its id is unknown or it expired. */
export function findSignalSession(id: string): SignalSession | null {
  return entryOf(id)?.session ?? null
}

/** The phone's last action in a session, or null. */
export function findPhoneState(id: string): PhoneState | null {
  return entryOf(id)?.phone ?? null
}

/** Every live session, newest first. */
export function liveSignalSessions(): SignalSession[] {
  removeExpired()
  return [...entries.values()]
    .map((entry) => entry.session)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

/** Saves a session (new or changed) and tells its page and the app; an ended one stops its check. */
export function upsertSignalSession(session: SignalSession): void {
  const entry = entries.get(session.id)
  if (entry) entry.session = session
  else {
    const expiry = setTimeout(
      () => {
        const expiring = entries.get(session.id)
        if (expiring) expire(session.id, expiring)
      },
      Math.max(0, session.expiresAtMs - Date.now()),
    )
    expiry.unref?.()
    entries.set(session.id, {
      session,
      phone: null,
      listeners: new Set(),
      check: null,
      expiry,
    })
  }
  if (session.status !== 'active') entries.get(session.id)?.check?.abort()
  notify(session.id)
}

/**
 * Starts the one check a session runs at a time: its signal aborts when the
 * session ends or expires. A second check would clear the first one's meters
 * when its own window ended, so it is refused.
 */
export function beginSignalCheck(id: string): AbortController {
  const entry = entryOf(id)
  if (!entry) throw new MixingConflictError('This signal page has expired')
  if (entry.check)
    throw new MixingConflictError(
      'A check is already running on this signal page: wait for it to finish, or end the page with signal_phone_update',
    )
  entry.check = new AbortController()
  return entry.check
}

/** Ends a check begun with beginSignalCheck. */
export function endSignalCheck(id: string, check: AbortController): void {
  const entry = entries.get(id)
  if (entry?.check === check) entry.check = null
}

/** Saves what the phone did and tells whoever waits for it. */
export function upsertPhoneState(id: string, phone: PhoneState): void {
  const entry = entryOf(id)
  if (!entry) return
  entry.phone = phone
  notify(id)
}

/** Listens to one session's changes and live level; returns the unsubscribe. */
export function onSignalSession(id: string, listener: Listener): () => void {
  const entry = entryOf(id)
  if (!entry) return () => {}
  entry.listeners.add(listener)
  return () => entry.listeners.delete(listener)
}

/** The mic's level as the console hears it now, for its page. */
export function pushSignalLevel(id: string, db: number): void {
  const entry = entryOf(id)
  if (entry) send(entry, { type: 'level', db })
}

function notify(id: string): void {
  const entry = entries.get(id)
  if (!entry) return
  send(entry, {
    type: 'state',
    view: toSignalPageView(entry.session, entry.phone),
  })
  emitMixingEvent({ type: 'signal' })
}

function send(entry: Entry, event: SignalEvent): void {
  for (const listener of entry.listeners) {
    try {
      listener(event)
    } catch (error) {
      mixingLogger.error('A signal page listener failed', {
        error: String(error),
      })
    }
  }
}

/** Forgets the expired sessions. */
export function removeExpired(now = Date.now()): void {
  for (const [id, entry] of entries) {
    if (entry.session.expiresAtMs <= now) expire(id, entry)
  }
}

/** An expired session: its check stops, its open pages hear it and close, and it is forgotten. */
function expire(id: string, entry: Entry): void {
  clearTimeout(entry.expiry)
  entry.check?.abort()
  entries.delete(id)
  send(entry, { type: 'expired' })
  entry.listeners.clear()
  emitMixingEvent({ type: 'signal' })
}
