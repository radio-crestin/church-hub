const tags = ['Mixing']

const parameters = [
  {
    name: 'id',
    in: 'path',
    required: true,
    description: 'The page, from page_live_start or page_list',
    schema: { type: 'string', pattern: '^[a-z0-9][a-z0-9-]{0,63}$' },
  },
  {
    name: 'secret',
    in: 'path',
    required: true,
    description:
      "48 hex characters (192 random bits) in the page's `path` (page_live_start, page_list): the only key",
    schema: { type: 'string', pattern: '^[0-9a-f]{48}$' },
  },
  {
    name: 'path',
    in: 'path',
    required: true,
    description:
      'The rest of the path under the page, slashes included (empty for its first page); the query goes on too',
    schema: { type: 'string' },
  },
]

const text = (description: string) => ({
  description,
  content: { 'text/plain': { schema: { type: 'string' } } },
})

const operation = {
  tags,
  summary: 'A page a program on this computer serves',
  description:
    "Any method, passed to http://127.0.0.1:<port>/<path> of the program page_live_start registered (port and pid), while the page is live and that process still listens on the port (checked on every request; the page is marked stopped when it doesn't). Cookies, Authorization and X-User-Auth are dropped; X-Forwarded-Prefix carries the page's prefix. The answer is the program's, without Set-Cookie, plus `Content-Security-Policy: sandbox …` (no origin: it can never act as the person in Church Hub), `Referrer-Policy: no-referrer` and `Access-Control-Allow-Origin: *`; preflights are answered here. Without the slash after the secret: a 308 to it. Public: the link is the key.",
  security: [],
  parameters,
  responses: {
    '200': {
      description: "The program's answer, any status and type",
      content: { '*/*': { schema: { type: 'string', format: 'binary' } } },
    },
    '404': text('No such page, a wrong secret, or the page was stopped'),
    '502': text('The program did not answer'),
    '503': text(
      'The registered process no longer listens on the port (the page is now stopped), or it could not be checked',
    ),
  },
}

/** Pages a program on this computer serves (service/mixing/pages/local, routes/mixing-page-local.ts). */
export const mixingPageLocalPaths = {
  '/api/mixing/pages/{id}/local/{secret}/{path}': {
    get: operation,
    post: operation,
    put: operation,
    patch: operation,
    delete: operation,
  },
}
