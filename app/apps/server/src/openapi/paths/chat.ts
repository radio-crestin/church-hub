import { proposalRecord } from './proposals'

/** What a card shows of its proposal: never the proposer's user id. */
const {
  proposedBy: _proposedBy,
  decidedAt: _decidedAt,
  ...cardFields
} = proposalRecord.properties
const proposalCard = { type: 'object', properties: cardFields }

/**
 * The church's chat rooms: rolling conversations on the church computer,
 * kept 30 days (never synced); and the secret links that let someone
 * without an account write in one room.
 */
const security = [{ bearerAuth: [] }, { cookieAuth: [] }]
const guestSecurity = [{ userAuthHeader: [] }]
const tags = ['Chat']

const json = (description: string, schema: object) => ({
  description,
  content: { 'application/json': { schema } },
})
const data = (description: string, schema: object) =>
  json(description, { type: 'object', properties: { data: schema } })

const refused = (permission: string) => ({
  '401': { $ref: '#/components/responses/Unauthorized' },
  '403': { description: `Missing permission: ${permission}` },
})
const noRoom = { '404': { description: 'No such room' } }
const guestRefused = {
  '401': {
    description:
      'No chat link in `X-User-Auth`, or one revoked or expired (alike)',
  },
}

const roomId = {
  name: 'id',
  in: 'path',
  required: true,
  schema: { type: 'integer', minimum: 1 },
}
const after = {
  name: 'after',
  in: 'query',
  required: false,
  schema: { type: 'integer', minimum: 0 },
  description: 'The last message id the page has',
}

const message = {
  type: 'object',
  properties: {
    id: { type: 'integer', example: 42 },
    roomId: { type: 'integer' },
    senderId: {
      type: 'integer',
      nullable: true,
      description:
        'The sender’s user id; null for this computer’s own app and for guests (always null to a guest)',
    },
    senderName: {
      type: 'string',
      description:
        'The sender’s name when sent (the name a guest chose); empty for this computer’s own app',
    },
    guest: {
      type: 'boolean',
      description: 'Sent by a guest, through the room’s secret link',
    },
    text: {
      type: 'string',
      maxLength: 500,
      description: 'Plain text; a proposal’s card: its title as proposed',
    },
    createdAt: { type: 'integer', description: 'Unix time, ms' },
    proposalId: {
      type: 'string',
      nullable: true,
      description:
        'Set: the message is this proposal’s card, posted in the first room (General) by its proposer when it is sent. Its state is in the page’s `proposals`. Only who may see the proposal gets the card; a guest never does.',
    },
  },
}

const messagePage = json('The messages', {
  type: 'object',
  properties: {
    data: { type: 'array', items: message },
    oldestId: {
      type: 'integer',
      nullable: true,
      description:
        'The room’s oldest message kept (null: none). A page drops the messages it holds from before it: gone with a clear or the 30 days.',
    },
    proposals: {
      type: 'array',
      items: proposalCard,
      description:
        'The current state of every proposal whose card the caller may see in the room, of any page, not just this one. A card reaches only who may see its proposal, as `GET /api/proposals` decides: who has `control_room.control` sees all, who has `control_room.propose` their own, and a song’s needs `songs.view`, a passage’s `bible.view`. The other cards (and their text) are left out of the messages, the room list’s `last` and its unread counts, and so is a card past its proposal’s service day. A guest’s page has none.',
    },
  },
})

const room = {
  type: 'object',
  properties: {
    id: { type: 'integer' },
    name: { type: 'string', maxLength: 40, example: 'General' },
    createdAt: { type: 'integer', description: 'Unix time, ms' },
    last: {
      type: 'object',
      nullable: true,
      description:
        'The room’s newest message (its text cut to 120 characters), for notifications; null when empty',
      properties: {
        id: { type: 'integer' },
        senderId: { type: 'integer', nullable: true },
        senderName: { type: 'string' },
        guest: { type: 'boolean' },
        text: { type: 'string' },
        createdAt: { type: 'integer' },
        proposalId: {
          type: 'string',
          nullable: true,
          description: 'Set: a proposal’s card (`text` is its title)',
        },
        own: {
          type: 'boolean',
          description:
            'The reader’s own, sent from the device that asks: nothing to tell of',
        },
      },
    },
    unread: {
      type: 'integer',
      description:
        'Messages after the reader’s mark in `read` (with no mark: from the last 12 hours), but those they sent from `device`',
    },
  },
}

const link = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    roomId: { type: 'integer' },
    createdAt: { type: 'integer', description: 'Unix time, ms' },
    expiresAt: {
      type: 'integer',
      description: 'Unix time, ms; past it the link is refused (30 days on)',
    },
  },
}

const nameBody = {
  required: true,
  content: {
    'application/json': {
      schema: {
        type: 'object',
        required: ['name'],
        properties: { name: { type: 'string', maxLength: 40 } },
      },
    },
  },
}

const textBody = (withName: boolean) => ({
  required: true,
  content: {
    'application/json': {
      schema: {
        type: 'object',
        required: withName ? ['name', 'text'] : ['text'],
        properties: {
          ...(withName && {
            name: {
              type: 'string',
              maxLength: 40,
              description: 'The name the guest chose, shown as a guest’s',
            },
          }),
          text: { type: 'string', maxLength: 500, example: 'Ok' },
          ...(!withName && {
            device: {
              type: 'string',
              maxLength: 64,
              description:
                'The device it is sent from (its random id): there it is never unread, on the sender’s other devices it is',
            },
          }),
        },
      },
    },
  },
})

const tooFast = (limit: string) => ({
  '429': {
    description: `${limit}: \`Retry-After\` says in how many seconds`,
  },
})

const chatKey = {
  type: 'object',
  required: ['id', 'key'],
  properties: {
    id: {
      type: 'string',
      pattern: '^[A-Za-z0-9_-]{8,64}$',
      description: 'The generation’s id, random',
    },
    key: {
      type: 'string',
      description: 'The AES-GCM 256 key, 32 bytes in base64url',
    },
  },
}
const chatKeyBundle = {
  type: 'object',
  properties: {
    churchId: {
      type: 'string',
      nullable: true,
      description:
        'The church on the sync service, in every message’s additional data; null before it connects',
    },
    current: {
      type: 'string',
      description: 'The generation new messages are encrypted with',
    },
    keys: {
      type: 'array',
      items: chatKey,
      description: 'Every generation, oldest first (the current one last)',
    },
  },
}
const noChatKey = {
  '404': { description: 'This server keeps no chat key (a browser’s own)' },
}

export const chatPaths = {
  '/api/chat/keys': {
    get: {
      tags,
      summary: 'The church’s chat keys',
      description:
        'The keys paired devices encrypt and read chat messages with, made by the church PC the first time they are needed and kept in its secret store (never in a backup). Removing a device or a user makes a new generation, sent `chat_keys_changed` over the WebSocket (no key in it): the removed one is refused here. Old generations stay, so the history stays readable. The caller is checked again as the keys are read, so a device removed while it asks never gets the generation its removal made (403). Needs `chat.use`, which no screen link or public link has.',
      security,
      responses: {
        '200': data('The keys', chatKeyBundle),
        ...noChatKey,
        ...refused('chat.use'),
      },
    },
    post: {
      tags,
      summary: 'Give chat keys back',
      description:
        'A paired device gives back the generations it holds and the PC lacks (the PC was reinstalled). They are kept as history only: the PC’s current key stays current. Known ids and malformed keys are skipped, and at most 100 given-back keys are kept in all (the PC’s own generations have no cap). Answers with every key, like GET. Needs `chat.use`.',
      security,
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['keys'],
              properties: { keys: { type: 'array', items: chatKey } },
            },
          },
        },
      },
      responses: {
        '200': data('Every key, the given-back ones added', chatKeyBundle),
        '400': { description: '`keys` is not a list' },
        ...noChatKey,
        ...refused('chat.use'),
      },
    },
  },
  '/api/chat/cloud': {
    get: {
      tags,
      summary: 'Whether the church chats through its cloud log',
      description:
        'What the PC last learnt from Church Hub Cloud: `on` (a super admin turned the church’s cloud chat on: every message is end-to-end encrypted into the church’s log, so members chat on with the PC off), `off`, or `unlinked` (no cloud link). Needs `chat.use`.',
      security,
      responses: {
        '200': data('The status', {
          type: 'object',
          properties: {
            status: { type: 'string', enum: ['on', 'off', 'unlinked'] },
          },
        }),
        ...refused('chat.use'),
      },
    },
  },
  '/api/chat/keys/pairing/{userId}': {
    get: {
      tags,
      summary: 'The chat key of a pairing QR code',
      description:
        'The `ck` fragment value of the pairing QR code that signs a device in as the user: the church’s current chat key alone (the device gets the older ones when it connects). Null when that user may not hold the keys (inactive, or neither `chat.use` nor super admin) or the server keeps none, so a code for them carries no key. Needs `chat.use`.',
      security,
      parameters: [
        {
          name: 'userId',
          in: 'path',
          required: true,
          schema: { type: 'integer' },
          description: 'The user the code signs in',
        },
      ],
      responses: {
        '200': data('The code’s `ck` value, or null', {
          type: 'object',
          properties: { ck: { type: 'string', nullable: true } },
        }),
        ...refused('chat.use'),
      },
    },
  },
  '/api/chat/members': {
    get: {
      tags,
      summary: 'List who may chat',
      description:
        'Every user who may chat, by the cloud user id their devices write to the cloud chat log as. A device keeps the list, so with the church computer off it shows each message under its sender’s name here, never one the sender typed. Needs `chat.use`.',
      security,
      responses: {
        '200': data('Who may chat', {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              uuid: {
                type: 'string',
                example: '0b6c9a1e-2f4d-4e7a-9c1b-5d3e8f7a6b2c',
              },
              name: { type: 'string', example: 'Ana Pop' },
            },
          },
        }),
        ...refused('chat.use'),
      },
    },
  },
  '/api/chat/rooms': {
    get: {
      tags,
      summary: 'List the rooms',
      description:
        'Every room, oldest first, each with its newest message and how many messages the reader hasn’t read on this device, but those they sent from it. Every user with `chat.use` sees all of them. When anything in the chat changes, pages receive `chat_changed` over the WebSocket (nothing in it) and ask again. Needs `chat.use`.',
      security,
      parameters: [
        {
          name: 'read',
          in: 'query',
          required: false,
          schema: { type: 'string', example: '1:40,3:12' },
          description:
            'The last message read in each room on this device, as `<room id>:<message id>` pairs (at most 200)',
        },
        {
          name: 'device',
          in: 'query',
          required: false,
          schema: { type: 'string', maxLength: 64 },
          description:
            'The device that asks: a random id it made. The reader’s messages sent from another device are then unread too; left out, none of their own is',
        },
      ],
      responses: {
        '200': data('The rooms', { type: 'array', items: room }),
        '400': {
          description:
            '`read` is not room:message pairs, or `device` not an id',
        },
        ...refused('chat.use'),
      },
    },
    post: {
      tags,
      summary: 'Make a room',
      description: 'A new room, named 1 to 40 characters. Needs `chat.manage`.',
      security,
      requestBody: nameBody,
      responses: {
        '201': data('Made', room),
        '400': { description: 'No name, or longer than 40 characters' },
        ...refused('chat.manage'),
      },
    },
  },
  '/api/chat/rooms/{id}': {
    patch: {
      tags,
      summary: 'Rename a room',
      description: 'Needs `chat.manage`.',
      security,
      parameters: [roomId],
      requestBody: nameBody,
      responses: {
        '200': data('Renamed', room),
        '400': { description: 'No name, or longer than 40 characters' },
        ...noRoom,
        ...refused('chat.manage'),
      },
    },
    delete: {
      tags,
      summary: 'Delete a room',
      description:
        'The room goes with its messages and guest links (their guests are refused). The last room stays. Needs `chat.manage`.',
      security,
      parameters: [roomId],
      responses: {
        '200': data('Deleted', {
          type: 'object',
          properties: { deleted: { type: 'boolean' } },
        }),
        '409': { description: 'It is the last room' },
        ...noRoom,
        ...refused('chat.manage'),
      },
    },
  },
  '/api/chat/rooms/{id}/messages': {
    get: {
      tags,
      summary: 'List a room’s messages',
      description:
        'The room’s messages of the last 30 days after `after` (all when left out), oldest first: at most the newest 200. Needs `chat.use`.',
      security,
      parameters: [roomId, after],
      responses: {
        '200': messagePage,
        '400': { description: '`after` is not a message id' },
        ...noRoom,
        ...refused('chat.use'),
      },
    },
    post: {
      tags,
      summary: 'Send a message',
      description:
        'Plain text, trimmed, 1 to 500 characters, from the signed-in user. Pages then receive `chat_changed`. Needs `chat.use`.',
      security,
      parameters: [roomId],
      requestBody: textBody(false),
      responses: {
        '201': data('Sent', message),
        '400': {
          description:
            'No text, longer than 500 characters, or `device` not an id',
        },
        ...tooFast('More than 5 messages in 10 seconds from this user'),
        ...noRoom,
        ...refused('chat.use'),
      },
    },
    delete: {
      tags,
      summary: 'Clear a room',
      description:
        'Deletes every message of the room, for everyone; the room stays. Pages then receive `chat_changed`, and their next list’s `oldestId` drops what they held. Needs `chat.manage`.',
      security,
      parameters: [roomId],
      responses: {
        '200': data('Cleared', {
          type: 'object',
          properties: {
            cleared: { type: 'integer', description: 'Messages deleted' },
          },
        }),
        ...noRoom,
        ...refused('chat.manage'),
      },
    },
  },
  '/api/chat/rooms/{id}/links': {
    get: {
      tags,
      summary: 'List a room’s guest links',
      description:
        'The room’s secret links that still stand, newest first (never their tokens). Needs `chat.manage`.',
      security,
      parameters: [roomId],
      responses: {
        '200': data('The links', { type: 'array', items: link }),
        ...noRoom,
        ...refused('chat.manage'),
      },
    },
    post: {
      tags,
      summary: 'Make a guest link',
      description:
        'A secret link to this room for someone without an account: they choose a name, then read and write in this room only. Its token (`cht_` and 128 random bits) is answered once; only its SHA-256 is kept, on this computer. It stands 30 days unless revoked. `endpoints` says where it is opened, as for screen links: over the internet, `<publicAppUrl>/chat/guest#r=<relay>&h=<room>&g=<token>` (the web app, over WebRTC; null while remote access is off), or on the church network, `http://<address>:<port>/chat/guest#g=<token>`. The token stays in the fragment, so it never reaches a server in a URL or a Referer. Needs `chat.manage`.',
      security,
      parameters: [roomId],
      responses: {
        '201': data('Made', {
          type: 'object',
          properties: {
            ...link.properties,
            token: { type: 'string', description: 'Shown once' },
            endpoints: {
              type: 'object',
              properties: {
                internet: {
                  type: 'object',
                  nullable: true,
                  properties: {
                    publicAppUrl: { type: 'string' },
                    relay: { type: 'string' },
                    room: { type: 'string' },
                  },
                },
                network: {
                  type: 'object',
                  properties: {
                    addresses: { type: 'array', items: { type: 'string' } },
                    port: { type: 'integer' },
                  },
                },
              },
            },
          },
        }),
        ...noRoom,
        ...refused('chat.manage'),
      },
    },
  },
  '/api/chat/links/{id}': {
    delete: {
      tags,
      summary: 'Revoke a guest link',
      description:
        'Its guests are refused from their next request. Needs `chat.manage`.',
      security,
      parameters: [
        { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
      ],
      responses: {
        '200': data('Revoked', {
          type: 'object',
          properties: { revoked: { type: 'boolean' } },
        }),
        '404': { description: 'No such link' },
        ...refused('chat.manage'),
      },
    },
  },
  '/api/chat/guest/room': {
    get: {
      tags,
      summary: 'A guest’s room',
      description:
        'The room a secret link opens, and when the link ends. The link’s token goes in `X-User-Auth`; it opens these guest routes only, every other route refuses it.',
      security: guestSecurity,
      responses: {
        '200': data('The room', {
          type: 'object',
          properties: {
            room: {
              type: 'object',
              properties: { id: { type: 'integer' }, name: { type: 'string' } },
            },
            expiresAt: { type: 'integer', description: 'Unix time, ms' },
          },
        }),
        ...guestRefused,
      },
    },
  },
  '/api/chat/guest/messages': {
    get: {
      tags,
      summary: 'A guest reads the room',
      description:
        'As the team’s list, without the team’s user ids and without the proposals’ cards (no `proposals`). Guests ask again every few seconds.',
      security: guestSecurity,
      parameters: [after],
      responses: {
        '200': messagePage,
        '400': { description: '`after` is not a message id' },
        ...guestRefused,
      },
    },
    post: {
      tags,
      summary: 'A guest writes in the room',
      description:
        'Plain text, 1 to 500 characters, under the name the guest chose (1 to 40 characters), marked as a guest’s. Pages then receive `chat_changed`.',
      security: guestSecurity,
      requestBody: textBody(true),
      responses: {
        '201': data('Sent', message),
        '400': {
          description: 'No name or text, or one too long',
        },
        ...tooFast(
          'More than 5 messages in 10 seconds, or 60 in an hour, from the link’s guests',
        ),
        ...guestRefused,
      },
    },
  },
}
