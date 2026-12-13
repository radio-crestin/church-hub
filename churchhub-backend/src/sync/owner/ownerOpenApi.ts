/**
 * The OpenAPI paths of the owner's side of cloud sync (T-172), merged into
 * the service's document (openapi.ts).
 */
const error = (description: string) => ({
  description,
  content: {
    'application/json': { schema: { $ref: '#/components/schemas/Error' } },
  },
})

const churchId = {
  name: 'churchId',
  in: 'path',
  required: true,
  schema: { type: 'string' },
}

/** The church PC names itself on every call (see checkInstallation). */
export const installationHeaders = [
  {
    name: 'X-Church-Hub-Installation',
    in: 'header',
    schema: { type: 'string', pattern: '^[A-Za-z0-9_-]{8,64}$' },
    description:
      'The calling install of the app. The church server’s token works for one installation at a time; another gets 409 server_in_use.',
  },
  {
    name: 'X-Church-Hub-Installation-Name',
    in: 'header',
    schema: { type: 'string' },
    description: 'The PC’s name, URI-encoded (shown to the other PC).',
  },
]

const ok = (description: string, properties: Record<string, unknown>) => ({
  description,
  content: {
    'application/json': { schema: { type: 'object', properties } },
  },
})

const credentials = ok('The church server’s new credentials (shown once)', {
  churchId: { type: 'string' },
  deviceId: { type: 'string' },
  serverToken: { type: 'string' },
  pathSecret: { type: 'string' },
  readUrl: { type: 'string' },
})

const ownerErrors = {
  '401': error('Missing, forged or expired owner ticket (owner_unauthorized)'),
  '403': error('The account does not own the church (not_owner)'),
  '404': error('No such church'),
}

export const ownerOpenApiPaths = {
  '/sync/churches/{churchId}/owner': {
    post: {
      summary: 'Claim a guest church',
      description:
        'The church server, signed in with Google, makes its guest church owned by that account. Nothing moves. The same account again is a no-op.',
      security: [{ deviceToken: [] }],
      parameters: [churchId, ...installationHeaders],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: { ownerTicket: { type: 'string' } },
              required: ['ownerTicket'],
            },
          },
        },
      },
      responses: {
        '200': ok('Owned', { email: { type: 'string' } }),
        '401': error('Invalid device token or owner ticket'),
        '403': error('Not the church server’s token'),
        '409': error('Another account owns it (already_owned)'),
      },
    },
  },
  '/sync/churches/{churchId}/takeover': {
    post: {
      summary: 'This PC keeps the church server',
      description:
        'After a 409 server_in_use (the server token is on two PCs, e.g. a restored backup), the user picked this PC: its installation now holds the token and the other one is refused.',
      security: [{ deviceToken: [] }],
      parameters: [churchId, ...installationHeaders],
      responses: {
        '200': {
          description: 'Where to read',
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/Location' },
            },
          },
        },
        '401': error('Invalid token'),
        '403': error('Not the church server’s token'),
      },
    },
  },
  '/sync/owner/providers': {
    get: {
      summary: 'Who this backend signs accounts in with',
      description:
        'The providers /sync/owner/sign-in takes here, Apple first: a client shows a button for each and no other.',
      responses: {
        '200': ok('The providers', {
          providers: { type: 'array', items: { type: 'string', enum: ['apple', 'google'] } },
        }),
      },
    },
  },
  '/sync/owner/sign-in': {
    get: {
      summary: 'Start a sign-in with Google or Apple',
      description:
        'Redirects to Google’s account chooser (scopes openid email), or to Sign in with Apple (scope email, answered by a form post to /sync/apple/callback). The return URL and the client’s nonce travel sealed in the OAuth state (AES-GCM, a key derived from SYNC_SECRET), with Google’s PKCE verifier or the nonce Apple’s identity token must carry. Both providers answer alike (see /sync/owner/callback); an Apple account’s ticket names it `apple:<sub>`.',
      parameters: [
        {
          name: 'provider',
          in: 'query',
          required: false,
          schema: { type: 'string', enum: ['google', 'apple'], default: 'google' },
          description: 'Who signs the account in. Released apps omit it: Google.',
        },
        {
          name: 'returnUrl',
          in: 'query',
          required: true,
          schema: { type: 'string' },
          description:
            'Where the ticket goes: http://localhost or 127.0.0.1 (the church PC), or an ALLOWED_ORIGINS page.',
        },
        {
          name: 'nonce',
          in: 'query',
          required: true,
          schema: { type: 'string', pattern: '^[A-Za-z0-9_-]{16,128}$' },
          description: 'The PC’s own value, handed back with the ticket.',
        },
        {
          name: 'backupChallenge',
          in: 'query',
          required: false,
          schema: { type: 'string', pattern: '^[A-Za-z0-9_-]{43}$' },
          description:
            'Optional: base64url SHA-256 of a verifier the PC keeps. With it, the callback also hands back a cloud backup `grant` for the same account (one Church Hub Cloud sign-in), which POST /backup/session opens only with that verifier. Released apps omit it.',
        },
      ],
      responses: {
        '302': { description: 'To Google or Apple' },
        '400': error('returnUrl not allowed, no nonce, an unknown provider or a malformed backupChallenge'),
        '503': error('That provider’s sign-in is not configured here'),
      },
    },
  },
  '/sync/owner/callback': {
    get: {
      summary: 'Google’s answer',
      description:
        'Exchanges the code, reads the account’s verified id (sub) and email, and redirects to the returnUrl with `nonce`, `ticket` (cho_…, signed, valid one hour) and `expiresAt`, or with `error`. When the sign-in carried a backupChallenge and this backend runs cloud backup, it adds `grant` (chbg_…, five minutes, bound to that challenge) for POST /backup/session. When the returnUrl is the web app’s sign-in page (its path ends in /login) and the account is on the admin allowlist, it adds `adminTicket` (cha_…, one hour): the only credential that gives a Church Hub super admin’s powers on /sync/member/*.',
      responses: {
        '302': { description: 'Back to the church PC' },
        '400': error('Invalid or expired sign-in'),
      },
    },
  },
  '/sync/owner/churches': {
    get: {
      summary: 'The account’s church servers',
      description:
        'The churches the signed-in account owns, and those offered to it by a transfer (role pending).',
      security: [{ ownerTicket: [] }],
      responses: {
        '200': ok('Its churches', {
          email: { type: 'string' },
          churches: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                churchId: { type: 'string' },
                name: { type: 'string' },
                role: { type: 'string', enum: ['owner', 'pending'] },
                createdAt: { type: 'integer' },
                updatedAt: { type: 'integer' },
                serverLastSeenAt: { type: ['integer', 'null'] },
                deviceCount: { type: 'integer' },
                profile: {
                  oneOf: [
                    { $ref: '#/components/schemas/ChurchProfile' },
                    { type: 'null' },
                  ],
                },
              },
            },
          },
        }),
        '401': ownerErrors['401'],
      },
    },
  },
  '/sync/owner/churches/{churchId}/recover': {
    post: {
      summary: 'Recover the church on this PC',
      description:
        'Revokes the old church server token and issues one to the calling installation, with the current read path.',
      security: [{ ownerTicket: [] }],
      parameters: [churchId, ...installationHeaders],
      responses: { '200': credentials, ...ownerErrors },
    },
  },
  '/sync/owner/churches/{churchId}/reset': {
    post: {
      summary: 'Revoke every device and rotate the path',
      description:
        'Revokes every device (the server’s old token too), issues the calling installation a fresh server token and moves the church to a new path secret.',
      security: [{ ownerTicket: [] }],
      parameters: [churchId, ...installationHeaders],
      responses: { '200': credentials, ...ownerErrors },
    },
  },
  '/sync/owner/churches/{churchId}/transfer': {
    post: {
      summary: 'Offer the church to another Google account',
      description:
        'It stays the owner’s until that account accepts. A new offer replaces the previous one.',
      security: [{ ownerTicket: [] }],
      parameters: [churchId],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: { email: { type: 'string' } },
              required: ['email'],
            },
          },
        },
      },
      responses: {
        '200': ok('Offered', { pendingOwnerEmail: { type: 'string' } }),
        '400': error('No valid email, or it is the owner’s'),
        ...ownerErrors,
      },
    },
  },
  '/sync/owner/churches/{churchId}/accept': {
    post: {
      summary: 'Accept a church offered to you',
      security: [{ ownerTicket: [] }],
      parameters: [churchId],
      responses: {
        '200': ok('You own it', { email: { type: 'string' } }),
        '401': ownerErrors['401'],
        '403': error('Not offered to this account (not_offered)'),
      },
    },
  },
}
