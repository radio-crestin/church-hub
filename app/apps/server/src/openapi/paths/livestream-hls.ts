/**
 * HLS & S3: each livestream's folder in the user's bucket
 * (`<prefix>/<date_time_id>/`), filled while it runs: the HLS video with a
 * WebVTT subtitles rendition of the text on screen, and
 * `metadata/events.jsonl`, one live event per line.
 */
const security = [{ bearerAuth: [] }, { cookieAuth: [] }]
const tags = ['Livestream']

const errors = {
  '401': { $ref: '#/components/responses/Unauthorized' },
  '403': { $ref: '#/components/responses/Forbidden' },
}

const dataOf = (schema: object) => ({
  'application/json': {
    schema: { type: 'object', properties: { data: schema } },
  },
})

const hlsConfig = {
  allOf: [
    { $ref: '#/components/schemas/S3Storage' },
    {
      type: 'object',
      properties: {
        isEnabled: {
          type: 'boolean',
          description: 'Each new livestream uploads to the bucket',
        },
        lastHlsUrl: {
          type: 'string',
          format: 'uri',
          nullable: true,
          description: 'The master playlist of the last stream with video',
        },
      },
    },
  ],
}

const hlsConfigInput = {
  allOf: [
    { $ref: '#/components/schemas/S3StorageInput' },
    {
      type: 'object',
      required: ['isEnabled'],
      properties: { isEnabled: { type: 'boolean' } },
    },
  ],
}

const hlsStatus = {
  type: 'object',
  properties: {
    state: {
      type: 'string',
      enum: ['idle', 'live', 'finishing', 'done'],
      description:
        'idle: no stream uploaded since start; live: uploading as it runs; finishing: stopped, the rest going up; done',
    },
    folder: {
      type: 'string',
      nullable: true,
      example: '2026-12-13_10-00_4f1c09b27ae35d8816c2a90be7d3f654',
    },
    hlsUrl: { type: 'string', format: 'uri', nullable: true },
    watchUrl: {
      type: 'string',
      format: 'uri',
      nullable: true,
      description: 'Its watch page on the hub, once published there',
    },
    watchProblem: {
      type: 'string',
      enum: ['lists_files'],
      nullable: true,
      description:
        'What keeps it off the hub. lists_files: anyone can list the bucket, so its address would lead to every other video; checked again while the stream runs',
    },
    eventsUrl: {
      type: 'string',
      format: 'uri',
      nullable: true,
      description: 'metadata/events.jsonl',
    },
    hasVideo: {
      type: 'boolean',
      description: 'The stream engine wrote HLS video for this stream',
    },
    segmentsUploaded: { type: 'integer' },
    segmentsWaiting: {
      type: 'integer',
      description: 'Written on this PC, not yet in the bucket',
    },
    behindSeconds: {
      type: 'number',
      description: 'Seconds of video waiting to go up',
    },
    lastError: { type: 'string', nullable: true },
    updatedAt: { type: 'integer', description: 'Epoch ms' },
  },
}

export const livestreamHlsPaths = {
  '/api/livestream/hls/config': {
    get: {
      tags,
      summary: 'Get the HLS & S3 settings',
      description:
        'Null until saved. The secret key is never returned. Requires `livestream.use` or `settings.view`.',
      security,
      responses: {
        '200': {
          description: 'The settings',
          content: dataOf({ ...hlsConfig, nullable: true }),
        },
        ...errors,
      },
    },
    put: {
      tags,
      summary: 'Save the HLS & S3 settings',
      description:
        'An empty secret keeps the stored one, but only for the same endpoint: with a new endpoint the secret must be sent again (400 otherwise). A corrected public URL also corrects the last livestream’s link and its watch page. Requires `settings.edit`.',
      security,
      requestBody: {
        required: true,
        content: { 'application/json': { schema: hlsConfigInput } },
      },
      responses: {
        '200': {
          description: 'The saved settings',
          content: dataOf(hlsConfig),
        },
        '400': {
          description:
            'A field is missing or not a URL, or the endpoint changed with no secret sent',
        },
        ...errors,
      },
    },
  },
  '/api/livestream/hls/test': {
    post: {
      tags,
      summary: 'Test an HLS bucket',
      description:
        "Writes and deletes a tiny object with the form's bucket (the saved secret stands in for an empty one, for the same endpoint only). Requires `settings.edit`.",
      security,
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/S3StorageInput' },
          },
        },
      },
      responses: {
        '200': {
          description:
            'Whether the bucket took the write, and its answer if not',
          content: dataOf({
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              watchPage: {
                type: 'string',
                enum: [
                  'ready',
                  'wrong_address',
                  'not_public',
                  'no_cors',
                  'lists_files',
                ],
                description:
                  'Whether the hub’s watch pages can play from the bucket: ready; its public URL doesn’t open the files, which open at `publicAddress`; its public URL answers nobody; its CORS rules refuse the hub; or anyone can list its files',
              },
              publicAddress: {
                type: 'string',
                format: 'uri',
                description:
                  'With wrong_address: the public URL that opens the bucket’s files',
              },
              hubOrigin: {
                type: 'string',
                description: 'The site of those watch pages',
              },
              error: { type: 'string' },
            },
          }),
        },
        '400': {
          description:
            'A field is missing or not a URL, or the endpoint changed with no secret sent',
        },
        ...errors,
      },
    },
  },
  '/api/livestream/hls/status': {
    get: {
      tags,
      summary: "The latest livestream's HLS upload",
      description:
        'Its folder, HLS URL, segments up and waiting, and the last error. The `hls_status` WebSocket message sends it on each change. Requires `livestream.use` or `settings.view`.',
      security,
      responses: {
        '200': { description: 'The upload', content: dataOf(hlsStatus) },
        ...errors,
      },
    },
  },
}
