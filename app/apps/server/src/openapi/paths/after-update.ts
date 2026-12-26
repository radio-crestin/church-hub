const security = [{ bearerAuth: [] }, { cookieAuth: [] }]

const adminHere = {
  description: 'Not from this computer, or not an administrator',
}

const json = (properties: Record<string, unknown>) => ({
  'application/json': {
    schema: {
      type: 'object',
      properties: { data: { type: 'object', properties } },
    },
  },
})

/** What the first start after an update shows (routes/after-update.ts). */
export const afterUpdatePaths = {
  '/api/after-update': {
    get: {
      tags: ['Database'],
      summary: 'This computer’s last update, and whether it is on air',
      description:
        'The last update of Church Hub on this computer (null on an install that never had one), with the notices about it already closed, and `onAir`: a presentation, a live stream or a recording runs, which nothing may appear over. Only from this computer, for an administrator.',
      security,
      responses: {
        '200': {
          description: 'The update',
          content: json({
            update: {
              type: 'object',
              nullable: true,
              properties: {
                fromVersion: { type: 'string', nullable: true },
                toVersion: { type: 'string' },
                closed: {
                  type: 'array',
                  items: {
                    type: 'string',
                    enum: ['whats-new', 'cloud-backup'],
                  },
                },
              },
            },
            onAir: { type: 'boolean' },
          }),
        },
        '403': adminHere,
      },
    },
  },
  '/api/after-update/{notice}': {
    delete: {
      tags: ['Database'],
      summary: 'Close a notice until the next update',
      security,
      parameters: [
        {
          name: 'notice',
          in: 'path',
          required: true,
          schema: { type: 'string', enum: ['whats-new', 'cloud-backup'] },
        },
      ],
      responses: {
        '200': {
          description: 'Closed',
          content: json({ closed: { type: 'boolean' } }),
        },
        '403': adminHere,
      },
    },
  },
}
