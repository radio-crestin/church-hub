/**
 * Proposals to the control room: the worship team proposes a song, one of
 * its slides or a Bible passage; the operator presents it, adds it to the
 * program or dismisses it. Kept one service day (12 hours).
 */
const security = [{ bearerAuth: [] }, { cookieAuth: [] }]
const tags = ['Proposals']

const errors = {
  '401': { $ref: '#/components/responses/Unauthorized' },
  '403': { $ref: '#/components/responses/Forbidden' },
}
const error = (description: string) => ({
  description,
  content: {
    'application/json': {
      schema: { type: 'object', properties: { error: { type: 'string' } } },
    },
  },
})
const withdrawn = {
  description: 'Withdrawn',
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
const notFound = error('No such proposal this service day')
const answered = error('The proposal was already answered')

export const proposalTarget = {
  oneOf: [
    {
      type: 'object',
      title: 'Song',
      required: ['kind', 'songId'],
      properties: {
        kind: { type: 'string', enum: ['song'] },
        songId: { type: 'integer' },
        slideIndex: {
          type: 'integer',
          nullable: true,
          description:
            'The slide, 0-based in the presented order (choruses repeated); null or left out: the song from its start',
        },
      },
    },
    {
      type: 'object',
      title: 'Bible passage',
      required: [
        'kind',
        'translationId',
        'bookCode',
        'startChapter',
        'startVerse',
      ],
      properties: {
        kind: { type: 'string', enum: ['bible'] },
        translationId: { type: 'integer' },
        bookCode: { type: 'string', example: 'JHN' },
        startChapter: { type: 'integer' },
        startVerse: { type: 'integer' },
        endChapter: { type: 'integer', description: 'Default: startChapter' },
        endVerse: { type: 'integer', description: 'Default: startVerse' },
        translationAbbreviation: { type: 'string', readOnly: true },
        bookName: { type: 'string', readOnly: true },
      },
    },
  ],
}

/** A proposal as stored: what the chat's cards show of it. */
export const proposalRecord = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    target: proposalTarget,
    title: {
      type: 'string',
      description: 'The song’s title or the passage’s reference',
      example: 'Ioan 3:16-18',
    },
    detail: {
      type: 'string',
      nullable: true,
      description: 'The proposed slide’s first line',
    },
    note: { type: 'string', nullable: true, maxLength: 140 },
    proposedBy: {
      type: 'object',
      properties: { userId: { type: 'integer' }, name: { type: 'string' } },
    },
    state: {
      type: 'string',
      enum: ['waiting', 'presented', 'queued', 'dismissed', 'withdrawn'],
      description:
        '`withdrawn` (taken back by its proposer) only on a chat card: the lists leave those out',
    },
    createdAt: { type: 'integer', description: 'Unix time, ms' },
    decidedAt: { type: 'integer', nullable: true },
    decidedBy: {
      type: 'string',
      nullable: true,
      description:
        'The operator who answered it, or the proposer who withdrew it',
    },
  },
}

const proposal = {
  type: 'object',
  properties: {
    ...proposalRecord.properties,
    verses: {
      type: 'array',
      description: 'A passage’s verses, to present it; empty for a song',
      items: {
        type: 'object',
        properties: {
          verseId: { type: 'integer' },
          chapter: { type: 'integer' },
          verse: { type: 'integer' },
          text: { type: 'string' },
        },
      },
    },
  },
}

const oneProposal = (description: string) => ({
  description,
  content: {
    'application/json': {
      schema: { type: 'object', properties: { data: proposal } },
    },
  },
})

const id = {
  name: 'id',
  in: 'path',
  required: true,
  schema: { type: 'string' },
}

export const proposalsPaths = {
  '/api/proposals': {
    get: {
      tags,
      summary: 'List this service day’s proposals',
      description:
        'Newest first: everyone’s for who may present (`control_room.control`), one’s own for who may propose (`control_room.propose`); only songs for who has `songs.view` and passages for who has `bible.view`. When they change, pages receive `proposals_changed` over the WebSocket (no data) and read them again here.',
      security,
      responses: {
        '200': {
          description: 'The proposals',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { data: { type: 'array', items: proposal } },
              },
            },
          },
        },
        ...errors,
      },
    },
    post: {
      tags,
      summary: 'Propose a song, a slide or a passage to the control room',
      description:
        'Waits for the operator. At most 10 a person in 10 minutes (429 with `Retry-After`), a passage of at most 50 verses. Needs `control_room.propose`, and `songs.view` for a song or `bible.view` for a passage.',
      security,
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['target'],
              properties: {
                target: proposalTarget,
                note: {
                  type: 'string',
                  maxLength: 140,
                  example: 'After the sermon',
                },
              },
            },
          },
        },
      },
      responses: {
        '201': oneProposal('The proposal, waiting'),
        '400': error('A malformed target or a note too long'),
        ...errors,
        '404': error('No such song, slide, translation, book or verses'),
        '429': error(
          'Too many proposals: try again after `retryAfter` seconds',
        ),
      },
    },
  },
  '/api/proposals/{id}': {
    delete: {
      tags,
      summary: 'Withdraw one’s own proposal',
      description: 'Only while it waits. Needs `control_room.propose`.',
      security,
      parameters: [id],
      responses: {
        '200': withdrawn,
        ...errors,
        '404': notFound,
        '409': answered,
      },
    },
  },
  '/api/proposals/{id}/accept': {
    post: {
      tags,
      summary: 'Take a proposal up',
      description:
        'Records that the operator presented it (through `/api/presentation/temporary-song` or `temporary-bible-passage`) or added it to the program (`/api/schedules/{id}/items`); the proposer sees it at once. Needs `control_room.control`, and `songs.view` or `bible.view` for what it holds.',
      security,
      parameters: [id],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['outcome'],
              properties: {
                outcome: { type: 'string', enum: ['presented', 'queued'] },
              },
            },
          },
        },
      },
      responses: {
        '200': oneProposal('The proposal, answered'),
        '400': error('outcome must be presented or queued'),
        ...errors,
        '404': notFound,
        '409': answered,
      },
    },
  },
  '/api/proposals/{id}/dismiss': {
    post: {
      tags,
      summary: 'Dismiss a proposal',
      description:
        'The proposer sees it was dismissed. Needs `control_room.control`, and `songs.view` or `bible.view` for what it holds.',
      security,
      parameters: [id],
      responses: {
        '200': oneProposal('The proposal, dismissed'),
        ...errors,
        '404': notFound,
        '409': answered,
      },
    },
  },
}
