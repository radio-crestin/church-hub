/** OpenAPI paths of GET /cdn/<key> (src/routes/cdn.ts), in the sync spec. */
export const cdnOpenApiPaths = {
  '/cdn/{key}': {
    get: {
      summary: 'A public bucket object, for a CDN to cache (Node only)',
      description:
        'The bucket’s public objects (churches/<churchId>-<pathSecret>/…, libraries/…), read anonymously, on this service’s host; S3_PUBLIC_URL may point here, so read URLs name it. Cache-Control by kind: segments, snapshots, media and library shards `public, max-age=31536000, s-maxage=86400, immutable` (a day at the edge, so a church’s rotated or deleted path leaves the CDN within a day); head.json and media/index.json `public, max-age=0, s-maxage=5, must-revalidate`; the library catalog, featured list and manifests `public, max-age=60`; anything else and every error `no-store`. Range, If-None-Match and If-Modified-Since pass through (206, 304, 416). Types other than JSON, gzip and the media types are served as application/octet-stream, under a sandboxing Content-Security-Policy. HEAD answers the same headers. Also at /api/cdn/{key} on a prefixed base.',
      parameters: [
        {
          name: 'key',
          in: 'path',
          required: true,
          description: 'The object key under churches/ or libraries/ (slashes kept).',
          schema: { type: 'string' },
        },
        { name: 'Range', in: 'header', required: false, schema: { type: 'string' } },
        { name: 'If-None-Match', in: 'header', required: false, schema: { type: 'string' } },
      ],
      responses: {
        '200': { description: 'The object' },
        '206': { description: 'The range asked for' },
        '304': { description: 'Unchanged since the ETag sent' },
        '404': { description: 'No such public object (private keys too)' },
        '416': { description: 'The range is past the end' },
        '502': { description: 'The bucket failed' },
      },
    },
  },
  '/cdn/releases/{path}': {
    get: {
      summary: 'The app’s installers, updates, notes and song files (Church Hub’s own hub only)',
      description:
        'What Church Hub publishes, from the hub’s own copies of its GitHub releases. `latest.json`: the version offered to everyone, as the in-app updater reads it. `index.json`: the versions, newest first, with their files (name, size). `notes.json`: the versions’ release notes. `latest/<name>`, `v<version>/<name>` and `song-sources/<name>`: a fixed address, redirected (302) to the file it stands for now. `files/<sha256>/<name>`: the file, `public, max-age=31536000, immutable`, with ranges; the rest `public, max-age=0, s-maxage=5, must-revalidate`, the lists with an ETag. A version, or a day’s songs, appears only once all its files are stored and match their SHA-256. No request makes the hub fetch anything. Also at /api/cdn/releases/{path} on a prefixed base.',
      parameters: [
        {
          name: 'path',
          in: 'path',
          required: true,
          description: 'One of the addresses above (slashes kept).',
          schema: { type: 'string' },
        },
        { name: 'Range', in: 'header', required: false, schema: { type: 'string' } },
        { name: 'If-None-Match', in: 'header', required: false, schema: { type: 'string' } },
      ],
      responses: {
        '200': { description: 'The list or the file' },
        '206': { description: 'The range asked for' },
        '302': { description: 'Where the file is now' },
        '304': { description: 'Unchanged since the ETag sent' },
        '404': { description: 'Nothing published there, or a backend that keeps no releases' },
        '416': { description: 'The range is past the end' },
        '502': { description: 'The bucket failed' },
      },
    },
  },
}
