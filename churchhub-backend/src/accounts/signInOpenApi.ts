const error = (description: string) => ({
  description,
  content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
})

/**
 * The OpenAPI paths of signing in (better-auth's callbacks, our start and
 * finish around them), merged into the service's document (openapi.ts).
 */
export const signInOpenApiPaths = {
  '/sync/auth/start': {
    get: {
      summary: 'Start a sealed sign-in',
      description:
        'Opens a sign-in flow sealed by this service (a deletion’s confirmation hands its address to the client) and redirects through better-auth to Google or Apple, with better-auth’s state in an encrypted cookie (SameSite=None on https, for Apple’s form post).',
      parameters: [{ name: 'flow', in: 'query', required: true, schema: { type: 'string' } }],
      responses: {
        '302': { description: 'To Google or Apple' },
        '400': error('Invalid or expired sign-in'),
        '503': error('Sign-in is not configured here'),
      },
    },
  },
  '/sync/auth/finish': {
    get: {
      summary: 'Finish a sign-in',
      description:
        'Where better-auth comes back once Google or Apple has answered. Reads the session better-auth has just set (an encrypted cookie, stamped with the account’s session generation) and redirects to the flow’s returnUrl with `nonce`, `ticket` (cho_…, one hour), `expiresAt`, and when asked a backup `grant` or, for a super admin on the web app’s /login, an `adminTicket`; a deletion’s confirmation answers `deleted=1` instead. A failure answers `error`: `access_denied` (cancelled), `unverified_account` (the provider hasn’t verified the email), `not_signed_in` (no session made by this sign-in), `expired`, or better-auth’s code.',
      parameters: [
        { name: 'flow', in: 'query', required: true, schema: { type: 'string' } },
        { name: 'error', in: 'query', required: false, schema: { type: 'string' } },
      ],
      responses: {
        '302': { description: 'Back to the client' },
        '400': error('Invalid sign-in'),
      },
    },
  },
  '/accounts/callback/{provider}': {
    get: {
      summary: 'Google’s answer (better-auth)',
      description:
        'better-auth swaps the code, refuses an email the provider hasn’t verified, sets the session cookie and redirects to /sync/auth/finish. The URI registered on the Google client.',
      parameters: [
        { name: 'provider', in: 'path', required: true, schema: { type: 'string', enum: ['google', 'apple'] } },
      ],
      responses: { '302': { description: 'To /sync/auth/finish' } },
    },
    post: {
      summary: 'Apple’s form post (better-auth)',
      description:
        'Sign in with Apple answers with a form post; better-auth turns it into the GET above. The return URL registered on the Services ID.',
      parameters: [
        { name: 'provider', in: 'path', required: true, schema: { type: 'string', enum: ['apple'] } },
      ],
      responses: { '302': { description: 'To the GET callback' } },
    },
  },
}
