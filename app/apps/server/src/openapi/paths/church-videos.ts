const error = (description: string) => ({
  description,
  content: {
    'application/json': {
      schema: {
        type: 'object',
        properties: { error: { type: 'string' }, code: { type: 'string' } },
      },
    },
  },
})

const json = (description: string, data: Record<string, unknown>) => ({
  description,
  content: {
    'application/json': { schema: { type: 'object', properties: { data } } },
  },
})

const errors = {
  '403': error('No livestream.use, or the hub refused (forbidden)'),
  '409': error(
    'Church Hub Cloud is off: the hub needs it (cloud_sync_off), or another PC holds the church (server_in_use)',
  ),
  '502': error('The hub failed (failed)'),
  '503': error('The hub does not answer (service_unreachable)'),
}

const time = (description: string) => ({ type: 'integer', description })
const video = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    title: { type: 'string' },
    startedAt: time('Epoch ms'),
    endedAt: {
      type: ['integer', 'null'],
      description: 'Null while it is live',
    },
    posterUrl: { type: ['string', 'null'] },
    watchUrl: { type: 'string', description: 'Its page on the hub' },
    embedUrl: {
      type: 'string',
      description: 'The player alone, for an iframe',
    },
  },
}
const page = {
  type: ['object', 'null'],
  description: 'The secret page’s link; null while it is off',
  properties: { url: { type: 'string' }, createdAt: time('Epoch ms') },
}
const storageRequest = {
  type: ['object', 'null'],
  properties: {
    contact: { type: 'string' },
    note: { type: 'string' },
    requestedAt: time('Epoch ms'),
    requestedBy: { type: ['string', 'null'] },
    doneAt: { type: ['integer', 'null'], description: 'Null while it waits' },
  },
}

const tags = ['Livestream']

/** The livestreams' videos on the hub (T-366). Every route needs livestream.use. */
export const churchVideoPaths = {
  '/api/church-videos': {
    get: {
      tags,
      summary: 'The church’s livestream videos on the hub',
      description:
        'Newest first, at most 60 at once, with the secret page’s link and the church’s request for storage. The videos play from the church’s own S3 storage (HLS & S3).',
      parameters: [
        {
          name: 'before',
          in: 'query',
          description: 'Only videos started before it (epoch ms)',
          schema: { type: 'integer' },
        },
      ],
      responses: {
        '200': json('The videos', {
          type: 'object',
          properties: {
            videos: { type: 'array', items: video },
            hasOlder: {
              type: 'boolean',
              description:
                'Older ones follow: ask with the last one’s startedAt as `before`',
            },
            page,
            storageRequest,
          },
        }),
        ...errors,
      },
    },
  },
  '/api/church-videos/{id}': {
    delete: {
      tags,
      summary: 'Take a video off the hub',
      description:
        'Its watch address and embeds stop at once, for good. Its files stay in the church’s storage.',
      parameters: [
        {
          name: 'id',
          in: 'path',
          required: true,
          schema: { type: 'string', pattern: '^[0-9a-f]{32}$' },
        },
      ],
      responses: {
        '200': json('Gone', { type: 'null' }),
        ...errors,
        '404': error('No such video (not_found)'),
      },
    },
  },
  '/api/church-videos/page': {
    post: {
      tags,
      summary: 'Give the secret page a new link',
      description:
        'Turns the page on, or replaces its link: the one before stops at once.',
      responses: { '200': json('The new link', page), ...errors },
    },
    delete: {
      tags,
      summary: 'Turn the secret page off',
      responses: { '200': json('Off', { type: 'null' }), ...errors },
    },
  },
  '/api/church-videos/storage-request': {
    post: {
      tags,
      summary: 'Ask Church Hub for storage',
      description: 'For a church without its own S3 storage.',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                contact: {
                  type: 'string',
                  description: 'An email address or a phone number',
                },
                note: { type: 'string' },
              },
              required: ['contact'],
            },
          },
        },
      },
      responses: {
        '200': json('Sent', storageRequest),
        ...errors,
        '400': error('No contact, or a text too long (invalid_request)'),
      },
    },
  },
}
