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
  '/sync/auth/email': {
    get: {
      summary: 'The email code page',
      description:
        'The page an email sign-in opens (provider=email): the person types their email, gets a 6-digit code (through better-auth’s /accounts/email-otp/send-verification-otp), types it (/accounts/sign-in/email-otp) and goes on to /sync/auth/finish. Styles and script under a per-response CSP nonce; English or Romanian, by the language saved on this host or the browser’s.',
      parameters: [{ name: 'flow', in: 'query', required: true, schema: { type: 'string' } }],
      responses: {
        '200': { description: 'The page', content: { 'text/html': { schema: { type: 'string' } } } },
        '400': error('Invalid or expired sign-in, or not an email one'),
      },
    },
  },
  '/accounts/email-otp/send-verification-otp': {
    post: {
      summary: 'Email a sign-in code (better-auth)',
      description:
        'Sends a 6-digit code through Telnyx from EMAIL_FROM, in the language of Accept-Language (Romanian or English), valid 10 minutes, dead after 5 wrong tries; kept hashed and sealed in the bucket. Only for signing in (`type: sign-in`). Each code takes a slot in the day’s ledger first: one a minute and 5 a day per address, 20 a day per IP, and EMAIL_DAILY_LIMIT emails a day in all (default 100), the last kept for the one alert to ADMIN_ALERT_EMAIL, sent with the day’s last code. A refusal answers 429 with `code`: `too_soon`, `address_limit`, `ip_limit` or `daily_limit`.',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['email', 'type'],
              properties: {
                email: { type: 'string' },
                type: { type: 'string', enum: ['sign-in'] },
              },
            },
          },
        },
      },
      responses: {
        '200': { description: 'Sent' },
        '400': error('Not an email address, or not for signing in (`invalid_email`, `sign_in_only`)'),
        '429': error('No code now (`too_soon`, `address_limit`, `ip_limit`, `daily_limit`)'),
      },
    },
  },
  '/accounts/sign-in/email-otp': {
    post: {
      summary: 'Sign in with an email code (better-auth)',
      description:
        'Signs the address in with its code and sets the session cookie (encrypted, stamped with the account’s generation); the page then opens /sync/auth/finish. A wrong code answers 400 `INVALID_OTP`, an old one `OTP_EXPIRED`, the 6th try 403 `TOO_MANY_ATTEMPTS`.',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['email', 'otp'],
              properties: { email: { type: 'string' }, otp: { type: 'string', pattern: '^[0-9]{6}$' } },
            },
          },
        },
      },
      responses: {
        '200': { description: 'Signed in: the session cookie' },
        '400': error('A wrong or expired code'),
        '403': error('Too many wrong tries: ask for a new code'),
      },
    },
  },
  '/sync/auth/finish': {
    get: {
      summary: 'Finish a sign-in',
      description:
        'Where better-auth comes back once Google, Apple or the email code page has signed the person in. Reads the session better-auth has just set (an encrypted cookie, stamped with the account’s session generation) and redirects to the flow’s returnUrl with `nonce`, `ticket` (cho_…, one hour), `expiresAt`, and when asked a backup `grant` or, for a super admin on the web app’s /login, an `adminTicket`; a deletion’s confirmation answers `deleted=1` instead (or `error=wrong_account` for another account), and takes away the session it made, so the browser isn’t left signed in by it. A failure answers `error`: `access_denied` (cancelled), `unverified_account` (the provider hasn’t verified the email), `not_signed_in` (no session made by this sign-in), `expired`, or better-auth’s code.',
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
  '/sync/owner/callback': {
    get: {
      summary: 'Google’s answer',
      description:
        'The URI registered on the Google client (since before better-auth): handed on, as it came, to better-auth’s /accounts/callback/google.',
      responses: { '302': { description: 'To /sync/auth/finish' } },
    },
  },
  '/accounts/callback/{provider}': {
    get: {
      summary: 'A provider’s answer (better-auth)',
      description:
        'better-auth swaps the code, refuses an email the provider hasn’t verified, sets the session cookie and redirects to /sync/auth/finish. Google reaches it through /sync/owner/callback.',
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
