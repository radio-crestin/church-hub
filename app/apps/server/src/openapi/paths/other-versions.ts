/**
 * Choosing between the versions kept of a song or program whose same part
 * two devices changed before they synced (routes/other-versions.ts).
 */
const parameters = [
  { name: 'id', in: 'path', required: true, schema: { type: 'integer' } },
  {
    name: 'versionId',
    in: 'path',
    required: true,
    description: 'From `otherVersions` of the song or program',
    schema: { type: 'string', format: 'uuid' },
  },
]

const responses = {
  '200': {
    description: 'Chosen',
    content: {
      'application/json': {
        schema: {
          type: 'object',
          properties: {
            data: {
              type: 'object',
              properties: { success: { type: 'boolean' } },
            },
          },
        },
      },
    },
  },
  '401': { $ref: '#/components/responses/Unauthorized' },
  '403': { $ref: '#/components/responses/Forbidden' },
  '404': { $ref: '#/components/responses/NotFound' },
}

const versionPath = (what: string, tag: string, permission: string) => ({
  post: {
    tags: [tag],
    summary: `Show another version of a ${what}`,
    description: `The version kept from another device takes the place of the one shown, which is kept in its place. Every device follows. Requires \`${permission}\`.`,
    security: [{ bearerAuth: [] }, { cookieAuth: [] }],
    parameters,
    responses,
  },
  delete: {
    tags: [tag],
    summary: `Let go of another version of a ${what}`,
    description: `The version shown is the one to keep. Requires \`${permission}\`.`,
    security: [{ bearerAuth: [] }, { cookieAuth: [] }],
    parameters,
    responses,
  },
})

export const otherVersionsPaths = {
  '/api/songs/{id}/other-versions/{versionId}': versionPath(
    'song',
    'Songs',
    'songs.edit',
  ),
  '/api/schedules/{id}/other-versions/{versionId}': versionPath(
    'program',
    'Schedules',
    'programs.edit',
  ),
}
