const linkedSong = {
  type: 'object',
  required: ['id', 'title'],
  properties: {
    id: { type: 'integer' },
    title: { type: 'string', example: '001 - Laudă pe Domnul, o, suflete' },
  },
}
const reason = {
  type: 'string',
  enum: ['number', 'title'],
  description: 'Its number in the songbook, or its title',
}

export const songMusicSchemas = {
  LinkedSong: linkedSong,
  SongSuggestion: {
    type: 'object',
    description: 'A song a music file may play, until a person confirms it',
    properties: {
      fileId: { type: 'integer' },
      song: { $ref: '#/components/schemas/LinkedSong' },
      reason,
    },
  },
  MusicTiming: {
    type: 'object',
    description: "When each slide of a file's song shows while it plays",
    properties: {
      source: {
        type: 'string',
        enum: ['ear', 'found', 'even'],
        description:
          'Set by a person, found in the notes, or split evenly across the slides',
      },
      repeats: {
        type: 'integer',
        description: 'How many times the tune plays; 1 for other than MIDI',
      },
      seconds: {
        type: 'number',
        description: 'The length of the music with its repeats',
      },
      times: { type: 'array', items: { type: 'number' } },
    },
  },
  SongMusicFile: {
    type: 'object',
    properties: {
      fileId: { type: 'integer' },
      filename: { type: 'string', example: '001cart.mid' },
      format: { type: 'string' },
      durationSeconds: { type: ['number', 'null'] },
      timing: {
        oneOf: [{ $ref: '#/components/schemas/MusicTiming' }, { type: 'null' }],
      },
      suggestedBy: { oneOf: [reason, { type: 'null' }] },
    },
  },
  SongShow: {
    type: 'object',
    description: "The player's song on the screens",
    properties: {
      showing: { type: 'boolean' },
      song: {
        oneOf: [{ $ref: '#/components/schemas/LinkedSong' }, { type: 'null' }],
        description: 'Null between songs: a track without one',
      },
      slideIndex: { type: 'integer' },
      slideCount: { type: 'integer' },
      byHand: {
        type: 'boolean',
        description: 'A person changed the slide: it stays, the music goes on',
      },
    },
  },
}
