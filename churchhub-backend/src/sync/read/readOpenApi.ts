const param = (name: string, description: string) => ({
  name,
  in: 'path',
  required: true,
  description,
  schema: { type: 'string' },
})

const address = [
  param('churchId', 'The church'),
  param('deviceId', 'The device the address was made for'),
  param('signature', 'Made by the service with SYNC_SECRET: the address is the permission to read'),
]

const gone = {
  '404': {
    description:
      'No such address or file, or its device was revoked, its user removed or deactivated, or their rights don’t open it. The device asks GET …/path with its token, which says which (401: no longer the church’s).',
  },
}

/** OpenAPI paths of a device's own read address (routes/deviceRead.ts). */
export const readOpenApiPaths = {
  '/sync/read/{churchId}/{deviceId}/{signature}/head.json': {
    get: {
      summary: 'What a device may read of its church now',
      description:
        'The `readUrl` every device but the church PC gets. The same files as the PC reads from the bucket (head.json, then the snapshot and segments it lists), cut to the rights the device’s user has at this moment: songs, categories, tags, their bookmarks and chords with `songs.view`; Bible bookmarks with `bible.view`; programs with `programs.view`; playlists with `music.use`; every account and role with a users permission (else the user’s own, and only the names of the others). It starts at the last change of those rights, so a device whose rights changed reads the snapshot again; `view` names what it may read, and a device that finds another one than last time drops what the snapshot doesn’t hold. From any origin; ETag, 304.',
      parameters: address,
      responses: {
        '200': {
          description: 'The head, with `view`',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  schemaVersion: { const: 1 },
                  seq: { type: 'integer' },
                  snapshot: { type: ['object', 'null'] },
                  segments: { type: 'array', items: { type: 'object' } },
                  history: { type: 'array', items: { type: 'object' } },
                  view: { type: 'string', examples: ['all', 'bible programs songs'] },
                },
              },
            },
          },
        },
        '304': { description: 'Unchanged since the ETag sent' },
        ...gone,
      },
    },
  },
  '/sync/read/{churchId}/{deviceId}/{signature}/{file}': {
    get: {
      summary: 'A snapshot or segment, cut to the device’s rights',
      description: 'A `key` from its head.json (`snap/…` or `log/…`), gzipped JSON, `no-store`.',
      parameters: [...address, param('file', 'The key, slashes kept')],
      responses: {
        '200': { description: 'The file', content: { 'application/gzip': {} } },
        ...gone,
      },
    },
  },
  '/sync/read/{churchId}/{deviceId}/{signature}/media/{hash}': {
    get: {
      summary: 'A picture or video the device’s pages show',
      description:
        'With `songs.view`, `programs.view`, `displays.view` or `control_room.view`; ranges pass through (206). `media/index.json` lists them by id, with the files’ names only for `displays.view`.',
      parameters: [...address, param('hash', 'The file’s sha256, from media/index.json')],
      responses: { '200': { description: 'The file' }, ...gone },
    },
  },
}
