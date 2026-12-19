const accessLink = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    kind: {
      type: 'string',
      enum: ['cloud', 'network'],
      description:
        "cloud: the web app's join link, which works from anywhere; network: this PC's sign-in page, on the church network only",
    },
    userId: { type: 'integer', description: 'The user it signs in as' },
    userName: { type: 'string' },
    name: {
      type: 'string',
      description: 'Who or what it is for; may be empty',
    },
    createdAt: { type: 'integer', description: 'Epoch ms' },
    url: {
      type: 'string',
      description:
        'The link itself, built afresh (it follows the church read path and this PC address); it carries the token, and the church’s chat keys in its fragment (`#…ck=`)',
    },
    lastSeenAt: {
      type: 'integer',
      nullable: true,
      description:
        "Epoch ms a cloud link's device last reached Church Hub Cloud; null: not yet, or a network link",
    },
  },
}

const json = (description: string, schema: object) => ({
  description,
  content: { 'application/json': { schema } },
})

const errorResponse = (description: string) =>
  json(description, {
    type: 'object',
    properties: { error: { type: 'string' } },
  })

const security = [{ bearerAuth: [] }, { cookieAuth: [] }]
const tags = ['Access Links']

export const accessLinkPaths = {
  '/api/access-links': {
    get: {
      tags,
      summary: 'List the access links',
      description:
        'The links that still work, newest first. A link whose user is gone, or whose cloud device was revoked elsewhere, is dropped. Needs users.edit.',
      security,
      responses: {
        '200': json('The links', {
          type: 'object',
          properties: { data: { type: 'array', items: accessLink } },
        }),
        '403': errorResponse('Missing users.edit'),
      },
    },
    post: {
      tags,
      summary: 'Make an access link',
      description:
        "A link that signs whoever opens it in as the user, with the user's permissions, until it is deleted. By default through Church Hub Cloud: a device of the church on the sync service, joined with the web app's link, which reaches this PC from anywhere. With networkOnly, a token of its own that signs in on this PC's sign-in page (/api/auth/user/{token}), on the church network only. Needs users.edit.",
      security,
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['userId'],
              properties: {
                userId: { type: 'integer' },
                name: {
                  type: 'string',
                  maxLength: 200,
                  description: 'Who or what it is for',
                },
                networkOnly: { type: 'boolean', default: false },
              },
            },
          },
        },
      },
      responses: {
        '201': json('The link', {
          type: 'object',
          properties: { data: accessLink },
        }),
        '400': errorResponse('Not a user id, or a name not a string'),
        '403': errorResponse(
          'Missing users.edit, or not_allowed: the user holds a permission the caller lacks (or is a super admin), so the link would sign someone in above its maker',
        ),
        '404': errorResponse('unknown_user: no such active user'),
        '409': errorResponse(
          'not_connected: the church is not on Church Hub Cloud (a cloud link)',
        ),
        '502': errorResponse('Church Hub Cloud refused the device'),
      },
    },
  },
  '/api/access-links/{id}': {
    delete: {
      tags,
      summary: 'Delete an access link',
      description:
        "The link stops working: a cloud link's device is revoked on the sync service; whoever signed in with a network link is signed out at their next request. Needs users.edit.",
      security,
      parameters: [
        { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
      ],
      responses: {
        '200': json('Deleted', {
          type: 'object',
          properties: {
            data: {
              type: 'object',
              properties: { deleted: { type: 'boolean' } },
            },
          },
        }),
        '403': errorResponse('Missing users.edit'),
        '404': errorResponse('No such link'),
      },
    },
  },
}
