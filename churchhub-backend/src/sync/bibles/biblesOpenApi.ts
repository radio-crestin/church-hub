/**
 * The OpenAPI paths of the church's Bible translations, merged into the
 * service's document (sync/openapi.ts).
 */
const error = (description: string) => ({
  description,
  content: {
    'application/json': { schema: { $ref: '#/components/schemas/Error' } },
  },
})

const param = (name: string, description: string) => ({
  name,
  in: 'path',
  required: true,
  description,
  schema: { type: 'string' },
})

const churchId = param('churchId', 'The church')
const readAddress = [
  churchId,
  param('deviceId', 'The device'),
  param('signature', 'The end of its read address'),
]

const bible = {
  type: 'object',
  required: ['id', 'name', 'abbreviation', 'language', 'hash', 'size'],
  properties: {
    id: { type: 'integer', minimum: 1, description: 'Its row on the church server, kept on every device' },
    name: { type: 'string', maxLength: 200 },
    abbreviation: { type: 'string', maxLength: 200 },
    language: { type: 'string', maxLength: 200 },
    hash: { type: 'string', pattern: '^[0-9a-f]{64}$', description: 'sha256 of the gzipped file' },
    size: { type: 'integer', minimum: 1, description: 'The gzipped file’s bytes, 8 MiB at most' },
  },
}

const bibles = { type: 'array', maxItems: 60, items: bible }

const refusals = {
  '401': error('No valid device token for this church (code unauthorized)'),
  '403': error('Not the church server (code forbidden)'),
}

export const biblesOpenApiPaths = {
  '/sync/churches/{churchId}/bibles': {
    post: {
      summary: 'List the church’s Bible translations',
      description:
        'The church server only: every translation it holds, for its other devices to read. Those whose file is here are listed in bibles/index.json; `missing` names the files to PUT, then call again. The files of translations no longer sent are deleted.',
      security: [{ deviceToken: [] }],
      parameters: [churchId],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: { type: 'object', required: ['bibles'], properties: { bibles } },
          },
        },
      },
      responses: {
        '200': {
          description: 'Listed, but for the missing files',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['missing'],
                properties: { missing: { type: 'array', items: { type: 'string' } } },
              },
            },
          },
        },
        '400': error('Not a list of translations (code invalid_request)'),
        ...refusals,
      },
    },
  },
  '/sync/churches/{churchId}/bibles/{hash}': {
    put: {
      summary: 'Store one translation’s file',
      description:
        'The church server only: gzipped JSON of the translation, its books and verses, under the sha256 of these bytes. Listed by the next POST.',
      security: [{ deviceToken: [] }],
      parameters: [churchId, param('hash', 'sha256 of the body, hex')],
      requestBody: { required: true, content: { 'application/gzip': {} } },
      responses: {
        '204': { description: 'Stored' },
        '400': error('The body is not the file its hash names (code invalid_request)'),
        '413': error('Over 8 MiB (code too_large)'),
        ...refusals,
      },
    },
  },
  '/sync/read/{churchId}/{deviceId}/{signature}/bibles/index.json': {
    get: {
      summary: 'The church’s Bible translations',
      description: 'With `bible.view`; `version` 1. Each file is at `bibles/<hash>`.',
      parameters: readAddress,
      responses: {
        '200': {
          description: 'The list',
          content: {
            'application/json': {
              schema: { type: 'object', properties: { version: { type: 'integer' }, bibles } },
            },
          },
        },
        '304': { description: 'Unchanged since the ETag sent' },
        '403': { description: 'The device’s user may not open the Bible' },
        '404': { description: 'Nothing for this device: revoked, or a made-up address' },
      },
    },
  },
  '/sync/read/{churchId}/{deviceId}/{signature}/bibles/{hash}': {
    get: {
      summary: 'One Bible translation',
      description: 'With `bible.view`: gzipped JSON, the translation with its books and verses.',
      parameters: [...readAddress, param('hash', 'From bibles/index.json')],
      responses: {
        '200': { description: 'The file', content: { 'application/gzip': {} } },
        '404': { description: 'Nothing for this device, or no such file' },
      },
    },
  },
}
