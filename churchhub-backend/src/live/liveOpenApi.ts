/**
 * The OpenAPI paths and schemas of the live presentation state (/live/*,
 * src/routes/live.ts), merged into the service's document (sync/openapi.ts).
 */
const error = (description: string) => ({
  description,
  content: {
    'application/json': { schema: { $ref: '#/components/schemas/Error' } },
  },
})

const churchId = { name: 'churchId', in: 'path', required: true, schema: { type: 'string' } }
const snapshot = {
  description: 'The live snapshot',
  content: { 'application/json': { schema: { $ref: '#/components/schemas/LiveSnapshot' } } },
}
const common = {
  '401': error('Missing, invalid or revoked token (unauthorized)'),
  '409': error('Another PC holds the church server’s token (server_in_use, the church PC only)'),
  '503': error('Sync is not configured (not_configured), or not the Node runtime (not_available)'),
}
const serverOnly = error('Not the church server (forbidden)')
const rateLimited = error('Too many calls (rate_limited); Retry-After says when to try again')

const writer = {
  type: 'object',
  properties: {
    deviceId: { type: 'string' },
    isServer: { type: 'boolean', description: 'The church PC' },
    peerId: { type: ['string', 'null'], description: 'The writer’s stream connection, if it named one' },
  },
  required: ['deviceId', 'isServer', 'peerId'],
}

export const liveSchemas = {
  PeerInfo: {
    type: 'object',
    description: 'A mesh peer (a stream opened with `?mesh=1`), as the backend checked it; never which device or user is behind it.',
    properties: {
      peerId: { type: 'string', description: 'Its stream’s peerId' },
      isServer: { type: 'boolean', description: 'The church PC' },
      canControl: { type: 'boolean', description: 'Its user holds control_room.control (or it is the PC, or a super admin)' },
    },
    required: ['peerId', 'isServer', 'canControl'],
  },
  LiveLease: {
    type: 'object',
    description:
      'The church PC’s hold on the live state: other devices can’t publish while it lasts. A follower treats it as held until the stream says otherwise (`lease: null`, or a hello without one).',
    properties: {
      deviceId: { type: 'string' },
      expiresAt: {
        type: 'integer',
        description:
          'Epoch ms, by this service’s clock: 60 s after the PC last took or renewed it. Renewals move it unannounced, so a follower never reads it as the end of the lease.',
      },
    },
    required: ['deviceId', 'expiresAt'],
  },
  LiveChange: {
    type: 'object',
    description: 'One accepted change: the stream’s `state` event.',
    properties: {
      seq: { type: 'integer', minimum: 1, description: '+1 per accepted change, per church' },
      id: { type: 'string', description: 'The writer’s nonce of this state' },
      state: { type: 'object', description: 'The app’s LiveState (its shape checked, its contents not read)' },
      writer: writer,
      updatedAt: { type: 'integer', description: 'Epoch ms the backend accepted it' },
    },
    required: ['seq', 'id', 'state', 'writer', 'updatedAt'],
  },
  LiveSnapshot: {
    type: 'object',
    description: 'The newest change (seq 0 and nulls: nothing published yet) and the lease.',
    properties: {
      seq: { type: 'integer', minimum: 0 },
      id: { type: ['string', 'null'] },
      state: { type: ['object', 'null'] },
      writer: { oneOf: [writer, { type: 'null' }] },
      updatedAt: { type: ['integer', 'null'] },
      lease: { oneOf: [{ $ref: '#/components/schemas/LiveLease' }, { type: 'null' }] },
      now: { type: 'integer', description: 'The backend’s clock (epoch ms) as it answered' },
    },
    required: ['seq', 'id', 'state', 'writer', 'updatedAt', 'lease', 'now'],
  },
}

export const liveOpenApiPaths = {
  '/live/churches/{churchId}': {
    get: {
      summary: 'The live presentation state',
      description:
        'What the church’s presentation shows now, and the PC’s lease. Needs control_room.view. Device tokens are checked against the church state as this process last read or wrote it (at most a minute old): a device revoked here loses live access at once. Node runtime only.',
      security: [{ deviceToken: [] }],
      parameters: [churchId],
      responses: {
        '200': snapshot,
        '403': error('Lacks control_room.view (forbidden, with permission)'),
        ...common,
      },
    },
    put: {
      summary: 'Publish the next live state',
      description:
        'Accepted as the church’s next seq and sent to every stream at once (the writer’s own too); the newest is saved sealed (AES-256-GCM) in the private states bucket, at most one write every 250 ms per church, the last one never dropped. Needs control_room.control. While the church PC holds the lease, only the PC publishes. Limited per device (LIVE_RATE_LIMIT_PER_MINUTE, default 600).',
      security: [{ deviceToken: [] }],
      parameters: [churchId],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                id: { type: 'string', pattern: '^[A-Za-z0-9_-]{8,64}$', description: 'The writer’s nonce of this state' },
                state: { type: 'object', description: 'The app’s LiveState, at most 128 KiB with the rest of the body: v 1, isPresenting, isHidden, temporaryContent, slideHighlights, currentSongSlide, lastSongSlide, refs (parseLiveState)' },
                peerId: { type: 'string', pattern: '^[A-Za-z0-9_-]{8,64}$', description: 'The writer’s stream peerId (from its hello); kept only when it is an open stream of the same device' },
              },
              required: ['id', 'state'],
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Accepted',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { seq: { type: 'integer' }, updatedAt: { type: 'integer' } },
                required: ['seq', 'updatedAt'],
              },
            },
          },
        },
        '400': error('id or peerId not 8-64 base64url characters, or state not a LiveState (invalid_request)'),
        '403': error('Lacks control_room.control (forbidden, with permission)'),
        '409': error(
          'The church PC holds the lease (pc_live, with `lease`: follow it instead), or another PC holds the church server’s token (server_in_use)'
        ),
        '413': error('The body is over 128 KiB (too_large)'),
        '429': rateLimited,
        '401': common['401'],
        '503': common['503'],
      },
    },
  },
  '/live/churches/{churchId}/lease': {
    post: {
      summary: 'Take or renew the PC’s lease',
      description:
        'The church server only. The lease lasts 60 s from now; the PC renews it every 20 s. Taking it is announced on the stream (`lease`), renewing it is not; one not renewed lapses, announced as `lease: null`. In memory only.',
      security: [{ deviceToken: [] }],
      parameters: [churchId],
      responses: { '200': snapshot, '403': serverOnly, '429': rateLimited, ...common },
    },
    delete: {
      summary: 'Release the PC’s lease',
      description: 'The church server only, as it shuts down: announced as `lease: null`.',
      security: [{ deviceToken: [] }],
      parameters: [churchId],
      responses: { '204': { description: 'Released (or not held)' }, '403': serverOnly, ...common },
    },
  },
  '/live/churches/{churchId}/stream': {
    get: {
      summary: 'Follow the live state',
      description:
        'Server-sent events, read with fetch (the Authorization header): `hello` first (a LiveSnapshot plus `peerId`, this connection’s random base64url id), then `state` (a LiveChange) for every accepted change in seq order, `lease` (`{ lease: LiveLease | null }`) when the PC takes, releases or loses it, `changes` (`{ seq, prevSeq, segment, deviceId }`) after each accepted POST /sync/churches/{churchId}/changes (`segment` null when the write moved the path: read from the start), and a `: ping` comment every 15 s. With `mesh=1` the stream is a mesh peer (a page or the PC running WebRTC): its hello also has `peers` (PeerInfo of the other mesh peers, the most recent first), `ticket` (its peer ticket, 10 min), `ticketKey` (the Ed25519 public key, raw 32 bytes base64url), and `iceServers` (STUN only), and it alone gets `peer-join` (PeerInfo), `peer-leave` (`{ peerId }`) and `signal` (`{ from: PeerInfo, data }`). Needs control_room.view. At most 200 streams per church and 4 per device (its next one closes its oldest); one mesh peer per device (its newer one closes the older), 30 per church with one place kept for the PC (too_many_peers); opens limited per address. The caller is checked again each time the church’s state is written, and every minute besides: the stream ends once the device is revoked or may no longer view.',
      security: [{ deviceToken: [] }],
      parameters: [
        churchId,
        { name: 'mesh', in: 'query', required: false, schema: { type: 'string', enum: ['1'] }, description: 'Join the church’s mesh' },
      ],
      responses: {
        '200': { description: 'The stream', content: { 'text/event-stream': { schema: { type: 'string' } } } },
        '403': error('Lacks control_room.view (forbidden, with permission)'),
        '429': error(
          'Too many opens from this address, or the church has 200 streams (rate_limited), or 30 mesh peers (too_many_peers, mesh=1 only)'
        ),
        ...common,
      },
    },
  },
  '/live/churches/{churchId}/signal': {
    post: {
      summary: 'Signal a mesh peer',
      description:
        'Hands `data` (an offer, an answer) to the mesh peer `to`, as its stream’s `signal` event `{ from: PeerInfo, data }`, where `from` is the backend’s own record of the sender’s stream. Needs control_room.view. Limited per device (LIVE_RATE_LIMIT_PER_MINUTE).',
      security: [{ deviceToken: [] }],
      parameters: [churchId],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                from: { type: 'string', description: 'A mesh stream this device opened (its peerId)' },
                to: { type: 'string', description: 'A mesh peer of the church' },
                data: { type: 'object' },
              },
              required: ['from', 'to', 'data'],
            },
          },
        },
      },
      responses: {
        '204': { description: 'Handed over' },
        '400': error('data not an object (invalid_request)'),
        '403': error('`from` is not a mesh stream of this device (forbidden)'),
        '404': error('`to` is not a mesh peer of this church (no_such_peer)'),
        '413': error('The body is over 16 KiB (too_large)'),
        '429': rateLimited,
        ...common,
      },
    },
  },
  '/live/churches/{churchId}/ticket': {
    post: {
      summary: 'Refresh a peer ticket',
      description:
        'A new ticket (10 min) for the caller’s own mesh stream (control_room.view), before the one from its hello expires, with the user’s permissions as they are now. The ticket is base64url(JSON claims `{ v: 1, churchId, peerId, isServer, canControl, exp }`, exp in epoch ms) + "." + base64url(its Ed25519 signature over the first part’s ASCII). Peers verify it with `ticketKey`, and check churchId, peerId and exp.',
      security: [{ deviceToken: [] }],
      parameters: [churchId],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: { type: 'object', properties: { peerId: { type: 'string' } }, required: ['peerId'] },
          },
        },
      },
      responses: {
        '200': {
          description: 'The ticket and the key it verifies with',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { ticket: { type: 'string' }, ticketKey: { type: 'string' } },
                required: ['ticket', 'ticketKey'],
              },
            },
          },
        },
        '403': error('`peerId` is not a mesh stream of this device (forbidden)'),
        '429': rateLimited,
        ...common,
      },
    },
  },
  '/live/ticket-key': {
    get: {
      summary: 'The peer tickets’ public key',
      description:
        'The Ed25519 public key peer tickets are signed with (raw 32 bytes, base64url). It is derived from SYNC_SECRET, so it is the same on every replica and stays until that secret changes. Public; cached an hour.',
      responses: {
        '200': {
          description: 'The key',
          content: {
            'application/json': {
              schema: { type: 'object', properties: { ticketKey: { type: 'string' } }, required: ['ticketKey'] },
            },
          },
        },
        '503': error('Sync is not configured (not_configured)'),
      },
    },
  },
}
