import type { ChangeNotice } from './committedChanges'
import { createHeardNotices } from './heardNotices'
import { noteChanges, takeChangeNotice } from './noticedChanges'
import { describe, expect, test } from 'bun:test'
import { routeMeshMessage } from '../../live-mesh/routeMeshMessage'
import type { PeerClaims } from '../../live-mesh/types'

/**
 * Which change notices a device acts on (T-3044): a peer's wrong notice for
 * a write never stands in for the right one, and only devices that may
 * write tell of writes over the mesh. These are what no e2e can provoke.
 */
const notice = (seq: number, key = `log/${seq}.json.gz`): ChangeNotice => ({
  seq,
  prevSeq: seq - 1,
  segment: { seq, key },
})

describe('notices heard', () => {
  test('the same notice twice is one; another for the same seq is another', () => {
    const heard = createHeardNotices()
    heard.remember(notice(11))
    expect(heard.has(notice(11))).toBe(true)
    expect(heard.has(notice(11, 'log/wrong.json.gz'))).toBe(false)
    expect(heard.has({ ...notice(11), prevSeq: 3 })).toBe(false)
  })
})

describe('the notice a cycle starts from', () => {
  test('for the same write, the backend’s over a peer’s, never the other way', () => {
    noteChanges(notice(11, 'log/wrong.json.gz'), 'peer')
    noteChanges(notice(11), 'backend')
    noteChanges(notice(11, 'log/other.json.gz'), 'peer')
    expect(takeChangeNotice()).toEqual(notice(11))
    expect(takeChangeNotice()).toBeNull()
  })

  test('a newer write wins, whoever told it', () => {
    noteChanges(notice(11), 'backend')
    noteChanges(notice(12), 'peer')
    expect(takeChangeNotice()).toEqual(notice(12))
  })
})

describe('notices over the mesh', () => {
  const claims = (canControl: boolean, isServer = false): PeerClaims => ({
    v: 1,
    churchId: 'church',
    peerId: 'peer-1',
    isServer,
    canControl,
    exp: Date.now() + 60_000,
  })
  const changes = { type: 'changes' as const, ...notice(11) }

  test('a viewer’s device has none to tell', () => {
    expect(routeMeshMessage(changes, claims(false), false).deliver).toBeNull()
  })

  test('a device that may write, or the PC, tells them', () => {
    expect(
      routeMeshMessage(changes, claims(true), false).deliver,
    ).not.toBeNull()
    expect(
      routeMeshMessage(changes, claims(false, true), false).deliver,
    ).not.toBeNull()
  })
})
