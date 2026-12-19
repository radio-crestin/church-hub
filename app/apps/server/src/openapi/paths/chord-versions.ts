/**
 * Chord versions: each user's own chords for a song, several per song, and
 * the one each user last picked. The song's own chords stay its default; the
 * presenter's pick is what the projector, stage and livestream show.
 */
const idParameter = (description: string) => ({
  name: 'id',
  in: 'path',
  required: true,
  description,
  schema: { type: 'integer' },
})

const security = [{ bearerAuth: [] }, { cookieAuth: [] }]

const errors = {
  '401': { $ref: '#/components/responses/Unauthorized' },
  '403': { $ref: '#/components/responses/Forbidden' },
  '404': { $ref: '#/components/responses/NotFound' },
}

const dataOf = (schema: object, description: string) => ({
  description,
  content: {
    'application/json': {
      schema: { type: 'object', properties: { data: schema } },
    },
  },
})

const versionBody = (required: string[]) => ({
  required: true,
  content: {
    'application/json': {
      schema: {
        type: 'object',
        required,
        properties: {
          name: { type: 'string', maxLength: 80, example: 'Capo 2' },
          chordsBySlideId: {
            type: 'object',
            description:
              "Chords for some of the song's slides, by slide id; the others keep theirs",
            additionalProperties: {
              type: 'array',
              nullable: true,
              items: { $ref: '#/components/schemas/ChordMapping' },
            },
          },
        },
      },
    },
  },
})

const version = { $ref: '#/components/schemas/ChordVersion' }

export const chordVersionPaths = {
  '/api/songs/{id}/chord-versions': {
    get: {
      tags: ['Chord Versions'],
      summary: "List a song's chord versions and the caller's pick",
      description: 'Requires `songs.view`.',
      security,
      parameters: [idParameter('The song')],
      responses: {
        '200': dataOf(
          { $ref: '#/components/schemas/SongChordVersions' },
          'The versions, oldest first',
        ),
        ...errors,
      },
    },
    post: {
      tags: ['Chord Versions'],
      summary: 'Create a chord version of your own',
      description:
        "Starts from the song's default chords, with `chordsBySlideId` laid over them, and becomes the caller's pick. Requires `songs.view` and a signed-in user.",
      security,
      parameters: [idParameter('The song')],
      requestBody: versionBody(['name']),
      responses: {
        '201': dataOf(version, 'The new version'),
        '400': { $ref: '#/components/responses/BadRequest' },
        ...errors,
      },
    },
  },
  '/api/songs/{id}/chord-choice': {
    put: {
      tags: ['Chord Versions'],
      summary: 'Pick the chord version you see for a song',
      description:
        'Remembered per user. When the caller presented the song, the screens follow. Requires `songs.view` and a signed-in user.',
      security,
      parameters: [idParameter('The song')],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['chordVersionId'],
              properties: {
                chordVersionId: {
                  type: 'integer',
                  nullable: true,
                  description: "null: the song's default chords",
                },
              },
            },
          },
        },
      },
      responses: {
        '200': dataOf(
          {
            type: 'object',
            properties: {
              chordVersionId: { type: 'integer', nullable: true },
            },
          },
          'The pick',
        ),
        '400': { $ref: '#/components/responses/BadRequest' },
        ...errors,
      },
    },
  },
  '/api/chord-versions/{id}': {
    patch: {
      tags: ['Chord Versions'],
      summary: 'Rename a chord version or change its chords',
      description: 'Only its owner. Requires `songs.view`.',
      security,
      parameters: [idParameter('The chord version')],
      requestBody: versionBody([]),
      responses: {
        '200': dataOf(version, 'The version'),
        '400': { $ref: '#/components/responses/BadRequest' },
        ...errors,
      },
    },
    delete: {
      tags: ['Chord Versions'],
      summary: 'Delete a chord version',
      description:
        "Only its owner. Whoever had it picked is back on the song's default chords. Requires `songs.view`.",
      security,
      parameters: [idParameter('The chord version')],
      responses: {
        '200': dataOf(
          { type: 'object', properties: { id: { type: 'integer' } } },
          'Deleted',
        ),
        ...errors,
      },
    },
  },
  '/api/chord-versions/{id}/make-default': {
    post: {
      tags: ['Chord Versions'],
      summary: "Make a chord version's chords the song's default",
      description:
        "Recorded in the song's history (kind `chords_default`). Requires `songs.edit`.",
      security,
      parameters: [idParameter('The chord version')],
      responses: {
        '200': dataOf(
          { type: 'object', properties: { songId: { type: 'integer' } } },
          'Done',
        ),
        ...errors,
      },
    },
  },
}
