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
      updatedAt: { type: 'integer' },
    },
    required: ['churchMatch', 'name', 'city', 'country', 'slug', 'updatedAt'],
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
