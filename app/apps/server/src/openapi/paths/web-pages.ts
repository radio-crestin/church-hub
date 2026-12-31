const errorResponse = (description: string) => ({
  description,
  content: {
    'application/json': {
      schema: {
        type: 'object',
        properties: { error: { type: 'string' } },
      },
    },
  },
})

const dataResponse = (description: string, data: object) => ({
  description,
  content: {
    'application/json': { schema: { type: 'object', properties: { data } } },
  },
})

const SECURITY = [{ bearerAuth: [] }, { cookieAuth: [] }]
const DENIED = {
  '401': { $ref: '#/components/responses/Unauthorized' },
  '403': { $ref: '#/components/responses/Forbidden' },
}
const NOT_OPEN = { '404': errorResponse('The page isn’t open') }
const REFUSED = errorResponse(
  'An address that can’t be shown: `address` (not http or https), `own` (one of Church Hub’s pages, or a page on this computer) or, going there from an open page, `unreachable`',
)
const PAGE_ID = {
  name: 'id',
  in: 'path',
  required: true,
  schema: { type: 'string', format: 'uuid' },
}

/** What a screen asks as; its operator's own preview says nothing. */
const AS_SCREEN = {
  name: 'as',
  in: 'query',
  schema: { type: 'string', enum: ['screen'] },
}

/** An action on an open page, which answers with the page as it then is. */
const action = (summary: string, description: string, body?: object) => ({
  post: {
    tags: ['Web Pages'],
    summary,
    description,
    security: SECURITY,
    parameters: [PAGE_ID],
    ...(body && {
      requestBody: {
        required: true,
        content: {
          'application/json': { schema: { type: 'object', properties: body } },
        },
      },
    }),
    responses: {
      '200': dataResponse('The page now', {
        $ref: '#/components/schemas/WebPage',
      }),
      ...DENIED,
      ...NOT_OPEN,
    },
  },
})

const socket = (
  summary: string,
  description: string,
  responses: object = {},
  parameters: object[] = [PAGE_ID],
) => ({
  get: {
    tags: ['Web Pages'],
    summary,
    description,
    security: SECURITY,
    parameters,
    responses: {
      '101': { description: 'Switching to the WebSocket protocol' },
      '400': errorResponse('Not a WebSocket upgrade'),
      ...DENIED,
      ...responses,
    },
  },
})

const TOKEN = (description: string) => ({
  name: 'token',
  in: 'query',
  required: true,
  schema: { type: 'string' },
  description,
})

export const webPagePaths = {
  '/api/web-pages': {
    get: {
      tags: ['Web Pages'],
      summary: 'The open web pages, and the ones used before',
      description:
        '`isAvailable` is false where Church Hub runs without its desktop app, which holds the pages open.',
      security: SECURITY,
      responses: {
        '200': dataResponse('The pages', {
          type: 'object',
          properties: {
            isAvailable: { type: 'boolean' },
            pages: {
              type: 'array',
              items: { $ref: '#/components/schemas/WebPage' },
            },
            used: {
              type: 'array',
              items: { $ref: '#/components/schemas/UsedWebPage' },
            },
          },
        }),
        ...DENIED,
      },
    },
  },
  '/api/web-pages/used': {
    delete: {
      tags: ['Web Pages'],
      summary: 'Forget a page used before',
      security: SECURITY,
      parameters: [
        {
          name: 'url',
          in: 'query',
          required: true,
          schema: { type: 'string', format: 'uri' },
        },
      ],
      responses: {
        '200': dataResponse('The pages still remembered', {
          type: 'array',
          items: { $ref: '#/components/schemas/UsedWebPage' },
        }),
        ...DENIED,
      },
    },
  },
  '/api/web-pages/open': {
    post: {
      tags: ['Web Pages'],
      summary: 'Open a web page for the operator alone',
      description:
        'Opens the page in the desktop app, under what the screens show: nothing changes on them. An item’s page that is open already goes on as it was. At most three stay open; the one used longest ago closes for a new one, never the one on the screens.',
      security: SECURITY,
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                address: { type: 'string', example: 'example.org' },
                title: { type: 'string' },
                itemId: {
                  type: 'integer',
                  description:
                    'The presentation item it is opened from, with `scheduleId`',
                },
                scheduleId: {
                  type: 'integer',
                  description:
                    'The presentation that runs the item: shown, the page is its step',
                },
              },
              required: ['address'],
            },
          },
        },
      },
      responses: {
        '200': dataResponse('The page, still loading', {
          $ref: '#/components/schemas/WebPage',
        }),
        '400': errorResponse('No address'),
        ...DENIED,
        '409': errorResponse('`no_app`: no desktop app to open it in'),
        '422': REFUSED,
      },
    },
  },
  '/api/web-pages/quick': {
    post: {
      tags: ['Web Pages'],
      summary: 'Open the control room’s own page',
      description:
        'For no presentation: the one left open goes on as it was; else, or while the screens show that one, a new page opens at Google. Nothing changes on the screens. It is never closed to make room for another page.',
      security: SECURITY,
      responses: {
        '200': dataResponse('The page', {
          $ref: '#/components/schemas/WebPage',
        }),
        ...DENIED,
        '409': errorResponse('`no_app`: no desktop app to open it in'),
      },
    },
  },
  '/api/web-pages/{id}/show': action(
    'Show the page on the screens',
    'A page still loading goes on them as soon as it is ready, unless something else is shown meanwhile.',
  ),
  '/api/web-pages/{id}/close': {
    post: {
      tags: ['Web Pages'],
      summary: 'Close the page',
      description: 'Takes it off the screens too, if they show it.',
      security: SECURITY,
      parameters: [PAGE_ID],
      responses: {
        '200': dataResponse('Closed', { type: 'object', nullable: true }),
        ...DENIED,
        ...NOT_OPEN,
      },
    },
  },
  '/api/web-pages/{id}/back': action('Go one page back', 'As a browser does.'),
  '/api/web-pages/{id}/reload': action(
    'Load the page again',
    'As a browser does.',
  ),
  '/api/web-pages/{id}/navigate': (() => {
    const path = action(
      'Go to another address, or search for words',
      'As in a browser’s address bar: what is no address is searched on Google. The page stays the same one: on the screens, they follow it. Where the address doesn’t answer (`unreachable`), it stays where it was; asked to go elsewhere meanwhile, it goes only there.',
      { address: { type: 'string', example: 'example.org' } },
    )
    return {
      post: {
        ...path.post,
        responses: { ...path.post.responses, '422': REFUSED },
      },
    }
  })(),
  '/api/web-pages/{id}/zoom': action(
    'Make the page larger or smaller',
    'As a browser’s zoom, on every screen.',
    { percent: { type: 'integer', example: 125 } },
  ),
  '/api/web-pages/{id}/section': (() => {
    const path = action(
      'Choose the part of the page the screens show',
      'They show only that, as large as it fits, black around it, and get no picture of what is beside it; the preview keeps the whole page. It stays in its place as the page scrolls or goes elsewhere, until the page is closed. `null` shows the whole page again. It puts nothing on the screens by itself.',
      {
        section: {
          allOf: [{ $ref: '#/components/schemas/WebPageSection' }],
          nullable: true,
        },
      },
    )
    return {
      post: {
        ...path.post,
        responses: {
          ...path.post.responses,
          '400': errorResponse('Not a part of the page: `section`'),
        },
      },
    }
  })(),
  '/api/web-pages/{id}/mute': action(
    'Turn the page’s sound off or on',
    'Off the screens a page is always silent.',
    { muted: { type: 'boolean' } },
  ),
  '/api/web-pages/{id}/volume': action(
    'Make the page’s sound louder or quieter',
    'From 0 to 100 percent of its own loudness, kept wherever the page goes. It turns the sound on, were it off; off the screens a page is silent all the same.',
    { percent: { type: 'integer', example: 60 } },
  ),
  '/api/web-pages/{id}/input': socket(
    'Click, scroll and type in the page',
    'WebSocket the preview sends what a person does on, one JSON message each; x and y are parts of the page (0 to 1): {"kind":"move","x","y"}, {"kind":"down"|"up","x","y","clicks"}, {"kind":"wheel","x","y","dx","dy"}, {"kind":"text","text"}, {"kind":"key","key","shift","command"}. Anything else is dropped.',
    NOT_OPEN,
  ),
  '/api/web-pages/{id}/stream': socket(
    'Watch the page as H.264 (WebCodecs)',
    'The page’s live picture, in the same messages as /api/screen-share/stream, `jpeg` and `h264` in its address too. Off the screens only the control room may watch it; a screen’s stream closes as the page leaves them. Whoever may not work it, and every screen (`as=screen`), gets only the section chosen for the screens, where there is one; a screen’s stream closes as that is first chosen or cleared, to be opened again.',
    NOT_OPEN,
    [PAGE_ID, AS_SCREEN],
  ),
  '/api/web-pages/{id}/stream.mjpg': {
    get: {
      tags: ['Web Pages'],
      summary: 'Watch the page as an MJPEG stream',
      description:
        'For browsers without WebCodecs and for pages the desktop app sends as pictures (Linux). Who may watch: as /api/web-pages/{id}/stream.',
      security: SECURITY,
      parameters: [PAGE_ID, AS_SCREEN],
      responses: {
        '200': {
          description: 'The live stream',
          content: {
            'multipart/x-mixed-replace': {
              schema: { type: 'string', format: 'binary' },
            },
          },
        },
        ...DENIED,
        ...NOT_OPEN,
      },
    },
  },
  '/api/web-pages/{id}/ingest': socket(
    'Send the page’s picture (the desktop app)',
    'WebSocket the desktop app sends the page’s picture on, in the same messages as /api/screen-share/ingest.',
    NOT_OPEN,
    [PAGE_ID, TOKEN('The page’s own token, given to the desktop app')],
  ),
  '/api/web-pages/shell': socket(
    'The desktop app’s link',
    'WebSocket over which this server tells the desktop app which pages to open, show and close, and hears how they are. From this computer only, with the token the app started the server with.',
    {},
    [TOKEN('The token the desktop app started this server with')],
  ),
}
