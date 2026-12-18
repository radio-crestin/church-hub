import { proposalTarget } from './proposals'

/**
 * Changes proposed to a program: the worship team (`programs.propose`)
 * proposes adding, removing, moving or swapping an item, or a song's key;
 * a worship team lead or an admin (`programs.approve`) approves it, which
 * applies it, or rejects it with an optional reason. Kept 30 days on the
 * church computer, never synced.
 */
const security = [{ bearerAuth: [] }, { cookieAuth: [] }]
const tags = ['Program proposals']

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
const notFound = error('No such proposal (or program) in the last 30 days')
const answered = error(
  'The proposal was already answered, or (approve) the program changed since: its items are gone',
)

const itemId = { type: 'integer', description: 'A program item’s id' }
const afterItemId = (whenNull: string) => ({
  type: 'integer',
  nullable: true,
  description: `The item it goes after; null: ${whenNull}`,
})

const changeInput = {
  oneOf: [
    {
      type: 'object',
      title: 'Add',
      required: ['kind', 'item'],
      properties: {
        kind: { type: 'string', enum: ['add'] },
        item: proposalTarget,
        afterItemId: afterItemId('at the end'),
      },
    },
    {
      type: 'object',
      title: 'Remove',
      required: ['kind', 'itemId'],
      properties: { kind: { type: 'string', enum: ['remove'] }, itemId },
    },
    {
      type: 'object',
      title: 'Move',
      required: ['kind', 'itemId', 'afterItemId'],
      properties: {
        kind: { type: 'string', enum: ['move'] },
        itemId,
        afterItemId: afterItemId('to the start'),
      },
    },
    {
      type: 'object',
      title: 'Replace',
      required: ['kind', 'itemId', 'item'],
      properties: {
        kind: { type: 'string', enum: ['replace'] },
        itemId,
        item: proposalTarget,
      },
    },
    {
      type: 'object',
      title: 'Key',
      required: ['kind', 'itemId', 'keyLine'],
      properties: {
        kind: { type: 'string', enum: ['key'] },
        itemId: { ...itemId, description: 'A song item’s id' },
        keyLine: { type: 'string', maxLength: 200, example: 'Eb' },
      },
    },
  ],
}

const proposal = {
  type: 'object',
  properties: {
    id: { type: 'string', format: 'uuid' },
    scheduleId: { type: 'integer' },
    scheduleTitle: { type: 'string' },
    change: {
      type: 'object',
      description:
        'The change as given, with the titles it names (`title`, `afterTitle`, `newTitle`, a key’s `songId` and `fromKey`), kept as they were when proposed',
      properties: { kind: { type: 'string' } },
      additionalProperties: true,
    },
    note: { type: 'string', nullable: true },
    proposedBy: {
      type: 'object',
      properties: { userId: { type: 'integer' }, name: { type: 'string' } },
    },
    state: {
      type: 'string',
      enum: ['waiting', 'approved', 'rejected', 'withdrawn'],
    },
    reason: { type: 'string', nullable: true },
    createdAt: { type: 'integer', description: 'Unix milliseconds' },
    decidedAt: { type: 'integer', nullable: true },
    decidedBy: { type: 'string', nullable: true },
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
const proposals = {
  description: 'The proposals, newest first',
  content: {
    'application/json': {
      schema: {
        type: 'object',
        properties: { data: { type: 'array', items: proposal } },
      },
    },
  },
}
const state = {
  name: 'state',
  in: 'query',
  required: false,
  schema: { type: 'string', enum: ['waiting', 'approved', 'rejected'] },
}
const id = {
  name: 'id',
  in: 'path',
  required: true,
  schema: { type: 'string' },
}
const scheduleId = {
  name: 'id',
  in: 'path',
  required: true,
  schema: { type: 'integer' },
}
const whoSees =
  'Everyone’s for who may approve (`programs.approve`), one’s own for who may propose (`programs.propose`); both need `programs.view`. Withdrawn ones are left out unless `state` asks. When they change, pages receive `program_proposals_changed` over the WebSocket (no data) and read them again.'

export const programProposalsPaths = {
  '/api/program-proposals': {
    get: {
      tags,
      summary: 'List the proposed program changes of every program',
      description: `${whoSees} With \`state=waiting\`, the pending ones (their count by program).`,
      security,
      parameters: [state],
      responses: {
        '200': proposals,
        '400': error('state must be waiting, approved or rejected'),
        ...errors,
      },
    },
  },
  '/api/schedules/{id}/proposals': {
    get: {
      tags,
      summary: 'List the proposed changes of one program',
      description: whoSees,
      security,
      parameters: [scheduleId, state],
      responses: {
        '200': proposals,
        '400': error('state must be waiting, approved or rejected'),
        ...errors,
      },
    },
    post: {
      tags,
      summary: 'Propose a change to a program',
      description:
        'The program stays as it is until a worship team lead or an admin approves it; a card goes to the chat’s first room. At most 20 a person in 10 minutes (429 with `retryAfter`). Needs `programs.propose` and `programs.view`.',
      security,
      parameters: [scheduleId],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['change'],
              properties: {
                change: changeInput,
                note: {
                  type: 'string',
                  maxLength: 140,
                  example: 'The congregation asked for it',
                },
              },
            },
          },
        },
      },
      responses: {
        '201': oneProposal('The proposal, waiting'),
        '400': error('A malformed change, or a note too long'),
        ...errors,
        '404': error('No such program, item, song, translation or verses'),
        '429': error(
          'Too many proposals: try again after `retryAfter` seconds',
        ),
      },
    },
  },
  '/api/schedules/{id}/proposals/approve': {
    post: {
      tags,
      summary: 'Approve every change waiting on a program',
      description:
        'Each is applied as if approved alone, oldest first, so a later one may build on an earlier one. One whose items are gone since (stale) stays waiting, to answer on its own; the rest still go through. Pages receive `schedule_changed` and `program_proposals_changed` once. Needs `programs.approve`.',
      security,
      parameters: [scheduleId],
      responses: {
        '200': {
          description: 'What was approved, and what stays waiting',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: {
                    type: 'object',
                    properties: {
                      approved: { type: 'array', items: proposal },
                      stale: {
                        type: 'array',
                        items: proposal,
                        description:
                          'The program changed under these: still waiting',
                      },
                    },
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
  '/api/program-proposals/{id}': {
    delete: {
      tags,
      summary: 'Withdraw one’s own proposed change',
      description: 'Only while it waits. Needs `programs.propose`.',
      security,
      parameters: [id],
      responses: {
        '200': {
          description: 'Withdrawn',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: {
                    type: 'object',
                    properties: { ok: { type: 'boolean' } },
                  },
                },
              },
            },
          },
        },
        ...errors,
        '404': notFound,
        '409': answered,
      },
    },
  },
  '/api/program-proposals/{id}/approve': {
    post: {
      tags,
      summary: 'Approve a proposed change: apply it to the program',
      description:
        'Applied in one transaction (a key to its song, in the song’s history as the approver’s edit); a change whose items are gone since is refused (409) and nothing changes. Pages receive `schedule_changed` and `program_proposals_changed`. Needs `programs.approve`.',
      security,
      parameters: [id],
      responses: {
        '200': oneProposal('The proposal, approved'),
        ...errors,
        '404': notFound,
        '409': answered,
      },
    },
  },
  '/api/program-proposals/{id}/reject': {
    post: {
      tags,
      summary: 'Reject a proposed change',
      description:
        'The program stays as it is; the proposer sees the reason. Needs `programs.approve`.',
      security,
      parameters: [id],
      requestBody: {
        required: false,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                reason: {
                  type: 'string',
                  maxLength: 280,
                  example: 'We sang it last week',
                },
              },
            },
          },
        },
      },
      responses: {
        '200': oneProposal('The proposal, rejected'),
        '400': error('A reason too long'),
        ...errors,
        '404': notFound,
        '409': answered,
      },
    },
  },
}
