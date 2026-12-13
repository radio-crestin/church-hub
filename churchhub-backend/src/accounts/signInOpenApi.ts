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
        'Sends a 6-digit code through Telnyx from EMAIL_FROM, in the language of Accept-Language (Romanian or English), valid 10 minutes, dead after 5 wrong tries; kept hashed and sealed in the bucket. Only for signing in (`type: sign-in`). Each code takes a slot in the day’s ledger first: 20 a day per IP, then 10 a day per address, 5 in 15 minutes, a minute apart, and EMAIL_DAILY_LIMIT emails a day in all (default 100): the last kept for the one alert to ADMIN_ALERT_EMAIL, a fifth for addresses that own a church or signed in before. Past what the address may take of the day, the answer is the same 200 as a code sent, and none is, though the address and the IP are counted as if one were, so neither this answer nor the next tells whether an address is known. Per IP, at most 10 asked in 10 minutes (429 without a code). A refusal answers 429 with `code`: `ip_limit`, `address_daily_limit`, `too_soon` or `address_limit`.',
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
        '200': { description: 'Sent, or past the day’s allowance (nothing sent): the same answer' },
        '400': error('Not an email address as better-auth takes it (lowercased, never trimmed), or not for signing in (`invalid_email`, `sign_in_only`)'),
        '429': error('No code now (`ip_limit`, `address_daily_limit`, `too_soon`, `address_limit`; none: too many from this IP)'),
      },
    },
  },
  '/accounts/sign-in/email-otp': {
    post: {
      summary: 'Sign in with an email code (better-auth)',
      description:
        'Signs the address in with its code and sets the session cookie (encrypted, stamped with the account’s generation); the page then opens /sync/auth/finish. Each try is counted in the bucket before the code is checked, on the ETag it read, so parallel tries never share one: a try that loses that race answers 429 `busy`. A wrong code answers 400 `INVALID_OTP`, an old one `OTP_EXPIRED`, the 6th try 403 `TOO_MANY_ATTEMPTS`. Per IP, at most 30 tries in 10 minutes (429 without a code).',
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
        '429': error('A parallel try took this one (`busy`), or too many from this IP (no code)'),
      },
    },
  },
  '/sync/auth/finish': {
    get: {
      summary: 'Finish a sign-in',
      description:
        'Where better-auth comes back once Google, Apple or the email code page has signed the person in. Reads the session better-auth has just set (an encrypted cookie, stamped with the account’s session generation) and redirects to the flow’s returnUrl with `nonce`, `ticket` (cho_…, one hour), `expiresAt`, and when asked a backup `grant` (Google sign-ins only: cloud backups stay Google accounts) or, for a super admin on the web app’s /login, an `adminTicket`; a deletion’s confirmation answers `deleted=1` instead (or `error=wrong_account` for another account), and takes away the session it made, so the browser isn’t left signed in by it; so does every sign-in that doesn’t return to the web app’s /login (the church PC’s), which leaves its browser no session. A failure answers `error`: `access_denied` (cancelled), `unverified_account` (the provider hasn’t verified the email), `not_signed_in` (no session made by this sign-in), `expired`, or better-auth’s code.',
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
