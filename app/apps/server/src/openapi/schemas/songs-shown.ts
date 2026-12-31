export const songsShownSchemas = {
  SongShown: {
    type: 'object',
    required: ['id', 'songId', 'title', 'shownAt'],
    properties: {
      id: { type: 'integer' },
      songId: {
        type: 'integer',
        nullable: true,
        description: 'Null once the song is no longer in the library',
      },
      title: { type: 'string' },
      shownAt: { type: 'integer', description: 'Epoch milliseconds' },
    },
  },
  SongsShownPage: {
    type: 'object',
    required: ['items', 'total', 'next'],
    properties: {
      items: {
        type: 'array',
        items: { $ref: '#/components/schemas/SongShown' },
      },
      total: {
        type: 'integer',
        description: 'How many match the search, on every page',
      },
      next: {
        type: 'string',
        nullable: true,
        description: 'Send it as `after` for the next page; null on the last',
      },
    },
  },
}
