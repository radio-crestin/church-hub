/**
 * The OpenAPI paths and schemas of churches' profiles and public pages,
 * merged into the service's document (sync/openapi.ts).
 */
const error = (description: string) => ({
  description,
  content: {
    'application/json': { schema: { $ref: '#/components/schemas/Error' } },
  },
})

const json = (description: string, schema: Record<string, unknown>) => ({
  description,
  content: { 'application/json': { schema } },
})

export const churchProfileSchemas = {
  ChurchProfile: {
    type: 'object',
    properties: {
      name: { type: 'string', maxLength: 120 },
      city: { type: 'string', maxLength: 80 },
      country: { type: 'string', pattern: '^[A-Z]{2}$', description: 'ISO 3166-1 alpha-2' },
      slug: { type: 'string', pattern: '^[a-z0-9]+(?:-[a-z0-9]+)+$', maxLength: 60 },
      previousSlugs: {
        type: 'array',
        items: { type: 'string' },
        description: 'Old slugs that still lead to the church (at most 5)',
      },
      updatedAt: { type: 'integer', description: 'Unix milliseconds' },
    },
    required: ['name', 'city', 'country', 'slug', 'previousSlugs', 'updatedAt'],
  },
  PublicChurch: {
    type: 'object',
    description:
      'What a church’s public page shows. Never its id, read path, tokens, users or owner.',
    properties: {
      churchMatch: {
        type: 'string',
        description:
          'SHA-256 hex of `church-page:<churchId>`: a device of the church recognises its page',
      },
      name: { type: 'string' },
      city: { type: 'string' },
      country: { type: 'string' },
      slug: { type: 'string', description: 'The current slug (an old one asked for leads here too)' },
      sources: {
        type: 'array',
        description: 'The church’s song libraries it made public (read like any share)',
        items: {
          type: 'object',
          properties: {
            sourceId: { type: 'string' },
            name: { type: 'string' },
            manifestUrl: { type: 'string' },
          },
        },
      },
      programs: { type: 'array', items: { $ref: '#/components/schemas/PublicProgram' } },
      updatedAt: { type: 'integer' },
    },
    required: ['churchMatch', 'name', 'city', 'country', 'slug', 'sources', 'programs', 'updatedAt'],
  },
  PublicProgram: {
    type: 'object',
    properties: {
      title: { type: 'string', maxLength: 200 },
      date: { type: ['string', 'null'], pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
      items: {
        type: 'array',
        maxItems: 150,
        items: { type: 'object', properties: { title: { type: 'string', maxLength: 300 } } },
      },
    },
    required: ['title', 'date', 'items'],
  },
}

export const churchProfileOpenApiPaths = {
  '/sync/owner/churches/{churchId}/profile': {
    put: {
      summary: 'Name the church and choose its slug',
      description:
        'The owner sets the church’s name, city and country. Without `slug`, the church keeps its slug, or gets one derived from the name and city (diacritics dropped, a numbered or random suffix when taken). With `slug`, it gets that one when free: 409 slug_taken with a `suggestion` when another church has it. An old slug keeps leading to the church (the last five).',
      security: [{ ownerTicket: [] }],
      parameters: [{ name: 'churchId', in: 'path', required: true, schema: { type: 'string' } }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                name: { type: 'string', minLength: 1, maxLength: 120 },
                city: { type: 'string', minLength: 1, maxLength: 80 },
                country: { type: 'string', pattern: '^[A-Za-z]{2}$' },
                slug: { type: 'string' },
              },
              required: ['name', 'city', 'country'],
            },
          },
        },
      },
      responses: {
        '200': json('The church’s profile', { $ref: '#/components/schemas/ChurchProfile' }),
        '400': error('A missing or too long field (invalid_request), or a slug that is malformed (invalid_slug) or reserved (reserved_slug)'),
        '401': error('Missing, forged or expired owner ticket (owner_unauthorized)'),
        '403': error('The account does not own the church (not_owner)'),
        '404': error('No such church'),
        '409': {
          description: 'Another church has this slug (slug_taken); `suggestion` is a free one, or null',
          content: {
            'application/json': {
              schema: {
                allOf: [
                  { $ref: '#/components/schemas/Error' },
                  { type: 'object', properties: { suggestion: { type: ['string', 'null'] } } },
                ],
              },
            },
          },
        },
      },
    },
  },
  '/sync/churches/{churchId}/public-page': {
    put: {
      summary: 'Choose what the church’s public page shows',
      description:
        'Replaces the page’s content: the church’s own shared song libraries (`<churchId>-…` folders; another’s is 403) and its programs as plain titles. An empty body takes everything down at once. The church PC, or a device whose user has users.edit (choosing what anyone sees is choosing the church page’s content, in Settings › Users). 409 not_named until the owner named the church.',
      security: [{ deviceToken: [] }],
      parameters: [{ name: 'churchId', in: 'path', required: true, schema: { type: 'string' } }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                sources: {
                  type: 'array',
                  maxItems: 10,
                  items: {
                    type: 'object',
                    properties: { sourceId: { type: 'string' }, name: { type: 'string' } },
                    required: ['sourceId', 'name'],
                  },
                },
                programs: { type: 'array', maxItems: 10, items: { $ref: '#/components/schemas/PublicProgram' } },
              },
            },
          },
        },
      },
      responses: {
        '200': json('Saved', { type: 'object', properties: { slug: { type: 'string' }, updatedAt: { type: 'integer' } } }),
        '400': error('A malformed field (invalid_request)'),
        '401': error('Missing or revoked device token'),
        '403': error('The user lacks users.edit, or a library is not the church’s (forbidden)'),
        '409': error('The church has no name and address yet (not_named)'),
      },
    },
  },
  '/sync/public/churches/{slug}/libraries/{sourceId}': {
    get: {
      summary: 'One of a church’s shared libraries, for its page',
      description:
        'Where to read a library the church shared (`<web app>/<slug>/s/<sourceId>`): only one of that church’s, and published. Rate-limited per IP; no-store.',
      parameters: [
        { name: 'slug', in: 'path', required: true, schema: { type: 'string' } },
        { name: 'sourceId', in: 'path', required: true, schema: { type: 'string' } },
      ],
      responses: {
        '200': json('The library', {
          type: 'object',
          properties: { sourceId: { type: 'string' }, manifestUrl: { type: 'string' } },
        }),
        '404': error('No such church, or the library is not its, or not published'),
        '429': error('Too many requests (rate_limited)'),
      },
    },
  },
  '/sync/public/churches': {
    get: {
      summary: 'Find a church by its name or city',
      description:
        'Named churches whose page address (made of the name and city) holds every word of the query, at most 10, for someone looking for their church to ask to join. Only what their pages show; a query under 3 letters finds none. Rate-limited per IP; never cached.',
      parameters: [{ name: 'query', in: 'query', required: true, schema: { type: 'string', maxLength: 100 } }],
      responses: {
        '200': json('The churches found', {
          type: 'object',
          properties: {
            churches: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  city: { type: 'string' },
                  country: { type: 'string' },
                  slug: { type: 'string' },
                },
              },
            },
          },
        }),
        '429': error('Too many requests (rate_limited)'),
      },
    },
  },
  '/sync/public/churches/{slug}': {
    get: {
      summary: 'A church’s public page',
      description:
        'What the church made public, by its slug (an old slug too: compare `slug`). Anyone may read it; rate-limited per IP; never cached (no-store), so a change shows at once.',
      parameters: [{ name: 'slug', in: 'path', required: true, schema: { type: 'string' } }],
      responses: {
        '200': json('The public page', { $ref: '#/components/schemas/PublicChurch' }),
        '404': error('No church has this slug'),
        '429': error('Too many requests (rate_limited)'),
      },
    },
  },
}
