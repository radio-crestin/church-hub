const errorResponse = (description: string) => ({
  description,
  content: {
    'application/json': { schema: { $ref: '#/components/schemas/Error' } },
  },
})

const media = {
  'video/mp4': { schema: { type: 'string', format: 'binary' } },
  'image/jpeg': { schema: { type: 'string', format: 'binary' } },
}

/** What a version's "What's new" window plays (routes/whats-new.ts). */
export const whatsNewPaths = {
  '/api/whats-new/{version}/{file}': {
    get: {
      tags: ['Database'],
      summary: 'A version’s “What’s new” video, or its picture',
      description:
        'The short video that explains what is new in a version, and the picture shown before it plays, in English or Romanian. Passed on from the hub’s copy of the version’s release as it arrives; nothing is kept on this computer.',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      parameters: [
        {
          name: 'version',
          in: 'path',
          required: true,
          schema: { type: 'string', example: '0.1.119' },
        },
        {
          name: 'file',
          in: 'path',
          required: true,
          schema: {
            type: 'string',
            enum: [
              'whats-new-en.mp4',
              'whats-new-ro.mp4',
              'whats-new-en.jpg',
              'whats-new-ro.jpg',
            ],
          },
        },
        {
          name: 'Range',
          in: 'header',
          required: false,
          schema: { type: 'string', example: 'bytes=0-1048575' },
        },
      ],
      responses: {
        '200': { description: 'The whole file', content: media },
        '206': { description: 'The requested bytes', content: media },
        '401': { $ref: '#/components/responses/Unauthorized' },
        '404': errorResponse(
          'No such file in that version’s release, or not on the hub yet',
        ),
        '416': { description: 'The range starts past the end of the file' },
        '502': errorResponse('The hub answered with an error'),
        '504': errorResponse('The hub could not be reached: no internet'),
      },
    },
  },
}
