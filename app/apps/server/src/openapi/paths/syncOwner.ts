/** An error answer of the cloud sync owner routes. */
const error = (description: string) => ({
  description,
  content: {
    'application/json': {
      schema: {
        type: 'object',
        properties: { error: { type: 'string' }, code: { type: 'string' } },
      },
    },
  },
})

const json = (description: string, data: Record<string, unknown>) => ({
  description,
  content: {
    'application/json': {
      schema: {
        type: 'object',
        properties: { data: { type: 'object', properties: data } },
      },
    },
  },
})

const body = (properties: Record<string, unknown>, required: string[]) => ({
  required: true,
  content: {
    'application/json': {
      schema: { type: 'object', properties, required },
    },
  },
})

const churchId = {
  name: 'churchId',
  in: 'path',
  required: true,
  schema: { type: 'string' },
}

const ownerErrors = {
  '403': error(
    'Not from localhost, the account does not own the church, or owner_only: no owner is signed in on this PC, or the owner’s session here is another user’s (only whoever signed in for it may act with it)',
  ),
  '409': error('not_connected, already_connected or server_in_use'),
  '502': error('The sync service failed (failed)'),
  '503': error('The sync service does not answer (service_unreachable)'),
}

const ownedChurch = {
  type: 'object',
  properties: {
    churchId: { type: 'string' },
    name: { type: 'string', description: 'The church server’s PC name' },
    role: { type: 'string', enum: ['owner', 'pending'] },
    createdAt: { type: 'integer', description: 'Unix seconds' },
    updatedAt: { type: 'integer', description: 'Unix seconds' },
    serverLastSeenAt: { type: ['integer', 'null'] },
    deviceCount: { type: 'integer' },
    profile: {
      type: ['object', 'null'],
      properties: {
        name: { type: 'string' },
        city: { type: 'string' },
        country: { type: 'string' },
        slug: { type: 'string' },
      },
    },
  },
}

const profileInput = {
  name: { type: 'string', minLength: 1, maxLength: 120 },
  city: { type: 'string', minLength: 1, maxLength: 80 },
  country: {
    type: 'string',
    pattern: '^[A-Z]{2}$',
    description: 'ISO 3166-1 alpha-2',
  },
}

const churchProfile = {
  name: { type: 'string' },
  city: { type: 'string' },
  country: { type: 'string' },
  slug: { type: 'string' },
  pageUrl: {
    type: 'string',
    description: 'The church’s public page: `<web app>/<slug>`',
  },
}

/**
 * Cloud sync's owner on this PC (T-172): Google sign-in through the sync
 * service, and what the owner does with it. Every route is localhost only.
 */
export const syncOwnerPaths: Record<string, Record<string, unknown>> = {
  '/api/sync/cloud/profile': {
    put: {
      tags: ['Sync'],
      summary: 'Name the church and choose its page address',
      description:
        'As the signed-in owner, sets the connected church’s name, city and country on Church Hub Cloud. Without `slug`, it keeps its slug (or gets one derived from the name and city); with one, it gets that one when free. The old address keeps leading to the church.',
      requestBody: body(
        {
          ...profileInput,
          slug: {
            type: 'string',
            pattern: '^[a-z0-9]+(?:-[a-z0-9]+)+$',
            maxLength: 60,
          },
        },
        ['name', 'city', 'country'],
      ),
      responses: {
        '200': json('The church’s profile', churchProfile),
        '400': error('invalid_request, invalid_slug or reserved_slug'),
        '403': ownerErrors['403'],
        '409': {
          description:
            'slug_taken (another church has it; `suggestion` is a free one), or not_connected',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  error: { type: 'string' },
                  suggestion: { type: ['string', 'null'] },
                },
              },
            },
          },
        },
        '502': ownerErrors['502'],
      },
    },
  },
  '/api/sync/cloud/owner/providers': {
    get: {
      tags: ['Sync'],
      summary: 'Who the owner can sign in with',
      description:
        'The providers the sync service signs owners in with (its /sync/owner/providers), Apple first, a code by email last: `["apple", "google", "email"]` once Sign in with Apple and email codes are set up there. A service from before Apple, or one that does not answer within 3 seconds, gives `["google"]`. Only accessible from localhost.',
      responses: {
        '200': json('The providers', {
          providers: {
            type: 'array',
            items: { type: 'string', enum: ['apple', 'google', 'email'] },
          },
        }),
        '403': error('Not from localhost'),
      },
    },
  },
  '/api/sync/cloud/owner/sign-in': {
    post: {
      tags: ['Sync'],
      summary: 'Start the owner’s sign-in (Google or Apple)',
      description:
        'The Church Hub Cloud sign-in, with Google or, when `provider` is `apple` or `email`, with Apple or a code sent by email (the sync service’s own code page). Returns the sync service’s sign-in URL to open in the browser. A nonce only this PC knows rides along; the sign-in returns to /api/sync/cloud/owner/callback with a one-hour owner ticket, kept in memory (never in the database or backups). `connect` then turns cloud sync on owned by that account, `claim` makes this guest church theirs, `manage` only signs in. For a super admin, when this PC is not signed in to cloud backup and the sync service is the backend cloud backup lives on, the hash of a verifier this server keeps rides along as `backupChallenge`, and the same sign-in signs this PC in to cloud backup too.',
      requestBody: body(
        {
          intent: {
            type: 'string',
            enum: ['connect', 'claim', 'manage'],
          },
          provider: {
            type: 'string',
            enum: ['google', 'apple', 'email'],
            description: 'Who signs the owner in; Google when left out.',
          },
          profile: {
            type: 'object',
            description:
              'The church’s name, city and country: once the sign-in has connected (or claimed) a church this account owns, it is named with them and gets its slug.',
            properties: profileInput,
            required: ['name', 'city', 'country'],
          },
          serviceUrl: {
            type: 'string',
            description: 'A self-hosted sync service, for `connect`.',
          },
        },
        ['intent'],
      ),
      responses: {
        '200': json('The URL to open', { authUrl: { type: 'string' } }),
        '400': error('No valid intent or provider'),
        '403': error('Not from localhost'),
      },
    },
  },
  '/api/sync/cloud/owner/callback': {
    get: {
      tags: ['Sync'],
      summary: 'Owner sign-in return (browser)',
      description:
        'Where the sync service sends the browser back. Refused unless the nonce is one this PC issued in the last 10 minutes; then keeps the owner session, swaps a cloud backup `grant` (when the sign-in asked for one) and this server’s verifier for a cloud backup session, and does what the sign-in was for. Answers a small HTML page.',
      parameters: ['nonce', 'ticket', 'expiresAt', 'grant', 'error'].map(
        (name) => ({
          name,
          in: 'query',
          schema: { type: 'string' },
        }),
      ),
      responses: {
        '200': {
          description: 'A page saying whether the sign-in worked',
          content: { 'text/html': { schema: { type: 'string' } } },
        },
      },
    },
  },
  '/api/sync/cloud/sign-out': {
    post: {
      tags: ['Sync'],
      summary: 'Sign out of Church Hub Cloud',
      description:
        'Everything the Church Hub Cloud sign-in opened on this PC: signs out of cloud backup (the service refuses its tokens; automatic cloud backups stop), forgets the owner session, and turns cloud sync off when the church is owned by a Google account. The church and the backups stay in the cloud. A guest church keeps syncing. Needs `users.edit` and `settings.edit`.',
      responses: {
        '200': json('Signed out', { signedOut: { type: 'boolean' } }),
        '403': error('Not from localhost, or missing a permission'),
        '502': error(
          'Cloud backup could not be reached (nothing was signed out)',
        ),
      },
    },
  },
  '/api/sync/cloud/owner/sign-out': {
    post: {
      tags: ['Sync'],
      summary: 'Forget the owner session',
      responses: {
        '200': json('Signed out', { signedOut: { type: 'boolean' } }),
        '403': error('Not from localhost'),
      },
    },
  },
  '/api/sync/cloud/owner/churches': {
    get: {
      tags: ['Sync'],
      summary: 'The owner’s church servers',
      description:
        'The churches the signed-in account owns, and those offered to it by a transfer (`pending`).',
      responses: {
        '200': json('Their churches', {
          email: { type: 'string' },
          churches: { type: 'array', items: ownedChurch },
        }),
        ...ownerErrors,
      },
    },
  },
  '/api/sync/cloud/owner/account-churches': {
    get: {
      tags: ['Sync'],
      summary: 'The owner account’s churches on the web app',
      description:
        'The churches the signed-in owner’s Google account opens on the web app: those it owns and those where it is a user (the sync service’s member list). For the owner only: whoever signed in on this PC with the owner’s Google account (the PC’s own window, or the user who started that sign-in), while that session lasts (403 owner_only for anyone else).',
      responses: {
        '200': json('Their churches', {
          email: { type: 'string' },
          churches: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                churchId: { type: 'string' },
                name: { type: 'string' },
                slug: {
                  type: ['string', 'null'],
                  description: 'Its page: <web app>/<slug>',
                },
                city: { type: ['string', 'null'] },
                country: { type: ['string', 'null'] },
                isOwner: { type: 'boolean' },
                userName: { type: ['string', 'null'] },
              },
            },
          },
        }),
        ...ownerErrors,
      },
    },
  },
  '/api/sync/cloud/owner/churches/{churchId}/recover': {
    post: {
      tags: ['Sync'],
      summary: 'Recover a church on this PC',
      description:
        'This PC becomes the church’s server: the old server token is revoked and a fresh one issued with the current read path; cloud sync turns on and the library comes down on the first cycle.',
      parameters: [churchId],
      responses: {
        '200': json('Recovered', { churchId: { type: 'string' } }),
        ...ownerErrors,
      },
    },
  },
  '/api/sync/cloud/owner/churches/{churchId}/transfer': {
    post: {
      tags: ['Sync'],
      summary: 'Offer the church to another Google account',
      description:
        'The church stays the owner’s until that account signs in and accepts it.',
      parameters: [churchId],
      requestBody: body({ email: { type: 'string' } }, ['email']),
      responses: {
        '200': json('Offered', { pendingOwnerEmail: { type: 'string' } }),
        '400': error('invalid_email'),
        ...ownerErrors,
      },
    },
  },
  '/api/sync/cloud/owner/churches/{churchId}/accept': {
    post: {
      tags: ['Sync'],
      summary: 'Accept a church offered to you',
      parameters: [churchId],
      responses: {
        '200': json('You own it', { email: { type: 'string' } }),
        ...ownerErrors,
      },
    },
  },
  '/api/sync/cloud/owner/reset': {
    post: {
      tags: ['Sync'],
      summary: 'Revoke every device',
      description:
        'Revokes every device of this PC’s church, its own old server token included, issues this PC a fresh one and moves the church to a new read path: phones are paired again, and a copied backup file opens nothing.',
      responses: {
        '200': json('Revoked; the new read path', {
          readUrl: { type: 'string' },
        }),
        ...ownerErrors,
      },
    },
  },
  '/api/sync/cloud/keep': {
    post: {
      tags: ['Sync'],
      summary: 'Pick which PC keeps the church',
      description:
        'After another PC turned up with this church’s server token (a backup restored there; status cloud.serverConflict): `here: true` takes the church over and syncs on (the other PC is refused from its next call), `false` disconnects this PC.',
      requestBody: body({ here: { type: 'boolean' } }, ['here']),
      responses: {
        '200': json('Done', { kept: { type: 'boolean' } }),
        '400': error('here must be a boolean'),
        ...ownerErrors,
      },
    },
  },
}
