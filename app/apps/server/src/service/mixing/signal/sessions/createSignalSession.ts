import { randomBytes } from 'node:crypto'

import { removeExpired, upsertSignalSession } from './signalSessionStore'
import type { SignalSession, SignalStep } from './types'
import type { SignalSpec } from '../testSignal/signalKinds'

/** A page lives three hours, like an invite link. */
const LIFETIME_MS = 3 * 60 * 60 * 1000

export interface NewSignalSession {
  title: string
  signal: SignalSpec
  steps: SignalStep[]
  allowOwnFile?: boolean
}

/** Starts a test-signal page; its id (96 random bits) is the page's only key. */
export function createSignalSession(
  input: NewSignalSession,
  now = new Date(),
): SignalSession {
  if (input.steps.length === 0)
    throw new Error('Give at least one mic to walk to')
  removeExpired(now.getTime())
  const session: SignalSession = {
    id: randomBytes(12).toString('hex'),
    title: input.title,
    signal: input.signal,
    steps: input.steps,
    step: 0,
    status: 'active',
    results: [],
    allowOwnFile: input.allowOwnFile ?? true,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    expiresAtMs: now.getTime() + LIFETIME_MS,
  }
  upsertSignalSession(session)
  return session
}
