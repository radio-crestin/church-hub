/**
 * The OpenAPI paths of Sign in with Apple's side of the sign-in, merged into
 * the service's document (openapi.ts).
 */
export const appleOpenApiPaths = {
  '/sync/apple/callback': {
    post: {
      summary: 'Apple’s answer',
      description:
        'Apple’s form post at the end of a sign-in started at /sync/owner/sign-in?provider=apple. Exchanges the code with Apple (a client secret signed with the Sign in with Apple key), verifies the identity token (Apple’s signature, the Services ID, the sealed nonce, a verified email, a Hide My Email address included) and redirects (303) to the returnUrl exactly as /sync/owner/callback does, for the account `apple:<sub>`. Apple’s cancel comes back as error=access_denied. Apple’s tokens are not kept. Never an admin ticket: super admins are Google accounts.',
      requestBody: {
        required: true,
        content: {
          'application/x-www-form-urlencoded': {
            schema: {
              type: 'object',
              properties: {
                code: { type: 'string' },
                state: { type: 'string' },
                error: { type: 'string' },
              },
            },
          },
        },
      },
      responses: {
        '303': { description: 'Back to the client' },
        '400': {
          description: 'Invalid or expired sign-in',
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
