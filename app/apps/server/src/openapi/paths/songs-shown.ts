/** The history of the songs shown on the screens. */
export const songsShownPaths = {
  '/api/songs-shown': {
    get: {
      tags: ['Songs'],
      summary: 'The songs shown on the screens, newest first',
      description:
        'A page of 50 songs shown, each with the time it went on the screens. A song shown again within 3 hours, with no other song in between, is the same showing. Needs `songs.view`.',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      parameters: [
        {
          name: 'search',
          in: 'query',
          description: 'Part of a title, with or without diacritics',
          schema: { type: 'string' },
        },
        {
          name: 'after',
          in: 'query',
          description: "The previous page's `next`",
          schema: { type: 'string' },
        },
      ],
      responses: {
        '200': {
          description: 'The page',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['data'],
                properties: {
                  data: { $ref: '#/components/schemas/SongsShownPage' },
                },
              },
            },
          },
        },
        '401': { $ref: '#/components/responses/Unauthorized' },
        '403': { $ref: '#/components/responses/Forbidden' },
      },
    },
    delete: {
      tags: ['Songs'],
      summary: 'Empty the history of songs shown',
      description:
        'Deletes every entry; the songs and their counts stay. Nothing else ever empties it. Needs `control_room.control`.',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      responses: {
        '200': {
          description: 'It is empty',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { success: { type: 'boolean' } },
              },
            },
          },
        },
        '401': { $ref: '#/components/responses/Unauthorized' },
        '403': { $ref: '#/components/responses/Forbidden' },
      },
    },
  },
}
