/**
 * The OpenAPI paths of a shared screen's gallery files, read through the
 * relay, merged into the service's document (sync/openapi.ts).
 */
/** A shared screen's channel id: the part of its link the relay sees (constants.ts). */
const channel = {
  name: 'channel',
  in: 'path',
  required: true,
  description:
    'v2 + the first 22 base64url characters of SHA-256(publish key) (the short links), or v1 + all 43 (links made before them)',
  schema: { type: 'string', pattern: '^(?:v1[A-Za-z0-9_-]{43}|v2[A-Za-z0-9_-]{22})$' },
}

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
        'The church PC, with the channel’s publish key (Authorization: Bearer). Body { key, expiresAt }: the church’s bucket object, churches/<id>-<secret>/media/<hash>, of the hash in the path, and when the link stops working (epoch ms, null for never). Viewers then read it through GET here, never the bucket itself, so the church’s secret path never reaches them. Kept until the link expires (the earlier of `expiresAt` and the channel’s snapshot’s), at most 24 hours after the last write.',
      parameters: [
        channel,
        { name: 'hash', in: 'path', required: true, schema: { type: 'string', pattern: '^[0-9a-f]{64}$' } },
      ],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['key'],
              properties: {
                key: { type: 'string' },
                expiresAt: { type: ['number', 'null'], description: 'When the link stops working, epoch ms' },
              },
            },
          },
        },
      },
      responses: {
        '204': { description: 'Named' },
        '400': error('Not a gallery file of this hash'),
        '401': error('Not the channel’s publish key'),
        '410': error('The link has expired'),
      },
    },
    get: {
      summary: 'A gallery file a shared screen shows (a viewer)',
      description:
        'Read from the church’s bucket and passed on: Range and conditional requests, the stored type (or bytes, as an attachment), nosniff, a sandbox CSP and `Cache-Control: private, no-store` (no shared cache keeps it past a revoke or an expiry). Only files the channel’s PC named, checked on every request: 410 once the link is revoked or expired, or when the relay holds no snapshot of the channel.',
      parameters: [
        channel,
        { name: 'hash', in: 'path', required: true, schema: { type: 'string' } },
        { name: 'Range', in: 'header', required: false, schema: { type: 'string' } },
      ],
      responses: {
        '200': { description: 'The file' },
        '206': { description: 'The range asked for' },
        '404': error('No such channel or file'),
        '410': error('The shared screen was revoked or expired, or has no snapshot'),
      },
    },
  },
}
