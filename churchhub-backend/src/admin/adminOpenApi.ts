/**
 * The OpenAPI paths of the admin panel (adminApp), merged into the
 * service's document (sync/openapi.ts): served at /admin on the internal
 * admin listener (ADMIN_PORT) and on the one public base ADMIN_PUBLIC_BASE
 * names, never on the Worker.
 */
const TAG = ['Admin panel']
const PANEL =
  'Served at <ADMIN_PUBLIC_BASE>/admin (only there among the public bases) and on the admin listener. Needs a signed-in admin on the allowlist (ADMIN_EMAILS / ADMIN_GOOGLE_SUBS, checked on every call); otherwise 403, counted in /metrics on the admin listener but never audited. Changing calls also need the CSRF token and a request from the panel’s own pages (403 csrf, audited). Every call a signed-in admin makes is written to the audit log. Rate limited per IP (429); on a public base without a rate limiter the panel answers 503.'

const error = (description: string) => ({
  description,
  content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
})
const ok = (description: string) => ({ description, content: { 'application/json': {} } })
const accountId = { name: 'accountId', in: 'path', required: true, schema: { type: 'string', pattern: '^[0-9a-f]{64}$' } }
const feedbackId = { name: 'id', in: 'path', required: true, schema: { type: 'string', pattern: '^\\d{13}-[A-Za-z0-9_-]{16}$' } }
const cursor = { name: 'cursor', in: 'query', description: 'The nextCursor of the previous page', schema: { type: 'string', pattern: '^[A-Za-z0-9_-]{1,128}$' } }
const refused = { '403': error('Not a signed-in admin, or no CSRF token (forbidden, csrf)'), '429': error('Too many requests (rate_limited)') }

const call = (summary: string, extra: Record<string, unknown> = {}) => ({
  tags: TAG,
  summary,
  description: PANEL,
  security: [{ adminSession: [] }],
  responses: { '200': ok(summary), ...refused },
  ...extra,
})

const page = (summary: string, description: string, responses: Record<string, unknown>) => ({
  get: { tags: TAG, summary, description, responses },
})

export const adminOpenApiPaths = {
  '/admin': page('The admin panel’s page', 'A static page (its script under a per-response CSP nonce) that reads and changes everything through admin/api, relative to itself.', { '200': { description: 'HTML' }, '429': refused['429'] }),
  '/admin/sign-in': page('Sign in with Google', 'Redirects to Google through better-auth on the panel’s base (its state in a cookie, so only this browser can finish the sign-in); Google answers at the callback registered for that base (googleRedirectUri: OWNER_REDIRECT_URI on a public base, ADMIN_REDIRECT_URI on the admin listener’s address, else <base>/sync/owner/callback), which goes on to /admin/finish. On the admin listener the base is its own address. 503 when Google sign-in is not configured.', { '302': { description: 'To Google' }, '429': refused['429'], '503': { description: 'Google sign-in is not configured' } }),
  '/admin/callback': page('Google’s answer', 'At the admin callback registered on the Google client before better-auth (ADMIN_REDIRECT_URI, on the admin listener): handed on, as it came, to better-auth’s /accounts/callback/google, which goes on to /admin/finish.', { '302': { description: 'To /admin/finish' }, '429': refused['429'] }),
  '/admin/finish': page('Back from Google', 'A super admin’s session (a Google sign-in on the allowlist, within its 12 hours) gets the panel’s session cookie (__Secure-chadmin) and is sent back to the panel, audited (sign_in); on a public base the same sign-in is the web app’s. Anyone else gets 403 and is sent back to the panel’s sign-in (#refused), counted in /metrics on the internal listener, not audited.', { '200': { description: 'Signed in: back to the panel' }, '403': { description: 'Not an admin: back to the sign-in' }, '429': refused['429'] }),
  '/admin/api/session': { get: call('The signed-in admin, its CSRF token and the quota bounds') },
  '/admin/api/sign-out': { post: call('Sign out') },
  '/admin/api/accounts': {
    get: call('Cloud backup accounts, searchable by email, 25 a page', {
      parameters: [
        { name: 'query', in: 'query', schema: { type: 'string' } },
        { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1 } },
      ],
    }),
  },
  '/admin/api/accounts/{accountId}': {
    get: call('An account’s usage, quota and backups', { parameters: [accountId] }),
    delete: call('Delete an account and everything it has (body: { confirm: its email or id })', { parameters: [accountId] }),
  },
  '/admin/api/accounts/{accountId}/quota': { put: call('Set its quota (body: { quotaBytes: 0-50 GiB or null })', { parameters: [accountId] }) },
  '/admin/api/accounts/{accountId}/suspended': { put: call('Pause or resume its uploads (body: { suspended })', { parameters: [accountId] }) },
  '/admin/api/accounts/{accountId}/reconcile': { post: call('Recompute its usage from the bucket', { parameters: [accountId] }) },
  '/admin/api/tombstones': { get: call('What deleted accounts keep (limits only), until purged') },
  '/admin/api/tombstones/{accountId}': { delete: call('Purge a deleted account’s limits now', { parameters: [accountId] }) },
  '/admin/api/feedback': {
    get: call('What people sent with the app’s Feedback button, newest first, 50 a page', {
      parameters: [{ name: 'page', in: 'query', schema: { type: 'integer', minimum: 1 } }],
    }),
  },
  '/admin/api/feedback/{id}/picture': { get: call('Its picture, as a data URL', { parameters: [feedbackId] }) },
  '/admin/api/feedback/{id}': { delete: call('Delete it, with its picture', { parameters: [feedbackId] }) },
  '/admin/api/audit': {
    get: call('The newest audit entries: admins’ panel calls and sign-ins, super admins’ church openings (open_church) and the revocation of their devices (revoke_admin_device)', {
      parameters: [{ name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 500 } }],
    }),
  },
  '/admin/api/library/submissions': { get: call('The Church Hub Library’s queue of submitted songs, with likely duplicates') },
  '/admin/api/library/submissions/{id}/decision': {
    post: call('Approve, merge or reject a submission', {
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    }),
  },
  '/admin/api/library/songs': { get: call('Search the curated library’s songs by title', { parameters: [{ name: 'q', in: 'query', schema: { type: 'string' } }] }) },
  '/admin/api/library/featured': {
    get: call('The sources every app is offered'),
    put: call('Change the sources every app is offered'),
  },
  '/admin/api/directory/churches': {
    get: call('Every church on the service, 50 a page in church-id order; a search (by name, place, id or a user’s email) reads 500 churches a call and returns what matched', {
      parameters: [
        { name: 'query', in: 'query', schema: { type: 'string', maxLength: 100 } },
        cursor,
      ],
      responses: { '200': ok('{ churches, nextCursor }'), '400': error('Invalid cursor (invalid_request)'), ...refused },
    }),
  },
  '/admin/api/directory/storage-requests': { get: call('The churches waiting for storage for their livestream videos, with who asked and how to reach them') },
  '/admin/api/churches/{churchId}/storage-request': {
    put: call('Mark a church’s storage request done (body: { done: true }); 404 when it asked for none', { parameters: [{ name: 'churchId', in: 'path', required: true, schema: { type: 'string' } }] }),
  },
  '/admin/api/churches/{churchId}/chat-log': {
    put: call('Turn a church’s encrypted chat log on or off (body: { enabled }); off by default, the chat routes answer 403 chat_not_enabled while off', {
      parameters: [{ name: 'churchId', in: 'path', required: true, schema: { type: 'string' } }],
      responses: { '200': ok('{ churchId, chatLog }'), '400': error('enabled is not a boolean (invalid_request)'), '404': error('No such church (not_found)'), ...refused },
    }),
  },
  '/admin/api/directory/libraries': {
    get: call('The libraries Church Hub offers every app (on the first page), then every other published one (listed and unlisted), 100 a page, with the church that shares it', {
      parameters: [cursor],
      responses: { '200': ok('{ libraries, nextCursor }'), '400': error('Invalid cursor (invalid_request)'), ...refused },
    }),
  },
  '/admin/api/directory/overview': {
    get: call('The overview’s counts: churches on the first directory page (and whether there are more), accounts, songs waiting for review, featured sources, and the 10 newest audit entries'),
  },
}
