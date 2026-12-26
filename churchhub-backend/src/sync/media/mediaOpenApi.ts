/**
 * The OpenAPI paths of the church's uploaded media (gallery images and
 * videos), merged into the service's document (sync/openapi.ts).
 */
const error = (description: string) => ({
  description,
  content: {
    'application/json': { schema: { $ref: '#/components/schemas/Error' } },
  },
})

const churchId = { name: 'churchId', in: 'path', required: true, schema: { type: 'string' } }

const listedMedia = {
  type: 'object',
  required: ['id', 'hash', 'size', 'type'],
  properties: {
    id: { type: 'string', description: '<uuid>.<ext>; references use /api/media/backgrounds/<id>' },
    hash: { type: 'string', description: 'sha256, hex: readers GET <readUrl>/media/<hash>' },
    size: { type: 'integer' },
    type: { type: 'string' },
    createdAt: { type: 'integer', description: 'Unix seconds' },
    name: { type: 'string', description: 'The name it was uploaded with ("Botez 2026.jpg"); absent on older files' },
  },
}

const upload = {
  type: 'object',
  required: ['hash', 'url', 'headers'],
  properties: {
    hash: { type: 'string' },
    url: { type: 'string', description: 'Presigned PUT URL, valid 15 minutes' },
    headers: {
      type: 'object',
      additionalProperties: { type: 'string' },
      description: 'Send each with the PUT: they are signed (type, cache, attachment, sha256 checksum)',
    },
  },
}

export const mediaOpenApiPaths = {
  '/sync/churches/{churchId}/media/items': {
    post: {
      summary: 'Put a file in the church’s media',
      description:
        'Any device holding displays.edit (the church server holds all). The file goes to the church’s secret prefix as media/<sha256>, one object per content, listed by id in media/index.json. Already there: listed at once ({ media }). Otherwise: a presigned PUT of exactly that file ({ upload }), to a private place outside that prefix; after the PUT, call again with the same body, and the stored object is checked (length, type, first bytes), moved into the media and listed. Only the church server names its files (id); any other device gets a new id. Types: JPEG, PNG, WebP, GIF, MP4, WebM. Limits: 50 MiB per image, SYNC_MEDIA_MAX_FILE_BYTES per video (default 512 MiB), SYNC_MEDIA_MAX_BYTES per church (default 2 GiB, each content counted once).',
      security: [{ deviceToken: [] }],
      parameters: [churchId],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['hash', 'size', 'type'],
              properties: {
                hash: { type: 'string', pattern: '^[0-9a-f]{64}$' },
                size: { type: 'integer', minimum: 1 },
                type: {
                  type: 'string',
                  enum: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm'],
                },
                id: { type: 'string', description: 'The church server’s own id for the file (<uuid>.<ext>)' },
                name: {
                  type: 'string',
                  description:
                    'The file’s name on the device, listed with it when it is first listed: folders and control characters removed, at most 120 characters',
                },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Listed, or to upload first',
          content: {
            'application/json': {
              schema: {
                oneOf: [
                  { type: 'object', required: ['media'], properties: { media: listedMedia } },
                  { type: 'object', required: ['upload'], properties: { upload } },
                ],
              },
            },
          },
        },
        '400': error('An invalid body (code invalid_request)'),
        '401': error('No valid device token for this church (code unauthorized)'),
        '403': error('Without displays.edit (code forbidden)'),
        '409': error('The id holds another file, or the content is stored with another size or type (code media_conflict)'),
        '410': error('The id was deleted from the gallery (code media_deleted)'),
        '413': error('Over a file limit (code file_too_large, with maxBytes) or the church’s storage (code quota_exceeded, with usedBytes and quotaBytes)'),
        '415': error('Not a supported type, or the stored bytes are not that type (code unsupported_type)'),
      },
    },
  },
  '/sync/churches/{churchId}/media/items/{id}': {
    delete: {
      summary: 'Delete a file from the church’s media',
      description:
        'displays.edit. The id leaves media/index.json for its deleted list (devices delete their copies; the church server never lists it again); the object goes 7 days later unless another id shares it. Deleting again, or an unknown id, changes nothing.',
      security: [{ deviceToken: [] }],
      parameters: [churchId, { name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      responses: {
        '200': {
          description: 'Deleted',
          content: {
            'application/json': {
              schema: { type: 'object', properties: { deleted: { type: 'boolean' } } },
            },
          },
        },
        '401': error('No valid device token for this church (code unauthorized)'),
        '403': error('Without displays.edit (code forbidden)'),
      },
    },
  },
}
