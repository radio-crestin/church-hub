import { CONTACT_MAX_LENGTH, NOTE_MAX_LENGTH, TITLE_MAX_LENGTH } from './constants'

/** OpenAPI paths of the churches' livestream videos (routes/churchVideos.ts). */
const error = (description: string) => ({
  description,
  content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
})
const json = (description: string, properties: object) => ({
  description,
  content: { 'application/json': { schema: { type: 'object', properties } } },
})
const events = (description: string) => ({ description, content: { 'text/event-stream': {} } })

const churchId = { name: 'churchId', in: 'path', required: true, schema: { type: 'string' } }
const videoId = {
  name: 'videoId',
  in: 'path',
  required: true,
  description: '128 random bits, made by the church PC: whoever holds it may watch the video',
  schema: { type: 'string', pattern: '^[0-9a-f]{32}$' },
}

const videoFields = {
  title: { type: 'string', maxLength: TITLE_MAX_LENGTH },
  startedAt: { type: 'integer', description: 'Unix ms' },
  endedAt: { type: ['integer', 'null'], description: 'Unix ms; null while the livestream runs' },
  hlsUrl: { type: 'string', description: 'The HLS master playlist in the church’s own storage (https)' },
  posterUrl: { type: ['string', 'null'], description: 'A picture from the video, in the same storage' },
}
const video = { type: 'object', properties: { id: { type: 'string' }, ...videoFields } }
const videos = {
  videos: { type: 'array', items: video, description: 'Newest first, at most 60 at once' },
  hasOlder: { type: 'boolean', description: 'Older ones follow: ask with the last one’s startedAt as `before`' },
}
const before = {
  name: 'before',
  in: 'query',
  description: 'Only videos started before it (Unix ms); without it the newest',
  schema: { type: 'integer' },
}
const page = {
  type: ['object', 'null'],
  description: 'The secret page’s link (`<web app>/videos#t=<token>`); null while it is off',
  properties: { token: { type: 'string' }, createdAt: { type: 'integer' } },
}
const storageRequest = {
  type: ['object', 'null'],
  properties: {
    contact: { type: 'string' },
    note: { type: 'string' },
    requestedAt: { type: 'integer' },
    requestedBy: { type: ['string', 'null'] },
    doneAt: { type: ['integer', 'null'], description: 'When an admin marked it done; null while it waits' },
  },
}

const caller = {
  security: [{ deviceToken: [] }],
  parameters: [churchId],
}
const refused = {
  '401': error('Missing, invalid or revoked token (code unauthorized)'),
  '403': error('The token’s user lacks livestream.use (code forbidden)'),
  '429': error('Too many requests from this address (code rate_limited)'),
}
const watching = {
  '429': error('Too many requests from this address, or as many pages are open as it takes (code rate_limited)'),
  '503': error('Live updates need the Node runtime (code not_available)'),
}

export const churchVideosOpenApiPaths = {
  '/sync/churches/{churchId}/videos': {
    get: {
      summary: 'The church’s livestream videos',
      description:
        'The newest videos, or the ones before a time, the secret page’s link and the church’s storage request. The service keeps where each video plays from, never its bytes. The church PC, or a device whose user holds livestream.use.',
      ...caller,
      parameters: [churchId, before],
      responses: {
        '200': json('The videos', { ...videos, page, storageRequest }),
        ...refused,
      },
    },
  },
  '/sync/churches/{churchId}/videos/{videoId}': {
    put: {
      summary: 'Publish a livestream’s video',
      description:
        'The church PC only: a new video, or the same one changed (it ended, it has a picture). Pushed at once to its open watch pages and to the church’s open secret page.',
      ...caller,
      parameters: [churchId, videoId],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: { type: 'object', properties: videoFields, required: ['title', 'startedAt', 'hlsUrl'] },
          },
        },
      },
      responses: {
        '204': { description: 'Kept' },
        '400': error('A malformed field, or an address that is not https (code invalid_request)'),
        ...refused,
        '409': error('Another church has this id (code video_id_taken)'),
        '410': error('The church took this video off the hub: it never comes back (code video_removed)'),
      },
    },
    delete: {
      summary: 'Take a video off the hub',
      description: 'Its watch address and embeds stop at once. Its files stay in the church’s storage.',
      ...caller,
      parameters: [churchId, videoId],
      responses: { '204': { description: 'Gone' }, ...refused, '404': error('No such video (code not_found)') },
    },
  },
  '/sync/churches/{churchId}/video-page': {
    post: {
      summary: 'Give the secret page a new link',
      description: 'Turns the page on, or replaces its link: the one before stops at once, its open pages included.',
      ...caller,
      responses: { '200': json('The new link', { page }), ...refused },
    },
    delete: {
      summary: 'Turn the secret page off',
      ...caller,
      responses: { '204': { description: 'Off' }, ...refused },
    },
  },
  '/sync/churches/{churchId}/storage-request': {
    post: {
      summary: 'Ask Church Hub for storage',
      description:
        'For a church without its own S3 storage: its admins see the request in the admin panel, and get an email when email is set up. Asking again replaces the request.',
      ...caller,
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                contact: { type: 'string', maxLength: CONTACT_MAX_LENGTH, description: 'An email address or a phone number' },
                note: { type: 'string', maxLength: NOTE_MAX_LENGTH },
              },
              required: ['contact'],
            },
          },
        },
      },
      responses: {
        '200': json('Sent', { storageRequest }),
        '400': error('No contact, or a text too long (code invalid_request)'),
        ...refused,
      },
    },
  },
  '/videos/{videoId}': {
    get: {
      summary: 'One video, for its watch page and embeds',
      description: 'Anyone with its id. It names the church by its public name only, and no other video.',
      parameters: [videoId],
      responses: {
        '200': json('The video', { id: { type: 'string' }, ...videoFields, church: { type: ['string', 'null'] } }),
        '404': error('No such video (code not_found)'),
        '429': watching['429'],
      },
    },
  },
  '/videos/{videoId}/events': {
    get: {
      summary: 'One video, live',
      description: 'Server-sent events: `video` (the same as GET /videos/{videoId}) at once and on every change, then `end` once it is taken off the hub.',
      parameters: [videoId],
      responses: { '200': events('The stream'), '404': error('No such video (code not_found)'), ...watching },
    },
  },
  '/video-page/events': {
    get: {
      summary: 'A church’s secret page, live',
      description:
        'With the page’s token (`Authorization: Bearer vp_…`). Server-sent events: `videos` ({ church, videos, hasOlder }: the newest) at once, then `video` for each new or changed one, `removed` ({ id }), and `end` once the link is replaced or turned off. The videos come without their storage addresses.',
      responses: {
        '200': events('The stream'),
        '401': error('A link never made, replaced or turned off, all refused alike (code unauthorized)'),
        ...watching,
      },
    },
  },
  '/video-page/videos': {
    get: {
      summary: 'A church’s secret page: its older videos',
      description: 'With the page’s token (`Authorization: Bearer vp_…`): the videos before the last one the page has.',
      parameters: [before],
      responses: {
        '200': json('The videos', videos),
        '401': error('A link never made, replaced or turned off, all refused alike (code unauthorized)'),
        '429': refused['429'],
      },
    },
  },
}
