export const chordVersionSchemas = {
  ChordMapping: {
    type: 'object',
    description: 'A chord over one word of a slide',
    properties: {
      wordIndex: { type: 'integer', description: 'The word it sits over' },
      chord: { type: 'string', example: 'Am7' },
    },
    required: ['wordIndex', 'chord'],
  },
  ChordVersion: {
    type: 'object',
    description: "A user's own chords for a song, next to its default ones",
    properties: {
      id: { type: 'integer' },
      songId: { type: 'integer' },
      ownerUserId: { type: 'integer' },
      ownerName: { type: 'string' },
      name: { type: 'string', example: 'Capo 2' },
      chordsBySlideId: {
        type: 'object',
        description: "The chords of each of the song's slides, by slide id",
        additionalProperties: {
          type: 'array',
          nullable: true,
          items: { $ref: '#/components/schemas/ChordMapping' },
        },
      },
      createdAt: { type: 'integer', description: 'Unix seconds' },
      updatedAt: { type: 'integer', description: 'Unix seconds' },
    },
  },
  SongChordVersions: {
    type: 'object',
    properties: {
      versions: {
        type: 'array',
        items: { $ref: '#/components/schemas/ChordVersion' },
      },
      chordVersionId: {
        type: 'integer',
        nullable: true,
        description: "The caller's pick; null is the song's default chords",
      },
      defaultChordsBySlideId: {
        type: 'object',
        description: "The song's own chords, by slide id",
        additionalProperties: {
          type: 'array',
          nullable: true,
          items: { $ref: '#/components/schemas/ChordMapping' },
        },
      },
    },
  },
}
