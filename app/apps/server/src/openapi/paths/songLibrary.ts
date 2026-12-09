/** An error answer of the song library routes: the message and its code. */
const error = (description: string) => ({
  description,
  content: {
    'application/json': {
      schema: {
        type: 'object',
        properties: { error: { type: 'string' }, code: { type: 'string' } },
      },
    },
  },
})

const json = (description: string, data: Record<string, unknown>) => ({
  description,
  content: {
    'application/json': {
      schema: { type: 'object', properties: { data } },
    },
  },
})

/**
 * The curated Church Hub Library (T-177): songs a church sends to it.
 * Curators review them in the backend's admin panel.
 */
export const songLibraryPaths: Record<string, Record<string, unknown>> = {
  '/api/song-library-submissions': {
    post: {
      tags: ['Songs'],
      summary: 'Submit songs to the Church Hub Library',
      description:
        'Sends the chosen songs and every song of the chosen categories (500 at most), each as its OpenSong file, to the Church Hub Library’s curators through the sync service, in one request. Each song is reviewed on its own. Rate-limited by the service.',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                songIds: { type: 'array', items: { type: 'integer' } },
                categoryIds: { type: 'array', items: { type: 'integer' } },
                note: { type: 'string', maxLength: 1000 },
              },
            },
          },
        },
      },
      responses: {
        '200': json('Submitted', {
          type: 'object',
          properties: {
            batchId: { type: 'string' },
            submitted: { type: 'integer' },
          },
        }),
        '400': error('Neither songIds nor categoryIds'),
        '403': error('No songs.edit'),
        '404': error('None of the songs exist (song_not_found)'),
        '413': error('More than 500 songs (too_many_songs)'),
        '429': error('Too many submissions (rate_limited)'),
        '502': error('The sync service failed (failed)'),
        '503': error('The sync service does not answer (service_unreachable)'),
      },
    },
  },
}
