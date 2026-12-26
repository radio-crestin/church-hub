export const heavyJobsPaths = {
  '/api/heavy-jobs': {
    get: {
      tags: ['Logs'],
      summary: 'List the heavy jobs at work now',
      description:
        'Imports, backups, the song sync, the cloud sync, the search indexes, MIDI sounds and Mixer analyses each run in a process of their own, below the server’s priority. One that hangs or crashes is stopped and started again, up to three times; the request that waited for it then answers 503 `heavy_job_stopped` and may be tried again. Requires `logs.view`.',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      responses: {
        '200': {
          description: 'The jobs, oldest first',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        job: { type: 'string', example: 'song-updates' },
                        pid: {
                          type: 'integer',
                          nullable: true,
                          description: 'Its process; null between two tries',
                        },
                        attempt: {
                          type: 'integer',
                          description: 'Which try this is, from 1',
                        },
                        startedAt: {
                          type: 'integer',
                          description: 'When it was asked for (ms)',
                        },
                      },
                    },
                  },
                },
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
