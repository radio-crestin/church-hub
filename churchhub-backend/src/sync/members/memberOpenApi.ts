/**
 * The OpenAPI paths of churches' users on the web app (Google sign-in),
 * merged into the service's document (sync/openapi.ts).
 */
const error = (description: string) => ({
  description,
  content: {
    'application/json': { schema: { $ref: '#/components/schemas/Error' } },
  },
})

const json = (description: string, properties: Record<string, unknown>) => ({
  description,
  content: {
    'application/json': { schema: { type: 'object', properties } },
  },
})

const signInErrors = {
  '401': error('Missing, forged or expired ticket (owner_unauthorized)'),
  '429': error('Too many requests (rate_limited)'),
}

export const memberOpenApiPaths = {
  '/sync/member/churches': {
    get: {
      summary: 'The churches this Google account may open on the web app',
      description:
        'Signed in with Google through /sync/owner/sign-in (a web page gets the ticket in its address’s fragment). Lists the churches where an active user has this email (set in the app’s Settings › Users), and the ones the account owns.',
      security: [{ ownerTicket: [] }],
      responses: {
        '200': json('Its churches', {
          email: { type: 'string' },
          churches: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                churchId: { type: 'string' },
                name: { type: 'string' },
                slug: { type: ['string', 'null'] },
                userName: { type: 'string', description: 'The user it opens the church as' },
              },
            },
          },
        }),
        ...signInErrors,
      },
    },
  },
  '/sync/member/churches/{churchId}/devices': {
    post: {
      summary: 'Open the church in this browser',
      description:
        'A device for this browser, for the account’s user in the church (its email on an active user; for the owner, the first active super admin): the same as the PC’s “Add a device”, listed and revoked with the others, with that user’s permissions. The browser then joins as a join link would.',
      security: [{ ownerTicket: [] }],
      parameters: [{ name: 'churchId', in: 'path', required: true, schema: { type: 'string' } }],
      responses: {
        '201': json('The device (its token shown once)', {
          churchId: { type: 'string' },
          deviceId: { type: 'string' },
          token: { type: 'string' },
          readUrl: { type: 'string' },
          userName: { type: 'string' },
        }),
        '403': error('The account is no user of the church (not_member)'),
        ...signInErrors,
      },
    },
  },
}
