/**
 * The OpenAPI paths of a shared screen's gallery files, read through the
 * relay, merged into the service's document (sync/openapi.ts).
 */
const error = (description: string) => ({
  description,
  content: {
    'application/json': { schema: { $ref: '#/components/schemas/Error' } },
  },
})

export const sharedScreenMediaOpenApiPaths = {
  '/shared-screens/{channel}/media/{hash}': {
    put: {
      summary: 'Name a gallery file a shared screen shows',
      description:
        'The church PC, with the channel’s publish key (Authorization: Bearer). Body { key }: the church’s bucket object, churches/<id>-<secret>/media/<hash>, of the hash in the path. Viewers then read it through GET here, never the bucket itself, so the church’s secret path never reaches them. Kept as long as the channel’s state (24 hours after the last write).',
      parameters: [
        { name: 'channel', in: 'path', required: true, schema: { type: 'string' } },
        { name: 'hash', in: 'path', required: true, schema: { type: 'string', pattern: '^[0-9a-f]{64}$' } },
      ],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: { type: 'object', required: ['key'], properties: { key: { type: 'string' } } },
          },
        },
      },
      responses: {
        '204': { description: 'Named' },
        '400': error('Not a gallery file of this hash'),
        '401': error('Not the channel’s publish key'),
      },
    },
    get: {
      summary: 'A gallery file a shared screen shows (a viewer)',
      description:
        'Read from the church’s bucket and passed on: Range and conditional requests, the stored type (or bytes, as an attachment), nosniff, a sandbox CSP and `Cache-Control: private, no-store` (no shared cache keeps it past a revoke or an expiry). Only files the channel’s PC named, checked on every request while the channel shows anything.',
      parameters: [
        { name: 'channel', in: 'path', required: true, schema: { type: 'string' } },
        { name: 'hash', in: 'path', required: true, schema: { type: 'string' } },
        { name: 'Range', in: 'header', required: false, schema: { type: 'string' } },
      ],
      responses: {
        '200': { description: 'The file' },
        '206': { description: 'The range asked for' },
        '404': error('No such channel or file'),
        '410': error('The shared screen was revoked or expired'),
      },
    },
  },
}
