import { toSignalPageView } from './toSignalPageView'
import type { PhoneState, SignalEvent, SignalSession } from './types'
import { mixingLogger } from '../../logger'
import { emitMixingEvent } from '../../mixingEvents'

type Listener = (event: SignalEvent) => void

interface Entry {
  session: SignalSession
  phone: PhoneState | null
  listeners: Set<Listener>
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
    entries.delete(id)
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

/** Saves a session (new or changed) and tells its page and the app. */
export function upsertSignalSession(session: SignalSession): void {
  const entry = entries.get(session.id)
  if (entry) entry.session = session
  else entries.set(session.id, { session, phone: null, listeners: new Set() })
  notify(session.id)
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
    if (entry.session.expiresAtMs <= now) entries.delete(id)
  }
}
