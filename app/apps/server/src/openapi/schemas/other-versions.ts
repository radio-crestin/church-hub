const origin = {
  device: {
    type: ['string', 'null'],
    description: 'The device it was made on, when known',
  },
  savedAt: { type: 'integer', description: 'Unix seconds' },
}

export const otherVersionSchemas = {
  OtherVersions: {
    type: 'array',
    description:
      'The versions kept where two devices changed the same part before they synced, newest first; absent when there is none',
    items: {
      type: 'object',
      properties: {
        id: { type: 'string', format: 'uuid' },
        ...origin,
        shown: {
          type: 'object',
          description: 'Where the version shown in its place comes from',
          properties: origin,
        },
      },
    },
  },
}
