import { describe, expect, test } from 'bun:test'
import { signPeerTicket } from '../src/live/signPeerTicket'
import { verifyPeerTicket } from '../src/live/verifyPeerTicket'
import { peerTicketKey } from '../src/live/peerTicketKey'
import type { PeerInfo } from '../src/live/types'
import { toBase64url } from '../src/sync/owner/base64url'
import { call, church, follow, type LiveEvent, live, put, send, useLiveHarness } from './support/liveHarness'

/**
 * The live mesh (T-3044, PR 2): pages and the PC that run WebRTC join the
 * church's mesh on the live stream (`?mesh=1`), get the other peers, a
 * ticket signed by the backend and the STUN servers, and signal each other
 * through the backend; every live stream hears of each /sync write.
 * Run with `bun test` from churchhub-backend/.
 */
useLiveHarness()

const SECRET = 'test-sync-secret'
const PEER: PeerInfo = {
  peerId: 'peer-aaaaaaaaaaaa',
  deviceId: 'device-1',
  userId: 'operator',
  isServer: false,
  canControl: true,
}

/** The events of a stream until (and with) the first one named `event`. */
async function until(stream: { next(): Promise<LiveEvent> }, event: string) {
  for (;;) {
    const next = await stream.next()
    if (next.event === event) return next.data
  }
}

describe('peer tickets', () => {
  test('a ticket verifies for its church and peer, with the backend’s claims', async () => {
    const { publicKey } = await peerTicketKey(SECRET)
    const ticket = await signPeerTicket(SECRET, 'church-1', PEER)
    const claims = await verifyPeerTicket(ticket, publicKey, { churchId: 'church-1', peerId: PEER.peerId })
    expect(claims).toMatchObject({ v: 1, churchId: 'church-1', ...PEER })
    expect(claims!.exp).toBeGreaterThan(Date.now() + 9 * 60_000)
  })

  test('the same secret gives the same key, as on every replica', async () => {
    expect((await peerTicketKey(SECRET)).publicKey).toBe((await peerTicketKey(`${SECRET}`)).publicKey)
    expect((await peerTicketKey('another-secret')).publicKey).not.toBe((await peerTicketKey(SECRET)).publicKey)
  })

  test('forged, expired, another church’s or another peer’s tickets are refused', async () => {
    const { publicKey } = await peerTicketKey(SECRET)
    const expected = { churchId: 'church-1', peerId: PEER.peerId }
    const ticket = await signPeerTicket(SECRET, 'church-1', PEER)
    const [, signature] = ticket.split('.')
    const forgedClaims = toBase64url(JSON.stringify({ v: 1, churchId: 'church-1', ...PEER, isServer: true, exp: Date.now() + 60_000 }))
    const otherKeys = await signPeerTicket('another-secret', 'church-1', PEER)

    for (const [refused, against, now] of [
      [`${forgedClaims}.${signature}`, expected, Date.now()],
      [otherKeys, expected, Date.now()],
      [ticket, expected, Date.now() + 11 * 60_000],
      [ticket, { ...expected, churchId: 'church-2' }, Date.now()],
      [ticket, { ...expected, peerId: 'peer-bbbbbbbbbbbb' }, Date.now()],
      ['not-a-ticket', expected, Date.now()],
      [`${ticket}.extra`, expected, Date.now()],
    ] as const) {
      expect(await verifyPeerTicket(refused, publicKey, against, now)).toBeNull()
    }
  })

  test('GET /live/ticket-key answers the public key, cacheable', async () => {
    const response = await call('/live/ticket-key')
    expect(response.status).toBe(200)
    expect(response.headers.get('Cache-Control')).toBe('public, max-age=3600')
    expect(await response.json()).toEqual({ ticketKey: (await peerTicketKey(SECRET)).publicKey })
  })
})

describe('mesh peers', () => {
  test('a mesh hello has the other peers, its ticket, the key and STUN only; plain streams are not peers', async () => {
    const { churchId, pc, operator, viewer } = await church()
    const plain = await follow(churchId, viewer)
    await plain.next()
    const first = await follow(churchId, pc, '?mesh=1')
    const firstHello = await first.next()
    const second = await follow(churchId, operator, '?mesh=1')
    const hello = (await second.next()).data

    expect(hello.peers).toEqual([
      expect.objectContaining({ peerId: firstHello.data.peerId, isServer: true, canControl: true }),
    ])
    expect(hello.iceServers).toEqual([{ urls: expect.any(Array) }])
    const claims = await verifyPeerTicket(String(hello.ticket), String(hello.ticketKey), {
      churchId,
      peerId: String(hello.peerId),
    })
    expect(claims).toMatchObject({ churchId, userId: 'operator', isServer: false, canControl: true })

    // The PC's stream hears the operator join; the plain one never hears of peers.
    expect(await until(first, 'peer-join')).toMatchObject({ peerId: hello.peerId, userId: 'operator' })
    await second.cancel()
    expect(await until(first, 'peer-leave')).toEqual({ peerId: hello.peerId })
    await put(churchId, operator, { slide: 1 })
    expect((await plain.next()).event).toBe('state')
    await first.cancel()
    await plain.cancel()
  })

  test('a viewer’s ticket says it can’t control', async () => {
    const { churchId, viewer } = await church()
    const stream = await follow(churchId, viewer, '?mesh=1')
    const hello = (await stream.next()).data
    const claims = await verifyPeerTicket(String(hello.ticket), String(hello.ticketKey), {
      churchId,
      peerId: String(hello.peerId),
    })
    expect(claims).toMatchObject({ userId: 'viewer', canControl: false })
    await stream.cancel()
  })

  test('30 mesh peers at most; plain streams are not counted', async () => {
    const { churchId, viewer } = await church()
    const streams = []
    for (let i = 0; i < 30; i++) streams.push(await follow(churchId, viewer, '?mesh=1'))
    const refused = await call(`/live/churches/${churchId}/stream?mesh=1`, {}, viewer)
    expect(refused.status).toBe(429)
    expect(await refused.json()).toMatchObject({ code: 'too_many_peers' })
    const plain = await follow(churchId, viewer)
    expect((await plain.next()).event).toBe('hello')
    for (const stream of [...streams, plain]) await stream.cancel()
  })

  test('a ticket is refreshed for the caller’s own mesh stream only', async () => {
    const { churchId, operator, viewer } = await church()
    const stream = await follow(churchId, operator, '?mesh=1')
    const { peerId, ticketKey } = (await stream.next()).data
    const fresh = await send(`/live/churches/${churchId}/ticket`, 'POST', operator, { peerId })
    expect(fresh.status).toBe(200)
    const { ticket } = (await fresh.json()) as { ticket: string }
    expect(await verifyPeerTicket(ticket, String(ticketKey), { churchId, peerId: String(peerId) })).not.toBeNull()
    expect((await send(`/live/churches/${churchId}/ticket`, 'POST', viewer, { peerId })).status).toBe(403)
    expect((await send(`/live/churches/${churchId}/ticket`, 'POST', operator, { peerId: 'nobody-here' })).status).toBe(403)
    await stream.cancel()
  })
})

describe('the signal relay', () => {
  test('a signal reaches its peer only, from the backend’s record of the sender', async () => {
    const { churchId, pc, operator, viewer } = await church()
    const target = await follow(churchId, pc, '?mesh=1')
    const targetId = (await target.next()).data.peerId
    const sender = await follow(churchId, viewer, '?mesh=1')
    const senderId = (await sender.next()).data.peerId
    const bystander = await follow(churchId, operator, '?mesh=1')
    await bystander.next()

    const delivered = await send(`/live/churches/${churchId}/signal`, 'POST', viewer, {
      from: senderId,
      to: targetId,
      data: { sdp: 'offer', from: { canControl: true } },
    })
    expect(delivered.status).toBe(204)
    const signal = await until(target, 'signal')
    expect(signal).toEqual({
      from: { peerId: senderId, deviceId: expect.any(String), userId: 'viewer', isServer: false, canControl: false },
      data: { sdp: 'offer', from: { canControl: true } },
    })

    // The bystander joined last: its next event is the PUT below, not the signal.
    await put(churchId, operator, {})
    expect((await bystander.next()).event).toBe('state')
    for (const stream of [target, sender, bystander]) await stream.cancel()
  })

  test('`from` must be the caller’s own mesh stream (403), `to` a peer of the church (404)', async () => {
    const { churchId, pc, viewer } = await church()
    const other = await church()
    const pcStream = await follow(churchId, pc, '?mesh=1')
    const pcId = (await pcStream.next()).data.peerId
    const viewerStream = await follow(churchId, viewer, '?mesh=1')
    const viewerId = (await viewerStream.next()).data.peerId
    const strangerChurch = await follow(other.churchId, other.pc, '?mesh=1')
    const elsewhere = (await strangerChurch.next()).data.peerId
    const signal = (body: object) => send(`/live/churches/${churchId}/signal`, 'POST', viewer, body)

    const posing = await signal({ from: pcId, to: viewerId, data: {} })
    expect(posing.status).toBe(403)
    const unknown = await signal({ from: viewerId, to: 'peer-not-here', data: {} })
    expect(unknown.status).toBe(404)
    expect(await unknown.json()).toMatchObject({ code: 'no_such_peer' })
    expect((await signal({ from: viewerId, to: elsewhere, data: {} })).status).toBe(404)
    expect((await signal({ from: viewerId, to: pcId, data: 'text' })).status).toBe(400)
    expect((await signal({ from: viewerId, to: pcId, data: { blob: 'x'.repeat(17 * 1024) } })).status).toBe(413)
    for (const stream of [pcStream, viewerStream, strangerChurch]) await stream.cancel()
  })
})

describe('change-log notices', () => {
  test('every live stream hears of a /sync write, as its answer says', async () => {
    const { churchId, pc, viewer } = await church()
    const plain = await follow(churchId, viewer)
    await plain.next()

    const uuid = `song-${crypto.randomUUID()}`
    const response = await send(`/sync/churches/${churchId}/changes`, 'POST', pc, {
      changes: [{ type: 'song', uuid, op: 'upsert', baseVersion: 0, author: null, data: { uuid } }],
    })
    expect(response.status).toBe(200)
    const answer = (await response.json()) as { seq: number; prevSeq: number; segment: { seq: number; key: string } }
    expect(answer.prevSeq).toBe(answer.seq - 1)
    expect(answer.segment).toEqual({ seq: answer.seq, key: expect.stringMatching(/^log\/\d+-/) })

    const notice = await until(plain, 'changes')
    expect(notice).toEqual({
      seq: answer.seq,
      prevSeq: answer.prevSeq,
      segment: answer.segment,
      deviceId: expect.any(String),
    })
    await plain.cancel()
  })

  test('a write that moves the path names no segment', async () => {
    const { churchId, pc, viewer } = await church()
    const plain = await follow(churchId, viewer)
    await plain.next()
    const response = await send(`/sync/churches/${churchId}/changes`, 'POST', pc, {
      changes: [{ type: 'user', uuid: 'stranger', op: 'delete', baseVersion: 1, author: null, deletedAt: 1 }],
    })
    expect(response.status).toBe(200)
    const answer = (await response.json()) as { segment: unknown }
    expect(answer.segment).toBeNull()
    expect(await until(plain, 'changes')).toMatchObject({ segment: null })
    await plain.cancel()
  })
})

test('the sync document lists the mesh routes', async () => {
  const doc = (await (await call('/sync/openapi.json')).json()) as { paths: Record<string, unknown> }
  for (const path of ['/live/churches/{churchId}/signal', '/live/churches/{churchId}/ticket', '/live/ticket-key']) {
    expect(doc.paths[path]).toBeDefined()
  }
})
