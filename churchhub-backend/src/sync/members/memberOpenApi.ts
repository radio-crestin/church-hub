import { deviceAccountSchema } from '../deviceAccount'

/**
 * The OpenAPI paths of churches' users on the web app (Google sign-in),
 * and of Church Hub super admins there, merged into the service's document
 * (sync/openapi.ts).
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

const cursor = {
  name: 'cursor',
  in: 'query',
  required: false,
  description: 'The previous page’s nextCursor.',
  schema: { type: 'string', pattern: '^[A-Za-z0-9_-]{1,128}$' },
}

const SUPER_ADMIN =
  'A Church Hub super admin is a Google account on the admin panel’s allowlist (ADMIN_EMAILS, ADMIN_GOOGLE_SUBS; its email verified by Google) calling with an admin ticket (cha_… from the web app’s sign-in, or the chma_… its kept sign-in renews), the allowlist checked again on every call (403 not_admin once off it). With a member’s or an owner ticket the same account is only a member.'

const memberChurchSchema = {
  type: 'object',
  properties: {
    churchId: { type: 'string' },
    name: { type: 'string' },
    slug: { type: ['string', 'null'] },
    city: { type: ['string', 'null'] },
    country: { type: ['string', 'null'], description: 'ISO 3166-1 alpha-2' },
    access: {
      type: 'string',
      enum: ['member', 'admin'],
      description: 'member: one of its users (or its owner); admin: a Church Hub super admin who is none of them',
    },
    isOwner: { type: 'boolean', description: 'The signed-in account owns the church' },
    userName: {
      type: ['string', 'null'],
      description: 'The user it opens the church as (for an admin, its first active super admin; null: none)',
    },
    userCount: { type: 'integer', description: 'Active users' },
    deviceCount: { type: 'integer', description: 'Devices with a live token, the church server aside' },
    chatLog: { type: 'boolean', description: 'The church’s encrypted chat log on the backend is on (/chat/*)' },
    createdAt: { type: 'integer', description: 'Unix seconds' },
    updatedAt: { type: 'integer', description: 'Unix seconds of the last accepted write' },
  },
}

const renewedSession = json('The account and a fresh ticket for the member routes', {
  email: { type: 'string' },
  superAdmin: { type: 'boolean' },
  ticket: {
    type: 'string',
    description: 'chma_… for a super admin’s session (a Google sign-in on the allowlist), else chm_…: for the member routes only (the owner’s routes refuse it); an hour, never past the session’s end.',
  },
  expiresAt: { type: 'integer', description: 'When the ticket expires (unix seconds).' },
  sessionExpiresAt: { type: 'integer', description: 'When the session ends and a sign-in is needed again (unix seconds).' },
})

const ownOrigin = error('Not called from an allowed web app or this service’s own page (forbidden_origin)')

export const memberOpenApiPaths = {
  '/sync/member/session': {
    post: {
      summary: 'A fresh ticket, for a web app released before better-auth',
      description:
        'Where a web app released before better-auth, still cached in a browser, posts its ticket once signed in. The ticket proves nothing here: the session the sign-in just left answers, exactly as /sync/member/session/refresh.',
      security: [{ webSession: [] }],
      responses: {
        '200': renewedSession,
        '401': error('No session: sign in again (no_session)'),
        '403': ownOrigin,
        '429': error('Too many requests (rate_limited)'),
      },
    },
    delete: {
      summary: 'Sign out everywhere',
      description:
        'Ends every session of the account (this browser’s, its other browsers’, any copy of the cookie: the account’s session generation moves on), takes this browser’s session cookies away, and the admin panel’s session here when the panel is served on the same base.',
      security: [{ webSession: [] }],
      responses: {
        '200': json('Signed out', { signedOut: { type: 'boolean' } }),
        '403': ownOrigin,
        '429': error('Too many requests (rate_limited)'),
      },
    },
  },
  '/sync/member/session/refresh': {
    post: {
      summary: 'A fresh ticket from the kept sign-in',
      description:
        'The web app calls it on every visit (a sign-in, through /sync/owner/sign-in, leaves the session in this browser) and before its ticket expires; the ticket is kept in the page’s memory only. A super admin (a Google sign-in on the allowlist) gets an admin ticket, for the session’s 12 hours; anyone else a member’s, for its 30 days. When the admin panel’s own page calls it (on the base the panel is served on), a super admin also gets the panel’s session cookie, written to the audit log as a sign-in: one Google sign-in for both. A session made for the church PC’s sign-in (one that returns anywhere but the web app’s /login) renews nothing: 401, so a shared church computer’s browser isn’t left signed in.',
      security: [{ webSession: [] }],
      responses: {
        '200': renewedSession,
        '401': error('No session, it ended, or the account signed out since: sign in again (no_session); its cookies are taken away'),
        '403': ownOrigin,
        '429': error('Too many requests (rate_limited)'),
      },
    },
  },
  '/sync/member/churches': {
    get: {
      summary: 'The churches this Google account may open on the web app',
      description: `Signed in with Google through /sync/owner/sign-in (a web page gets the ticket in its address’s fragment). Lists the churches where an active user has this email (set in the app’s Settings › Users), and the ones the account owns. ${SUPER_ADMIN} For one, every other church on the service follows (access admin), a page at a time in church-id order: only the page’s states are read; a search (query: name, address, city, country, id, owner’s or a user’s email; diacritics ignored) reads a window of 500 and returns what matched in it, its nextCursor continuing the search. The account’s own churches come on the first page only. For anyone else query and cursor are ignored and nextCursor is null.`,
      security: [{ memberTicket: [] }, { ownerTicket: [] }, { adminTicket: [] }],
      parameters: [
        { name: 'query', in: 'query', required: false, schema: { type: 'string', maxLength: 100 } },
        cursor,
      ],
      responses: {
        '200': json('Its churches', {
          email: { type: 'string' },
          superAdmin: { type: 'boolean' },
          adminPanelUrl: {
            type: ['string', 'null'],
            description: 'For a super admin, the admin panel online (<ADMIN_PUBLIC_BASE>/admin), when it is served on a public base',
          },
          churches: { type: 'array', items: memberChurchSchema },
          nextCursor: { type: ['string', 'null'] },
        }),
        '400': error('A malformed cursor (invalid_request)'),
        '403': error('An admin ticket whose account left the allowlist (not_admin)'),
        ...signInErrors,
      },
    },
    post: {
      summary: 'Found a church on the web app',
      description:
        'The signed-in account founds a church as a PC’s Church Hub Cloud sign-in does: registered with the account as its owner (a PC adopts it by recovering it with the same account), named (name, city, country; its page address is derived), with the founder as its super admin user (userName, the account’s email on it) and a device for this browser as that user, as POST …/devices gives one. No church server token is handed out. Guarded like registering a church (SYNC_RATE_LIMITER per IP); an account founds at most 10.',
      security: [{ memberTicket: [] }, { ownerTicket: [] }, { adminTicket: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['name', 'city', 'country', 'userName'],
              properties: {
                name: { type: 'string', maxLength: 120 },
                city: { type: 'string', maxLength: 80 },
                country: { type: 'string', description: 'ISO 3166-1 alpha-2' },
                userName: { type: 'string', maxLength: 80, description: 'The founder’s name in the church' },
              },
            },
          },
        },
      },
      responses: {
        '201': json('The church and this browser’s device (its token shown once)', {
          churchId: { type: 'string' },
          slug: { type: 'string' },
          deviceId: { type: 'string' },
          token: { type: 'string' },
          readUrl: { type: 'string' },
          userId: { type: 'string', description: 'The user the device is bound to (as GET /sync/churches/{churchId}/device answers)' },
          userName: { type: 'string' },
          access: { type: 'string', enum: ['member'] },
          expiresAt: { type: 'null' },
        }),
        '400': error('A missing or malformed field (invalid_request)'),
        '409': error('The account owns as many churches as it may (too_many_churches)'),
        ...signInErrors,
      },
    },
  },
  '/sync/member/churches/{churchId}/devices': {
    post: {
      summary: 'Open the church in this browser',
      description: `A device for this browser, for the account’s user in the church (its email on an active user; for the owner, the first active super admin): the same as the PC’s “Add a device”, listed and revoked with the others, with that user’s permissions. The browser then joins as a join link would. ${SUPER_ADMIN} One who is no user of the church opens it as its first active super admin (full access); the device is named “Church Hub admin — <email>” in the church’s device list, lasts 12 hours (expiresAt) and only while the account stays on the allowlist (its token is refused on use otherwise, and a sweep revokes it, moving the church’s read path, audited as revoke_admin_device), and the opening is written to the admin audit log (action open_church): when the log can’t be written the opening is refused (503) or its device revoked.`,
      security: [{ memberTicket: [] }, { ownerTicket: [] }, { adminTicket: [] }],
      parameters: [{ name: 'churchId', in: 'path', required: true, schema: { type: 'string' } }],
      responses: {
        '201': json('The device (its token shown once)', {
          churchId: { type: 'string' },
          deviceId: { type: 'string' },
          token: { type: 'string' },
          readUrl: { type: 'string' },
          userId: { type: 'string', description: 'The user the device is bound to (as GET /sync/churches/{churchId}/device answers)' },
          userName: { type: 'string' },
          access: { type: 'string', enum: ['member', 'admin'] },
          expiresAt: { type: ['integer', 'null'], description: 'Unix seconds its token expires at (a super admin’s device); null: never' },
          account: deviceAccountSchema,
        }),
        '403': error('The account is no user of the church (not_member), or an admin ticket’s account left the allowlist (not_admin)'),
        '404': error('No such church, to a super admin (not_found)'),
        '409': error('A super admin found no active super admin to open the church as (no_super_admin)'),
        '503': error('The admin audit log is not configured (not_configured)'),
        ...signInErrors,
      },
    },
  },
  '/sync/member/libraries': {
    get: {
      summary: 'Every shared song library, for a Church Hub super admin',
      description: `${SUPER_ADMIN} On the first page, the libraries Church Hub offers every app, with the song count they ship with until they are published here (updatedAt null). Then every other published library under libraries/ (listed in the catalog or unlisted), a page of 100 at a time in id order: its manifest’s name, publisher, song count and last publish, and the church that shares it (null for Church Hub’s own).`,
      security: [{ memberTicket: [] }, { adminTicket: [] }],
      parameters: [cursor],
      responses: {
        '200': json('The libraries', {
          libraries: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                sourceId: { type: 'string' },
                name: { type: 'string' },
                publisher: { type: ['string', 'null'] },
                listed: { type: 'boolean' },
                songCount: { type: 'integer' },
                updatedAt: { type: ['string', 'null'], format: 'date-time' },
                churchId: { type: ['string', 'null'] },
                churchName: { type: ['string', 'null'] },
              },
            },
          },
          nextCursor: { type: ['string', 'null'] },
        }),
        '403': error('No admin ticket, or its account left the allowlist (not_admin)'),
        ...signInErrors,
      },
    },
  },
}
