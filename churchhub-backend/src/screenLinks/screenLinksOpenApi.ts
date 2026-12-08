/** OpenAPI paths of the screen links' registry (routes/screenLinks.ts). */
const error = (description: string) => ({
  description,
  content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
})

const tokenHash = {
  name: 'tokenHash',
  in: 'path',
  required: true,
  description: 'SHA-256 (base64url) of the link’s token: the token itself never reaches the service',
  schema: { type: 'string', pattern: '^[A-Za-z0-9_-]{43}$' },
}

const churchId = { name: 'churchId', in: 'path', required: true, schema: { type: 'string' } }
const slug = {
  name: 'slug',
  in: 'path',
  required: true,
  description: 'The church’s address: its page’s slug, an old one, or the one from its PC’s name',
  schema: { type: 'string' },
}

const reach = {
  screenId: { type: 'integer', minimum: 1 },
  relayUrl: { type: 'string', description: 'The signaling relay the rooms are on' },
  room: { type: 'string', description: 'The room of the server that made the link (the PC’s, or the phone’s)' },
  pcRoom: {
    type: ['string', 'null'],
    description: 'The church PC’s room, tried first; null when the PC made the link',
  },
  expiresAt: { type: 'integer', description: 'Unix ms the link stops working (within 31 days)' },
}

export const screenLinksOpenApiPaths = {
  '/sync/churches/{churchId}/screen-links/{tokenHash}': {
    put: {
      summary: 'Keep a screen link',
      description:
        'Where a screen link’s device reaches its screen, kept by the hash of the link’s token, so the link carries only the church’s address and the token (`<web app>/<slug>/screen/<screenId>#g=<token>`). Replaces a link with the same hash; expired links are dropped. The church PC, or a device whose user holds control_room.control. Answers the church’s address (given now if it had none: a slug from its PC’s name).',
      security: [{ deviceToken: [] }],
      parameters: [churchId, tokenHash],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: { type: 'object', properties: reach, required: Object.keys(reach) },
          },
        },
      },
      responses: {
        '200': {
          description: 'Kept',
          content: {
            'application/json': {
              schema: { type: 'object', properties: { slug: { type: 'string' } }, required: ['slug'] },
            },
          },
        },
        '400': error('A malformed hash, screen, relay, room or expiry (code invalid_request)'),
        '401': error('Missing, invalid or revoked token (code unauthorized)'),
        '403': error('The token’s user lacks control_room.control (code forbidden)'),
        '409': error('100 links stand already (code too_many)'),
      },
    },
    delete: {
      summary: 'Forget a screen link',
      description: 'A revoked link: its device no longer finds the screen. Same callers as PUT.',
      security: [{ deviceToken: [] }],
      parameters: [churchId, tokenHash],
      responses: {
        '200': {
          description: 'Whether it was kept',
          content: {
            'application/json': {
              schema: { type: 'object', properties: { removed: { type: 'boolean' } } },
            },
          },
        },
        '401': error('Missing, invalid or revoked token (code unauthorized)'),
        '403': error('The token’s user lacks control_room.control (code forbidden)'),
      },
    },
  },
  '/sync/churches/by-slug/{slug}/screen-link': {
    get: {
      summary: 'Where a screen link’s screen is reached',
      description:
        'For the device that opened a short screen link, with the link’s token (`Authorization: Bearer scr_…`): the screen, the relay and the rooms to try. An unknown address or token, and a revoked or expired link, are refused alike (401). Rate limited per IP like the public pages (429).',
      parameters: [slug],
      responses: {
        '200': {
          description: 'Where the screen is reached',
          content: { 'application/json': { schema: { type: 'object', properties: reach } } },
        },
        '401': error('No such screen link (code unauthorized)'),
        '429': error('Too many requests from this address (code rate_limited)'),
      },
    },
  },
}
