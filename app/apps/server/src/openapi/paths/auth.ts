const userLinkToken = {
  name: 'token',
  in: 'path',
  required: true,
  schema: { type: 'string' },
  description: "The user's token (usr_...)",
}

const signedInRedirect = {
  description: 'Signed in, redirecting to the app',
  headers: {
    'Set-Cookie': {
      description: 'Authentication cookie',
      schema: { type: 'string' },
    },
    Location: {
      description: 'The app on the host the link was opened from',
      schema: { type: 'string' },
    },
  },
}

const invalidUserLink = {
  description: 'Invalid or inactive user token',
  content: {
    'application/json': {
      schema: { $ref: '#/components/schemas/Error' },
    },
  },
}

export const authPaths = {
  '/api/auth/user/{token}': {
    get: {
      tags: ['Authentication'],
      summary: 'Open a user sign-in link',
      description:
        "The link in a user's QR code (Settings > Users, Settings > Phones). Opened by the user (scanned, typed or pasted: `Sec-Fetch-Site` `none` or `same-origin`), it sets the user's authentication cookie and redirects to the app on the host it was opened from. Opened from another site's page, or without `Sec-Fetch-Site` (browsers send it only to https and to this machine, so every plain-http network address), it answers a page that asks the user to confirm, whose button posts the link back.",
      parameters: [userLinkToken],
      responses: {
        '200': {
          description: 'The confirmation page (opened from another page)',
          content: { 'text/html': { schema: { type: 'string' } } },
        },
        '302': signedInRedirect,
        '401': invalidUserLink,
      },
    },
    post: {
      tags: ['Authentication'],
      summary: 'Sign a device in with a user sign-in link',
      description:
        "The confirmation page's button: sets the user's authentication cookie and redirects to the app. Like every write, refused from an origin the server doesn't trust.",
      parameters: [userLinkToken],
      responses: {
        '303': signedInRedirect,
        '401': invalidUserLink,
        '403': {
          description: 'Sent from an origin the server does not trust',
        },
      },
    },
  },
  '/api/auth/local-users': {
    get: {
      tags: ['Authentication'],
      summary: 'List users for the local login screen',
      description:
        "Public endpoint returning the minimal user list (id, name, isSuperAdmin, hasPassword, isDefaultAccount) shown on the login screen and in the account switcher. Never exposes tokens or permissions. Each user's linked Google `email` is added only when the caller is signed in and may see users (a super admin, the system token, or a user with `users.view`); anonymous callers, screen links and this machine's cookie-less display surfaces never get it.",
      responses: {
        '200': {
          description: 'List of selectable users',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        id: { type: 'integer' },
                        name: { type: 'string' },
                        isSuperAdmin: { type: 'boolean' },
                        hasPassword: { type: 'boolean' },
                        isDefaultAccount: {
                          type: 'boolean',
                          description:
                            'One of the accounts every install starts with: Public (songs and the Bible, read only), Worship team (also the presentations, read only, with changes proposed for approval) or Worship team lead (also makes the presentations and approves the proposed changes). A first start signs in without asking when the only other active account is passwordless.',
                        },
                        email: {
                          type: ['string', 'null'],
                          description:
                            'The linked Google email, or null. Present only for callers who may see users.',
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
  '/api/auth/device-login': {
    post: {
      tags: ['Authentication'],
      summary: 'Sign in a joined phone with its device token',
      description:
        "For a phone that joined the church with a link (cloud sync) and reaches this computer over WebRTC: the sync service is asked whose the device token is, and the answer is that user and a session of that device, which the phone sends back as `X-User-Auth` (a WebRTC tunnel carries no cookies). The session is never the user's own token: it ends when the device is revoked (at once from this computer, within 30 s from anywhere else, checked with the sync service). A revoked token, the church server's own, or a user who is unknown here or inactive is refused; after five refusals a minute from one address the answer is 429.",
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['token'],
              properties: {
                token: {
                  type: 'string',
                  description: 'The device token of the join link.',
                },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Signed in',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: { $ref: '#/components/schemas/CurrentUser' },
                  token: {
                    type: 'string',
                    description: 'The device session token, for `X-User-Auth`.',
                  },
                },
              },
            },
          },
        },
        '400': { description: 'No token' },
        '401': { description: 'The sync service refused the token' },
        '429': { description: 'Too many failed device logins (Retry-After)' },
        '503': {
          description:
            'service_unreachable: the sync service did not answer and has not confirmed this device lately',
        },
      },
    },
  },
  '/api/auth/login': {
    post: {
      tags: ['Authentication'],
      summary: 'Log in as a local user',
      description:
        'Verifies credentials and sets the `user_auth` session cookie. An account with a password needs it. A passwordless account signs in freely from this machine (judged by the TCP peer address, never the Host header); from another device the first attempt answers 401 `pairing_required` with a `pairingId` and shows a 6-digit code in the desktop app, and the next attempt sends `pairingId` and `code` (valid 2 minutes, 5 tries). A password sent from another device gives a sign-in that never opens a terminal (docs/direct-link.md).',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['userId'],
              properties: {
                userId: { type: 'integer' },
                password: { type: 'string' },
                pairingId: {
                  type: 'string',
                  description:
                    'The pairing a previous `pairing_required` answer opened.',
                },
                code: {
                  type: 'string',
                  description: 'The 6-digit code shown in the desktop app.',
                },
                keep: {
                  type: 'string',
                  enum: ['page', 'app'],
                  description:
                    "For a device no cookie reaches this computer from, which keeps the answered `token` itself: `page` on the page opened at the computer's own address (a sign-in of its own, which never opens a terminal), `app` on the hub's page or in the app.",
                },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Login successful; session cookie set',
          headers: {
            'Set-Cookie': {
              description: 'Session cookie',
              schema: { type: 'string' },
            },
          },
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: { $ref: '#/components/schemas/CurrentUser' },
                  ticket: {
                    type: 'string',
                    example: 'signed-in',
                    description:
                      'Always `signed-in`: phone apps released before 2026-11-27 read it as the sign of success.',
                  },
                  token: {
                    type: 'string',
                    description:
                      'The session token, only to a request from this machine (the desktop app sends it back as `X-User-Auth`).',
                  },
                },
              },
            },
          },
        },
        '401': {
          description:
            'Invalid credentials, or `pairing_required` (a code is now shown in the desktop app)',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  error: {
                    type: 'string',
                    example: 'pairing_required',
                  },
                  pairingId: { type: 'string' },
                  expiresAt: {
                    type: 'integer',
                    description: 'When the code expires (ms since epoch)',
                  },
                },
              },
            },
          },
        },
        '429': {
          description:
            '`too_many_attempts`: the account got 10 wrong passwords or codes from other devices in 5 minutes; try again after `Retry-After` seconds. Never from this machine.',
        },
      },
    },
  },
  '/api/auth/logout': {
    post: {
      tags: ['Authentication'],
      summary: 'Log out',
      description: 'Clears the `user_auth` session cookie.',
      responses: {
        '200': {
          description: 'Logged out',
          headers: {
            'Set-Cookie': {
              description: 'Cleared session cookie',
              schema: { type: 'string' },
            },
          },
        },
      },
    },
  },
  '/api/auth/me': {
    get: {
      tags: ['Authentication'],
      summary: 'Get the current session',
      description:
        'Returns the logged-in user and their permissions, or `data: null` when no session is active (server reachable but signed out).',
      responses: {
        '200': {
          description: 'Current user, or null when signed out',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: {
                    oneOf: [
                      { $ref: '#/components/schemas/CurrentUser' },
                      { type: 'null' },
                    ],
                  },
                },
              },
            },
          },
        },
      },
    },
  },
}
