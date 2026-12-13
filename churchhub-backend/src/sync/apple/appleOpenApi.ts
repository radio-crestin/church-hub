/**
 * The OpenAPI path of Sign in with Apple's notifications, merged into the
 * service's document (openapi.ts).
 */
export const appleOpenApiPaths = {
  '/sync/apple/notifications': {
    post: {
      summary: 'Apple’s account notifications',
      description:
        'Sign in with Apple’s server-to-server notifications (the endpoint registered for the app): `{"payload": "<JWT>"}`, signed by Apple, for the bundle id or the Services ID. `consent-revoked` ends every session of the account `apple:<sub>`; `account-delete` deletes it as /sync/member/account/deletion does, by the email its last sign-in kept. Other events change nothing.',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['payload'],
              properties: { payload: { type: 'string' } },
            },
          },
        },
      },
      responses: {
        '200': { description: 'Received' },
        '400': {
          description: 'Not a valid notification from Apple',
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/Error' } },
          },
        },
        '503': {
          description: 'Sign in with Apple is not configured',
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/Error' } },
          },
        },
      },
    },
  },
}
