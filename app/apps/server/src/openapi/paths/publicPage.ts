const access = {
  type: 'object',
  properties: {
    songs: {
      type: ['object', 'null'],
      description:
        'Songs anyone may read: every song (`categoryIds` null) or the chosen categories; null: none',
      properties: {
        categoryIds: { type: ['array', 'null'], items: { type: 'integer' } },
      },
    },
    programIds: {
      type: 'array',
      items: { type: 'integer' },
      description: 'Programs anyone may read (their titles and items’ titles)',
    },
  },
}

const status = {
  description: 'What the Public user may see, and how the page stands',
  content: {
    'application/json': {
      schema: {
        type: 'object',
        properties: {
          data: {
            type: 'object',
            properties: {
              access,
              pageUrl: {
                type: ['string', 'null'],
                description: 'The church’s page; null until it is named',
              },
              connected: { type: 'boolean' },
              songCount: { type: ['integer', 'null'] },
              lastPublishedAt: { type: ['integer', 'null'] },
              lastError: { type: ['string', 'null'] },
            },
          },
        },
      },
    },
  },
}

/**
 * The church's "Public" user (PC only; 503 needs_church_pc in a browser):
 * what anyone sees on its page, `<web app>/<slug>`.
 */
export const publicPagePaths = {
  '/api/public-page': {
    get: {
      tags: ['Users'],
      summary: 'What the Public user may see',
      description:
        'The church page’s content choices (nothing by default) and its state. Needs users.view.',
      responses: { '200': status, '403': { description: 'No users.view' } },
    },
    put: {
      tags: ['Users'],
      summary: 'Choose what the Public user may see',
      description:
        'Saves the choices and publishes the church’s page: the public songs as a share of the church’s (created, changed, or deleted with its files), and the chosen programs’ titles. Taking something away takes it off the page at once. Needs users.edit.',
      requestBody: {
        required: true,
        content: { 'application/json': { schema: access } },
      },
      responses: {
        '200': status,
        '403': { description: 'No users.edit' },
        '502': { description: 'The sync service refused or failed' },
      },
    },
  },
}
