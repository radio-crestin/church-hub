/**
 * The OpenAPI paths of the signed-in person's own account, merged into the
 * service's document (openapi.ts).
 */
export const accountOpenApiPaths = {
  '/sync/member/account/deletion': {
    post: {
      summary: 'Start deleting the account',
      description:
        'Answers the address of a sign-in with the account’s own provider (/sync/auth/start: Google or Apple), which must sign the same account in again to confirm. Its finish then deletes the account and redirects to returnUrl with `#nonce=…&deleted=1` (`appleRevoke=failed` too when Apple refused to revoke the grant), or `error=wrong_account` when another account signed in. Deleting ends every session of the account, removes its email’s member and owner markers, the devices it opened on the web and its ownership of churches (an ownerless church stays as it is, recoverable by its computer), and revokes an Apple account’s grant. The churches keep all their data, their users’ emails included.',
      security: [{ memberTicket: [] }, { ownerTicket: [] }, { adminTicket: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['returnUrl', 'nonce'],
              properties: {
                returnUrl: { type: 'string', description: 'An allowed web app page (ALLOWED_ORIGINS).' },
                nonce: { type: 'string', description: '16–128 base64url characters, handed back.' },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Where to confirm',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { url: { type: 'string' } },
              },
            },
          },
        },
        '400': {
          description: 'returnUrl not allowed, or no nonce',
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/Error' } },
          },
        },
        '401': {
          description: 'No valid ticket',
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/Error' } },
          },
        },
      },
    },
  },
}
