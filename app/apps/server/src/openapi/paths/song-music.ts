/**
 * The music of songs: which song each library file plays, when each of its
 * slides starts, and the player's song on the screens.
 */
const security = [{ bearerAuth: [] }, { cookieAuth: [] }]
const tags = ['Music']

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` })
const answer = (description: string, schema: object) => ({
  description,
  content: {
    'application/json': {
      schema: { type: 'object', properties: { data: schema } },
    },
  },
})
const jsonBody = (schema: object) => ({
  required: true,
  content: { 'application/json': { schema } },
})
const idParameter = (name: string, description: string) => ({
  name,
  in: 'path',
  required: true,
  description,
  schema: { type: 'integer' },
})
const authErrors = {
  '401': { $ref: '#/components/responses/Unauthorized' },
  '403': { $ref: '#/components/responses/Forbidden' },
}
const badRequest = { $ref: '#/components/responses/BadRequest' }
const notFound = { $ref: '#/components/responses/NotFound' }
const fileId = idParameter('id', 'Music file id')
const timing = {
  type: 'object',
  properties: {
    slides: {
      type: 'array',
      description: "The song's slides as projected, choruses expanded",
      items: {
        type: 'object',
        properties: {
          label: { type: ['string', 'null'], example: 'V1' },
          text: { type: 'string' },
        },
      },
    },
    timing: { oneOf: [ref('MusicTiming'), { type: 'null' }] },
  },
}

export const songMusicPaths = {
  '/api/music/song-suggestions': {
    get: {
      tags,
      summary: 'The song each unlinked file may play',
      description:
        'By the number its name starts with (`001cart.mid` in a folder that numbers its files as a songbook does), else by its title. Nothing suggested reaches the screens until it is linked. Needs `music.use`.',
      security,
      responses: {
        '200': answer('Suggestions', {
          type: 'array',
          items: ref('SongSuggestion'),
        }),
        ...authErrors,
      },
    },
  },
  '/api/music/song-links': {
    post: {
      tags,
      summary: 'Link music files to the songs they play',
      description:
        'One or many. A file plays one song: linking it to another replaces the link; a song may have several files. Needs `music.use`.',
      security,
      requestBody: jsonBody({
        type: 'object',
        required: ['links'],
        properties: {
          links: {
            type: 'array',
            items: {
              type: 'object',
              required: ['fileId', 'songId'],
              properties: {
                fileId: { type: 'integer' },
                songId: { type: 'integer' },
              },
            },
          },
        },
      }),
      responses: {
        '200': answer('Linked', {
          type: 'object',
          properties: { linked: { type: 'integer' } },
        }),
        '400': badRequest,
        ...authErrors,
        '404': notFound,
      },
    },
  },
  '/api/music/files/{id}/songs/{songId}': {
    delete: {
      tags,
      summary: "Say that a file doesn't play a song",
      description:
        "Removes the link, or refuses the suggestion; that song isn't suggested for the file again. Needs `music.use`.",
      security,
      parameters: [fileId, idParameter('songId', 'Song id')],
      responses: {
        '200': answer('Removed', {
          type: 'object',
          properties: { removed: { type: 'boolean' } },
        }),
        ...authErrors,
        '404': notFound,
      },
    },
  },
  '/api/songs/{id}/music': {
    get: {
      tags,
      summary: "A song's music files",
      description:
        'The linked files with their verse times, then the suggested ones (`suggestedBy`). Needs `music.use`.',
      security,
      parameters: [idParameter('id', 'Song id')],
      responses: {
        '200': answer('Files', { type: 'array', items: ref('SongMusicFile') }),
        ...authErrors,
      },
    },
  },
  '/api/music/files/{id}/timing': {
    get: {
      tags,
      summary: "When each slide of a file's song starts",
      description:
        'Set by ear, else found in the MIDI file’s notes, else split evenly. Needs `music.use`.',
      security,
      parameters: [
        fileId,
        {
          name: 'repeats',
          in: 'query',
          required: false,
          description:
            'Finds the times for the tune played this many times, without saving them',
          schema: { type: 'integer', minimum: 1, maximum: 20 },
        },
      ],
      responses: {
        '200': answer('The slides and their times', timing),
        ...authErrors,
        '404': notFound,
      },
    },
    put: {
      tags,
      summary: "Set when each slide of a file's song starts",
      description:
        '`verseTimes: null` goes back to the times found in the notes, with `repeats` alone for a tune played that often. Needs `music.use`.',
      security,
      parameters: [fileId],
      requestBody: jsonBody({
        type: 'object',
        properties: {
          verseTimes: {
            type: ['array', 'null'],
            description: 'One rising second per slide; needs `repeats`',
            items: { type: 'number' },
          },
          repeats: { type: ['integer', 'null'], minimum: 1, maximum: 20 },
        },
      }),
      responses: {
        '200': answer('The slides and their times', timing),
        '400': badRequest,
        ...authErrors,
        '404': notFound,
      },
    },
  },
  '/api/music/files/{id}/timing/play': {
    post: {
      tags,
      summary: 'Play a file to set its verse times',
      description:
        "Through the music player, in place of the queue's track. Needs `music.use`.",
      security,
      parameters: [fileId],
      requestBody: jsonBody({
        type: 'object',
        required: ['repeats'],
        properties: {
          repeats: { type: 'integer', minimum: 1, maximum: 20 },
          fromSeconds: { type: 'number', default: 0 },
        },
      }),
      responses: {
        '200': answer('Playing; not audible without an audio server', {
          type: 'object',
          properties: {
            audible: { type: 'boolean' },
            stopped: {
              type: 'boolean',
              description: 'Stopped before its audio was ready: never played',
            },
          },
        }),
        '400': badRequest,
        ...authErrors,
        '404': notFound,
      },
    },
  },
  '/api/music/files/{id}/timing/stop': {
    post: {
      tags,
      summary: 'Stop the file played to set its verse times',
      description: 'Needs `music.use`.',
      security,
      parameters: [fileId],
      responses: {
        '200': answer('Stopped', {
          type: 'object',
          properties: { stopped: { type: 'boolean' } },
        }),
        ...authErrors,
        '404': notFound,
      },
    },
  },
  '/api/music/song-show': {
    get: {
      tags,
      summary: "Whether the player's song is on the screens",
      description:
        'The `song_show` WebSocket message sends it on each change. Needs `music.use`.',
      security,
      responses: { '200': answer('State', ref('SongShow')), ...authErrors },
    },
  },
  '/api/music/song-show/show': {
    post: {
      tags,
      summary: "Show the player's song, its slides following the music",
      description:
        'It goes on with the next tracks’ songs, until it is stopped or something else is put on the screens. A slide changed by hand stays until this is called again or the next song starts. Requires `control_room.control`.',
      security,
      responses: {
        '200': answer('State', ref('SongShow')),
        ...authErrors,
        '409': { description: 'No song is linked to what plays' },
      },
    },
  },
  '/api/music/song-show/stop': {
    post: {
      tags,
      summary: "Take the player's song off the screens",
      description: 'The music goes on. Requires `control_room.control`.',
      security,
      responses: { '200': answer('State', ref('SongShow')), ...authErrors },
    },
  },
}
