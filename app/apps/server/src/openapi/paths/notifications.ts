/**
 * The notifications history: the song sync's results, new app versions and
 * how backups ended,
 * kept 60 days (older ones are deleted at start and daily).
 */
const security = [{ bearerAuth: [] }, { cookieAuth: [] }]
const tags = ['Notifications']

const errors = {
  '401': { $ref: '#/components/responses/Unauthorized' },
}
const ok = {
  description: 'Done',
  content: {
    'application/json': {
      schema: {
        type: 'object',
        properties: {
          data: { type: 'object', properties: { ok: { type: 'boolean' } } },
        },
      },
    },
  },
}

const songSet = {
  type: 'object',
  properties: {
    count: { type: 'integer' },
    songs: {
      type: 'array',
      description: 'The first 100, by title; `id` once in the library',
      items: {
        type: 'object',
        properties: { id: { type: 'integer' }, title: { type: 'string' } },
      },
    },
  },
}

const notification = {
  type: 'object',
  properties: {
    id: { type: 'string', example: 'songs-synced:1791280000000' },
    kind: {
      type: 'string',
      enum: ['songs-synced', 'songs-pending', 'app-update', 'backup'],
    },
    data: {
      type: 'object',
      description:
        'songs-synced and songs-pending: `{ sources: [{ sourceId, name, added, updated }] }` (added and updated are song sets). app-update: `{ version, movesToAppleSilicon? }` (movesToAppleSilicon: the same version for Apple silicon, for an Intel one running on such a Mac). backup: `{ kind, target, scheduled, status, error, errorDetails, audioFailed }`, how the last backup or restore of that kind and target ended (as `GET /api/backup/job`).',
      properties: {
        version: { type: 'string' },
        sources: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              sourceId: { type: 'string' },
              name: { type: 'string' },
              added: songSet,
              updated: songSet,
            },
          },
        },
      },
    },
    createdAt: { type: 'integer', description: 'Unix time, ms' },
    readAt: { type: 'integer', nullable: true },
  },
}

export const notificationsPaths = {
  '/api/notifications': {
    get: {
      tags,
      summary: 'List the notifications of the last 60 days',
      description:
        'Newest first. Only the kinds the user may act on: the song sync’s (songs-synced, songs-pending) with `songs.create`, app-update with `settings.edit`.',
      security,
      responses: {
        '200': {
          description: 'The notifications',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { data: { type: 'array', items: notification } },
              },
            },
          },
        },
        ...errors,
      },
    },
    delete: {
      tags,
      summary: 'Remove every notification',
      description:
        'Those the user sees (the kinds GET lists for them); the others stay.',
      security,
      responses: {
        '200': {
          description: 'How many were removed',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: {
                    type: 'object',
                    properties: { removed: { type: 'integer' } },
                  },
                },
              },
            },
          },
        },
        ...errors,
      },
    },
  },
  '/api/notifications/read': {
    post: {
      tags,
      summary: 'Mark every notification read',
      description: 'Those the user sees (the kinds GET lists for them).',
      security,
      responses: { '200': ok, ...errors },
    },
  },
  '/api/notifications/app-update': {
    post: {
      tags,
      summary: 'Record a new app version',
      description:
        'The app finds updates itself (the updater plugin); it records each new version here once, so it is in the history. Needs `settings.edit`.',
      security,
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['version'],
              properties: {
                version: { type: 'string', example: '0.1.104' },
                movesToAppleSilicon: {
                  type: 'boolean',
                  description:
                    'The version already running, built for Apple silicon: the app is the Intel one, on an Apple silicon Mac.',
                },
              },
            },
          },
        },
      },
      responses: {
        '200': ok,
        '400': { description: 'Not a version number' },
        '403': { $ref: '#/components/responses/Forbidden' },
        ...errors,
      },
    },
  },
  '/api/notifications/{id}/read': {
    post: {
      tags,
      summary: 'Mark one notification read',
      description:
        'When the user clicks it. One already removed, or of a kind the user does not see, is left alone (still 200).',
      security,
      parameters: [
        { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
      ],
      responses: {
        '200': ok,
        '400': { description: 'Not a notification id' },
        ...errors,
      },
    },
  },
  '/api/notifications/{id}': {
    delete: {
      tags,
      summary: 'Remove a notification',
      description: 'Only one of a kind the user sees; any other is a 404.',
      security,
      parameters: [
        { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
      ],
      responses: {
        '200': ok,
        '404': { description: 'No such notification' },
        ...errors,
      },
    },
  },
}
