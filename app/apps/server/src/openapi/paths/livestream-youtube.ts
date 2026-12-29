/**
 * The YouTube side of the livestream: the channel's connection, the settings
 * every new broadcast is created with, the broadcast itself, what the
 * settings page reads from YouTube (stream keys, playlists, past broadcasts
 * as templates, video categories) and the text announcing a broadcast.
 */
const security = [{ bearerAuth: [] }, { cookieAuth: [] }]
const tags = ['Livestream']

const errors = {
  '401': { $ref: '#/components/responses/Unauthorized' },
  '403': { $ref: '#/components/responses/Forbidden' },
  '500': { description: 'YouTube answered with an error, or is not connected' },
}

const json = (schema: object, description: string) => ({
  description,
  content: {
    'application/json': {
      schema: { type: 'object', properties: { data: schema } },
    },
  },
})

const messageTemplate = {
  type: 'object',
  properties: {
    template: { type: 'string', example: '{day} {date}\n{link}' },
    defaultTemplate: { type: 'string' },
  },
}

const privacy = { type: 'string', enum: ['public', 'unlisted', 'private'] }
const latency = { type: 'string', enum: ['normal', 'low', 'ultraLow'] }

const settings = {
  titleTemplate: {
    type: 'string',
    description:
      'A date in it (16.11.2025, 2025-11-16, 16 noiembrie 2025) becomes the day of the stream.',
  },
  description: { type: 'string' },
  privacyStatus: privacy,
  streamKeyId: { type: 'string', description: 'The liveStream it is bound to' },
  playlistId: { type: 'string', description: 'Each new broadcast joins it' },
  selectedBroadcastId: {
    type: 'string',
    description: 'The past broadcast the settings were taken from',
  },
  categoryId: { type: 'string' },
  tags: { type: 'array', items: { type: 'string' } },
  madeForKids: { type: 'boolean' },
  latencyPreference: latency,
  enableDvr: { type: 'boolean', description: 'Off by default' },
  enableAutoStart: { type: 'boolean' },
  enableAutoStop: { type: 'boolean' },
  thumbnailUrl: {
    type: 'string',
    description: 'Image uploaded as each new broadcast’s thumbnail',
  },
  descriptionVerses: {
    type: 'boolean',
    description:
      'During the stream, the full text of each Bible verse shown is added once to the description. On by default',
  },
  descriptionSongs: {
    type: 'boolean',
    description: 'The same for each song shown. Off by default',
  },
  timelineVerses: {
    type: 'boolean',
    description:
      'During the stream, each Bible verse becomes a chapter in the description’s timeline, once, from when it was first shown. The timeline is left out under three chapters. On by default',
  },
  timelineSongs: {
    type: 'boolean',
    description: 'The same for each song shown. Off by default',
  },
}

const config = {
  type: 'object',
  properties: {
    id: { type: 'integer' },
    ...settings,
    startSceneName: { type: 'string', nullable: true },
    stopSceneName: { type: 'string', nullable: true },
    broadcastMode: { type: 'string', enum: ['create', 'reuse'] },
  },
}

const READ = 'Needs `livestream.use` or `settings.view`.'
const RUN = 'Needs `livestream.use` or `control_room.control`.'
const EDIT = 'Requires `settings.edit`.'

const authStatus = {
  type: 'object',
  properties: {
    isAuthenticated: { type: 'boolean' },
    channelId: { type: 'string' },
    channelName: { type: 'string' },
    expiresAt: {
      type: 'integer',
      description: 'Access-token expiry (ms epoch)',
    },
    requiresReauth: {
      type: 'boolean',
      description: 'The sign-in no longer works: sign in again',
    },
    error: { type: 'string' },
  },
}

const success = json(
  { type: 'object', properties: { success: { type: 'boolean' } } },
  'Done',
)

const broadcast = {
  type: 'object',
  properties: {
    broadcastId: { type: 'string' },
    title: { type: 'string' },
    url: { type: 'string', example: 'https://youtu.be/abc123' },
    status: { type: 'string', enum: ['scheduled', 'live', 'ended', 'deleted'] },
    scheduledStartTime: { type: 'string', format: 'date-time' },
  },
}

export const livestreamYouTubePaths = {
  '/api/livestream/youtube/sign-in': {
    post: {
      tags,
      security,
      summary: 'Start a YouTube sign-in',
      description:
        'The page to open, on Church Hub’s backend (it holds the Google client), and the state the sign-in must bring its tokens back with (single use, valid 10 minutes). `redirect` (the desktop app, the default): the state rides in the returnUrl to the app’s /auth/youtube/callback page. `postMessage` (a browser popup): the backend posts the tokens to the opener, which stores them with the state. Requires `settings.edit`.',
      requestBody: {
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                mode: {
                  type: 'string',
                  enum: ['redirect', 'postMessage'],
                  default: 'redirect',
                },
              },
            },
          },
        },
      },
      responses: {
        '200': json(
          {
            type: 'object',
            properties: {
              state: { type: 'string' },
              authUrl: { type: 'string', description: 'The page to open' },
            },
          },
          'The sign-in’s state and page',
        ),
        '400': { description: 'mode is not redirect or postMessage' },
        '401': errors['401'],
        '403': errors['403'],
      },
    },
  },
  '/api/livestream/youtube/tokens': {
    post: {
      tags,
      security,
      summary: 'Store the tokens a YouTube sign-in brought back',
      description:
        'Connects the YouTube channel, only with a state from POST /api/livestream/youtube/sign-in (used up here), so a link carrying tokens of someone else’s choosing can’t connect another channel. Needs `settings.view`: the state is what allows it, so the app’s callback page works without the editor’s session.',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['state', 'accessToken', 'refreshToken', 'expiresAt'],
              properties: {
                state: { type: 'string' },
                accessToken: { type: 'string' },
                refreshToken: { type: 'string' },
                expiresAt: {
                  type: 'integer',
                  description: 'Access-token expiry (ms epoch)',
                },
                channelId: { type: 'string' },
                channelName: { type: 'string' },
              },
            },
          },
        },
      },
      responses: {
        '201': json(authStatus, 'The YouTube connection status'),
        '400': {
          description:
            '`unknown_sign_in` (no state, or one this server did not issue or already used), or missing token fields',
        },
        ...errors,
      },
    },
  },
  '/api/livestream/youtube/config': {
    get: {
      tags,
      summary: 'The settings new broadcasts are created with',
      description: READ,
      security,
      responses: { '200': json(config, 'The settings'), ...errors },
    },
    put: {
      tags,
      summary: 'Change the broadcast settings',
      description: `Only the given settings change; \`null\` clears one. ${EDIT}`,
      security,
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: { type: 'object', properties: settings },
          },
        },
      },
      responses: {
        '200': json(config, 'The settings now'),
        '400': { description: 'Not JSON' },
        ...errors,
      },
    },
  },
  '/api/livestream/youtube/broadcast': {
    post: {
      tags,
      summary: 'Create a broadcast with the saved settings',
      description:
        'liveBroadcasts.insert (title, description, privacy, made for kids, latency, DVR, auto-start/stop), bound to the stream key; then the category and tags (videos.update), the thumbnail (thumbnails.set) and the playlist. A failed category, thumbnail or playlist step is logged and skipped. Needs `livestream.use` or `control_room.control`.',
      security,
      responses: { '201': json(broadcast, 'The broadcast'), ...errors },
    },
  },
  '/api/livestream/youtube/broadcasts/completed': {
    get: {
      tags,
      summary: 'The channel’s last 10 past broadcasts, newest first',
      description: READ,
      security,
      responses: {
        '200': json(
          {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                broadcastId: { type: 'string' },
                title: { type: 'string' },
                description: { type: 'string' },
                privacyStatus: privacy,
                completedAt: { type: 'string', format: 'date-time' },
                boundStreamId: { type: 'string' },
              },
            },
          },
          'The past broadcasts',
        ),
        ...errors,
      },
    },
  },
  '/api/livestream/youtube/broadcasts/{id}/template': {
    get: {
      tags,
      summary: 'A past broadcast’s settings, to start new ones from',
      description:
        'Title, description, privacy, stream key, latency, auto-start/stop, category, tags, made for kids and thumbnail. DVR is not taken: it stays the operator’s choice. Needs `livestream.use` or `settings.view`.',
      security,
      parameters: [
        { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
      ],
      responses: {
        '200': json({ type: 'object', properties: settings }, 'Its settings'),
        ...errors,
      },
    },
  },
  '/api/livestream/youtube/categories': {
    get: {
      tags,
      summary: 'The categories a broadcast’s video can be given',
      description: READ,
      security,
      parameters: [
        {
          name: 'hl',
          in: 'query',
          description: 'Language of the names, e.g. `ro`',
          schema: { type: 'string', default: 'en' },
        },
      ],
      responses: {
        '200': json(
          {
            type: 'array',
            items: {
              type: 'object',
              properties: { id: { type: 'string' }, title: { type: 'string' } },
            },
          },
          'The categories',
        ),
        ...errors,
      },
    },
  },
  '/api/livestream/youtube/status': {
    get: {
      tags,
      summary: 'Whether a YouTube channel is connected',
      description: READ,
      security,
      responses: { '200': json(authStatus, 'The connection'), ...errors },
    },
  },
  '/api/livestream/youtube/logout': {
    delete: {
      tags,
      summary: 'Disconnect the YouTube channel',
      description: `Forgets its tokens; every page hears \`youtube_auth_status\`. ${EDIT}`,
      security,
      responses: { '200': success, ...errors },
    },
  },
  '/api/livestream/youtube/broadcast/active': {
    get: {
      tags,
      summary: 'The broadcast live now',
      description: `This session’s broadcast first, else any active one on the channel; null when none or not connected. While a stream Church Hub started runs, the \`youtube_video_status\` WebSocket message says how its video does on YouTube (\`broadcastId\`; \`state\`: waiting, needs-go-live, live, no-signal, ended or unknown; \`watchable\`: whether viewers have been able to watch it yet), at once to a new page and then on each change. Like \`livestream_status\` and \`stream_start_progress\`, it goes only to who may read or run the livestream. ${READ}`,
      security,
      responses: {
        '200': json({ ...broadcast, nullable: true }, 'The broadcast, or null'),
        ...errors,
      },
    },
  },
  '/api/livestream/youtube/broadcast/{id}/end': {
    put: {
      tags,
      summary: 'End a broadcast',
      description: `Moves it to complete on YouTube; every page hears the stream is off. ${RUN}`,
      security,
      parameters: [
        { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
      ],
      responses: { '200': success, ...errors },
    },
  },
  '/api/livestream/youtube/streams': {
    get: {
      tags,
      summary: 'The channel’s stream keys',
      description: `Its liveStreams, which a broadcast is bound to. ${READ}`,
      security,
      responses: {
        '200': json(
          {
            type: 'array',
            items: {
              type: 'object',
              properties: { id: { type: 'string' }, name: { type: 'string' } },
            },
          },
          'The stream keys',
        ),
        ...errors,
      },
    },
  },
  '/api/livestream/youtube/broadcasts/upcoming': {
    get: {
      tags,
      summary: 'The channel’s scheduled broadcasts',
      description: READ,
      security,
      responses: {
        '200': json(
          {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                broadcastId: { type: 'string' },
                title: { type: 'string' },
                scheduledStartTime: { type: 'string', format: 'date-time' },
                privacyStatus: privacy,
                url: { type: 'string' },
              },
            },
          },
          'The scheduled broadcasts',
        ),
        ...errors,
      },
    },
  },
  '/api/livestream/youtube/playlists': {
    get: {
      tags,
      summary: 'The channel’s playlists (up to 50)',
      description: READ,
      security,
      responses: {
        '200': json(
          {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                title: { type: 'string' },
                description: { type: 'string' },
                itemCount: { type: 'integer' },
                thumbnailUrl: { type: 'string' },
              },
            },
          },
          'The playlists',
        ),
        ...errors,
      },
    },
  },
  '/api/livestream/message': {
    get: {
      tags,
      summary: 'The text announcing a broadcast',
      description: `The church’s message (/api/livestream/message/template) with its day (in Romanian, Sunday split into morning and evening), date and link filled in, e.g. to post in a group chat. It is only returned, never sent. ${READ}`,
      security,
      parameters: [
        {
          name: 'broadcastUrl',
          in: 'query',
          description:
            'The link to share (YouTube’s or the watch page’s), put where the template has {link}; on a line of its own when it has none',
          schema: { type: 'string' },
        },
      ],
      responses: {
        '200': json(
          {
            type: 'object',
            properties: {
              message: {
                type: 'string',
                example:
                  'Duminica dimineata 16.11.2025\nhttps://youtu.be/abc123',
              },
            },
          },
          'The text',
        ),
        '401': errors['401'],
        '403': errors['403'],
      },
    },
  },
  '/api/livestream/message/template': {
    get: {
      tags,
      summary: 'The message template',
      description: `What GET /api/livestream/message fills in: {day}, {date} and {link}. ${READ}`,
      security,
      responses: {
        '200': json(messageTemplate, 'The template'),
        '401': errors['401'],
        '403': errors['403'],
      },
    },
    put: {
      tags,
      summary: 'Change the message template',
      description:
        'An empty text goes back to the default one. Needs `settings.edit`.',
      security,
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['template'],
              properties: { template: { type: 'string', maxLength: 2000 } },
            },
          },
        },
      },
      responses: {
        '200': json(messageTemplate, 'The template as saved'),
        '400': { description: 'Not a text, or too long' },
        '401': errors['401'],
        '403': errors['403'],
      },
    },
  },
}
