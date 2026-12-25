import { listOwnerChurches } from './ownerChurches'
import {
  isOwnerSessionCaller,
  type OwnerSession,
  requireOwnerSession,
  setOwnerSession,
} from './ownerSession'
import { afterEach, describe, expect, test } from 'bun:test'
import type { RequestContext } from '../../../middleware/types'

/**
 * The owner's Google session acts for whoever signed in for it on this PC,
 * checked where its ticket is read: a session that changed while a request
 * ran is checked as it is then, and without a session nothing goes. No e2e
 * can swap the session in the middle of a request; this guards it.
 */
const user = (userId: number): RequestContext => ({ authType: 'user', userId })
const pcWindow: RequestContext = { authType: 'app' }

const sessionOf = (signedInBy: number | null): OwnerSession => ({
  ticket: `cho_ticket-of-${signedInBy}`,
  serviceUrl: 'https://service.example',
  email: 'owner@example.com',
  expiresAt: Math.floor(Date.now() / 1000) + 3600,
  signedInBy,
})

afterEach(() => setOwnerSession(null))

describe('the owner session', () => {
  test('acts for whoever signed in for it: a user, or the PC’s own window', () => {
    setOwnerSession(sessionOf(1))
    expect(requireOwnerSession(user(1)).ticket).toBe('cho_ticket-of-1')
    expect(() => requireOwnerSession(user(2))).toThrow('owner_only')
    expect(() => requireOwnerSession(pcWindow)).toThrow('owner_only')

    setOwnerSession(sessionOf(null))
    expect(requireOwnerSession(pcWindow).ticket).toBe('cho_ticket-of-null')
    expect(() => requireOwnerSession(user(1))).toThrow('owner_only')
  })

  test('without a session, nothing acts as the owner', async () => {
    expect(() => requireOwnerSession(user(1))).toThrow('owner_only')
    expect(() => requireOwnerSession(pcWindow)).toThrow('owner_only')
    expect(isOwnerSessionCaller(pcWindow)).toBe(false)
    await expect(listOwnerChurches(pcWindow)).rejects.toThrow('owner_only')
  })

  test('a session that changed while a request ran is checked as it is when its ticket is read', async () => {
    // User 2's own session when their request came in: the route lets it on…
    setOwnerSession(sessionOf(2))
    expect(isOwnerSessionCaller(user(2))).toBe(true)
    // …then the owner signs in before the request reads the ticket.
    setOwnerSession(sessionOf(1))
    expect(() => requireOwnerSession(user(2))).toThrow('owner_only')
    await expect(listOwnerChurches(user(2))).rejects.toThrow('owner_only')
  })
})
