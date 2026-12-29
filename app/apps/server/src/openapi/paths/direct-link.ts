const json = (description: string, properties: object) => ({
  description,
  content: {
    'application/json': {
      schema: {
        type: 'object',
        properties: { data: { type: 'object', properties } },
      },
    },
  },
})

const errorResponse = (description: string) => ({
  description,
  content: {
    'application/json': {
      schema: { type: 'object', properties: { error: { type: 'string' } } },
    },
  },
})

const jsonBody = (properties: object, required: string[]) => ({
  required: true,
  content: {
    'application/json': { schema: { type: 'object', required, properties } },
  },
})

const signedIn = [{ bearerAuth: [] }, { cookieAuth: [] }]

const linkSchema = {
  type: 'object',
  nullable: true,
  description:
    'How a device calls this computer over WebRTC on the church network, with no relay. Null when nobody is signed in on an encrypted request.',
  properties: {
    addresses: {
      type: 'array',
      items: { type: 'string' },
      description: 'Its network addresses, the likeliest first',
    },
    port: { type: 'integer', description: 'The UDP port it answers on' },
    ufrag: { type: 'string', description: 'The ICE name it answers to' },
    pwd: { type: 'string', description: 'The ICE password' },
    fingerprint: {
      type: 'string',
      description:
        "SHA-256 of the certificate this computer made itself (`AA:BB:…`): a device refuses any other. The https port's certificate is the same one.",
    },
  },
}

const oldSignIns = json('The sign-ins from before the network was encrypted', {
  count: { type: 'integer' },
  lastUsedAt: {
    type: 'number',
    nullable: true,
    description:
      'Epoch ms one was last used; null when none was since the update',
  },
})

export const directLinkPaths = {
  '/api/direct-link': {
    get: {
      tags: ['Direct Link'],
      summary: 'How to open an encrypted link to this computer',
      description:
        "Public. The church network is encrypted (docs/direct-link.md): with no encryption, another device gets only the app's files, this answer and what a livestream screen for OBS draws; anything else answers 403 `encrypted_only`. A browser opens the link itself (WebRTC); a program calls the same API over https on `httpsPort`, trusting the certificate whose SHA-256 is `link.fingerprint`.",
      responses: {
        '200': json('The way in', {
          needed: {
            type: 'boolean',
            description: 'Whether this request came unencrypted',
          },
          link: linkSchema,
          httpsPort: {
            type: 'integer',
            nullable: true,
            description: 'The https port for programs (unencrypted request)',
          },
          renew: {
            type: 'boolean',
            description:
              'The sign-in is from before the network was encrypted, and can be traded for one of its own (encrypted request)',
          },
        }),
      },
    },
  },
  '/api/direct-link/codes': {
    post: {
      tags: ['Direct Link'],
      summary: 'Make a sign-in code for the church network',
      description:
        'A code that signs a device in as the user on the church network, with no internet: opened at `http://<address>:<port>/open-link#t=<code>`. It works for 10 minutes, and its sign-in never opens a terminal. Needs users.edit and every permission the user holds; never with a sign-in that crossed the network unencrypted.',
      security: signedIn,
      requestBody: jsonBody({ userId: { type: 'integer' } }, ['userId']),
      responses: {
        '201': json('The code', {
          code: { type: 'string' },
          expiresAt: { type: 'number', description: 'Epoch ms' },
        }),
        '400': errorResponse('userId is not a user id'),
        '403': errorResponse('Missing users.edit, or the user holds more'),
      },
    },
  },
  '/api/direct-link/moves/{code}': {
    post: {
      tags: ['Direct Link'],
      summary: "Bring a browser's old sign-in cookie to the encrypted link",
      description:
        'The one sign-in taken unencrypted: a browser signed in before the network was encrypted sends its cookie here, with the code it got inside the link (POST /api/auth/moves). The cookie is dropped, and the sign-in it is traded for is answered only inside the link.',
      parameters: [
        {
          name: 'code',
          in: 'path',
          required: true,
          schema: { type: 'string' },
        },
      ],
      responses: {
        '204': { description: 'Brought, and the cookie dropped' },
        '404': errorResponse('No such code, or no sign-in to bring'),
      },
    },
  },
  '/api/auth/moves': {
    post: {
      tags: ['Direct Link'],
      summary: 'Start moving a cookie sign-in into the encrypted link',
      description:
        'Encrypted requests only. Answers the code the browser takes its cookie to (POST /api/direct-link/moves/{code}).',
      responses: { '200': json('The code', { code: { type: 'string' } }) },
    },
  },
  '/api/auth/moves/{code}': {
    post: {
      tags: ['Direct Link'],
      summary: 'Finish moving a cookie sign-in',
      description:
        "Answers the device's own sign-in, in place of the cookie it brought. Once per code.",
      parameters: [
        {
          name: 'code',
          in: 'path',
          required: true,
          schema: { type: 'string' },
        },
      ],
      responses: {
        '200': json('The sign-in', {
          token: { type: 'string' },
          name: { type: 'string', nullable: true },
        }),
        '401': errorResponse('Nothing was brought, or it works no more'),
      },
    },
  },
  '/api/auth/link-sign-in': {
    post: {
      tags: ['Direct Link'],
      summary: 'Sign in by a link or a code',
      description:
        "Trades the token of an account's old QR code, of a network access link or of a church network code for a sign-in of the device's own. Without `confirmed` it only says whose it is, for the page to ask first. That sign-in never opens a terminal, and ends with the link it came by.",
      requestBody: jsonBody(
        { token: { type: 'string' }, confirmed: { type: 'boolean' } },
        ['token'],
      ),
      responses: {
        '200': json('Whose it is, and the sign-in once confirmed', {
          name: { type: 'string' },
          token: { type: 'string', nullable: true },
        }),
        '401': errorResponse('The link or code works no more'),
      },
    },
  },
  '/api/old-sign-ins': {
    get: {
      tags: ['Direct Link'],
      summary: 'Sign-ins from before the network was encrypted',
      description:
        'How many QR codes, links and devices from before still work, and when one was last used. They never open a terminal. Needs users.view.',
      security: signedIn,
      responses: {
        '200': oldSignIns,
        '403': errorResponse('Missing users.view'),
      },
    },
    delete: {
      tags: ['Direct Link'],
      summary: 'Stop them all',
      description:
        'Every QR code, link and device from before asks for a new code. Needs users.edit.',
      security: signedIn,
      responses: {
        '200': oldSignIns,
        '403': errorResponse('Missing users.edit'),
      },
    },
  },
}
