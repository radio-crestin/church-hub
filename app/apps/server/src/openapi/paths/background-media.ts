const errorResponse = (description: string) => ({
  description,
  content: {
    'application/json': {
      schema: { $ref: '#/components/schemas/Error' },
    },
  },
})

const movingBackgroundState = {
  type: 'object',
  required: ['name', 'size', 'status', 'progress'],
  properties: {
    name: { type: 'string', example: 'golden-lights' },
    size: { type: 'integer', description: 'In bytes', example: 3073339 },
    status: {
      type: 'string',
      enum: ['online', 'downloading', 'ready', 'failed'],
      description:
        '`online`: not chosen yet; `ready`: on the church computer, played offline; `failed`: the last download did not finish, ask again',
    },
    progress: { type: 'number', description: '0 to 1', example: 0.62 },
  },
}

const idParameter = {
  name: 'id',
  in: 'path',
  required: true,
  description: 'Media id (`<uuid v4>.<ext>`) as returned by the upload',
  schema: {
    type: 'string',
    pattern:
      '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.(jpg|png|webp|gif|mp4|webm)$',
  },
}

const rangeParameter = {
  name: 'Range',
  in: 'header',
  required: false,
  description:
    'Single byte range: `bytes=a-b`, `bytes=a-` or `bytes=-n`. Malformed or multi-range values are ignored (full file, 200).',
  schema: { type: 'string', example: 'bytes=0-1048575' },
}

const fileHeaders = {
  'Accept-Ranges': { schema: { type: 'string', example: 'bytes' } },
  'Cache-Control': {
    schema: {
      type: 'string',
      example: 'public, max-age=31536000, immutable',
    },
  },
  'Content-Length': { schema: { type: 'integer' } },
}

const binaryContent = {
  'image/*': { schema: { type: 'string', format: 'binary' } },
  'video/*': { schema: { type: 'string', format: 'binary' } },
}

const fileResponses = {
  '200': {
    description: 'Whole file (no or ignored `Range` header)',
    headers: fileHeaders,
    content: binaryContent,
  },
  '206': {
    description: 'Requested byte range',
    headers: {
      ...fileHeaders,
      'Content-Range': {
        schema: { type: 'string', example: 'bytes 0-1048575/73400320' },
      },
    },
    content: binaryContent,
  },
  '400': errorResponse('Malformed media id'),
  '401': { $ref: '#/components/responses/Unauthorized' },
  '403': errorResponse('Missing `displays.view` permission'),
  '404': errorResponse('Background media not found'),
  '416': {
    description: 'Range starts past the end of the file (empty body)',
    headers: {
      'Content-Range': {
        schema: { type: 'string', example: 'bytes */73400320' },
      },
    },
  },
}

export const backgroundMediaPaths = {
  '/api/media/backgrounds': {
    get: {
      tags: ['Background Media'],
      summary: 'List uploaded screen backgrounds',
      description:
        "Returns the church's gallery, newest first: this computer's files and, when the church syncs, those in its storage (uploaded from any device), each with where it is kept (`cloud`). Files deleted elsewhere are left out. Requires `displays.view`.",
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      responses: {
        '200': {
          description: 'Uploaded backgrounds',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: {
                    type: 'array',
                    items: { $ref: '#/components/schemas/BackgroundMedia' },
                  },
                },
              },
            },
          },
        },
        '401': { $ref: '#/components/responses/Unauthorized' },
        '403': errorResponse('Missing `displays.view` permission'),
      },
    },
    post: {
      tags: ['Background Media'],
      summary: 'Upload a screen background image or video',
      description:
        'The request body is the raw file (not multipart) and `Content-Type` is its MIME type. Accepted: image/jpeg, image/png, image/webp, image/gif (max 50 MiB) and video/mp4, video/webm (max 1 GiB); its first bytes must be of that type. The body is streamed to disk; an upload that exceeds the limit is aborted and discarded. When the church syncs, the media sync then puts the file in its storage. Store the returned `url` in a screen config background (`imageUrl` / `videoUrl`). Requires `displays.edit`.',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      parameters: [
        {
          name: 'name',
          in: 'query',
          required: false,
          description:
            'The file\'s name on the device it came from ("Botez 2026.jpg"), kept and listed as `name`: folders and control characters removed, at most 120 characters',
          schema: { type: 'string' },
        },
      ],
      requestBody: {
        required: true,
        content: {
          'image/jpeg': { schema: { type: 'string', format: 'binary' } },
          'image/png': { schema: { type: 'string', format: 'binary' } },
          'image/webp': { schema: { type: 'string', format: 'binary' } },
          'image/gif': { schema: { type: 'string', format: 'binary' } },
          'video/mp4': { schema: { type: 'string', format: 'binary' } },
          'video/webm': { schema: { type: 'string', format: 'binary' } },
        },
      },
      responses: {
        '201': {
          description: 'Background stored',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: { $ref: '#/components/schemas/BackgroundMedia' },
                },
              },
            },
          },
        },
        '400': errorResponse('Empty request body'),
        '401': { $ref: '#/components/responses/Unauthorized' },
        '403': errorResponse('Missing `displays.edit` permission'),
        '413': errorResponse(
          'File larger than the limit for its kind (50 MiB images, 1 GiB videos)',
        ),
        '409': errorResponse(
          'This server keeps no files (the browser): upload with POST /api/media/backgrounds/uploads (code `cloud_upload_required`)',
        ),
        '415': errorResponse(
          'Missing or unsupported `Content-Type`, or bytes that are not that type',
        ),
      },
    },
  },
  '/api/media/backgrounds/uploads': {
    post: {
      tags: ['Background Media'],
      summary: "Upload a gallery file straight to the church's storage",
      description:
        "For a device without the church PC (the web app's own server): send the file's sha256, size and type. The answer is the file listed (`media`: the church had its content) or a presigned PUT (`upload`: send the file to `url` with exactly `headers`, valid 15 minutes), after which the same request lists it. The church's storage checks the stored bytes (length, type, magic bytes) before listing. Requires `displays.edit`, checked again by the church's storage.",
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['hash', 'size', 'type'],
              properties: {
                hash: { type: 'string', pattern: '^[0-9a-f]{64}$' },
                size: { type: 'integer', minimum: 1 },
                name: {
                  type: 'string',
                  description:
                    "The file's name on the device, listed with it in the church's storage (cleaned as for the upload above)",
                },
                type: {
                  type: 'string',
                  enum: [
                    'image/jpeg',
                    'image/png',
                    'image/webp',
                    'image/gif',
                    'video/mp4',
                    'video/webm',
                  ],
                },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Listed, or to upload first',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: {
                    oneOf: [
                      {
                        type: 'object',
                        required: ['media'],
                        properties: {
                          media: {
                            $ref: '#/components/schemas/BackgroundMedia',
                          },
                        },
                      },
                      {
                        type: 'object',
                        required: ['upload'],
                        properties: {
                          upload: {
                            type: 'object',
                            properties: {
                              hash: { type: 'string' },
                              url: { type: 'string' },
                              headers: {
                                type: 'object',
                                additionalProperties: { type: 'string' },
                              },
                            },
                          },
                        },
                      },
                    ],
                  },
                },
              },
            },
          },
        },
        '400': errorResponse('Invalid hash or size'),
        '401': { $ref: '#/components/responses/Unauthorized' },
        '403': errorResponse('Missing `displays.edit` permission'),
        '409': errorResponse('The church does not sync to the cloud'),
        '503': errorResponse(
          'The sync service keeps no uploads yet (`code` needs_church_pc): upload on the church PC',
        ),
        '413': errorResponse(
          "Too large for the church's storage (`code` file_too_large, with `maxBytes`) or the storage is full (`code` quota_exceeded, with `usedBytes` and `quotaBytes`)",
        ),
        '415': errorResponse(
          'Unsupported type, or the stored bytes are not that type (`code` unsupported_type)',
        ),
      },
    },
  },
  '/api/media/backgrounds/{id}': {
    get: {
      tags: ['Background Media'],
      summary: 'Download a screen background',
      description:
        "Serves this computer's copy with HTTP Range support (needed by WebKit to play mp4), or the church's copy, read from its bucket and passed on from this route (Range forwarded; on the PC a copy is kept as it passes): never a redirect, since the bucket's address holds the church's secret path. `404 media_unavailable` when neither has it. Loaded directly by `<img>` / `<video>` elements, so it relies on the session cookie or, for cookie-less localhost display windows, the view-only localhost access. Requires `displays.view`.",
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      parameters: [idParameter, rangeParameter],
      responses: fileResponses,
    },
    head: {
      tags: ['Background Media'],
      summary: 'Get the headers of a screen background',
      description:
        'Same status and headers as GET (including range handling) without a body. Requires `displays.view`.',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      parameters: [idParameter, rangeParameter],
      responses: fileResponses,
    },
    delete: {
      tags: ['Background Media'],
      summary: 'Delete a screen background',
      description:
        "Removes the file from this computer and from the church's storage (every device then deletes its copy; a PC offline deletes the church's copy on its next sync). Screen configs that still reference its URL are not changed. Requires `displays.edit`.",
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      parameters: [idParameter],
      responses: {
        '200': {
          description: 'Background deleted',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: {
                    type: 'object',
                    properties: { success: { type: 'boolean', const: true } },
                  },
                },
              },
            },
          },
        },
        '400': errorResponse('Malformed media id'),
        '401': { $ref: '#/components/responses/Unauthorized' },
        '403': errorResponse('Missing `displays.edit` permission'),
        '404': errorResponse('Background media not found'),
      },
    },
  },
  '/api/media/backgrounds/{id}/still': {
    get: {
      tags: ['Background Media'],
      summary: "Download a gallery file's small picture",
      description:
        'A WebP at most 640 pixels wide of the image, or of the first frame of a video or animation: what a thumbnail shows, so a page of hundreds never loads the files themselves. Drawn once by the bundled FFmpeg and kept beside the gallery. Requires `displays.view`, `songs.view` or `programs.view`.',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      parameters: [idParameter],
      responses: {
        '200': {
          description: 'The small picture',
          content: {
            'image/webp': { schema: { type: 'string', format: 'binary' } },
          },
        },
        '400': errorResponse('Malformed media id'),
        '401': { $ref: '#/components/responses/Unauthorized' },
        '403': errorResponse('Missing permission'),
        '404': errorResponse(
          'Neither this computer nor the church has the file (`code` media_unavailable), or no picture could be made of it now (`code` still_unavailable)',
        ),
        '422': errorResponse(
          'The file is broken (`code` media_unreadable): not tried again',
        ),
      },
    },
  },
  '/api/media/theme-backgrounds/{file}': {
    get: {
      tags: ['Background Media'],
      summary: "Download a built-in theme's background",
      description:
        'The photos and videos of the built-in themes (read-only), with HTTP Range support. `file` is a plain name such as `mountain-sunrise.jpg` or `golden-clouds.mp4` (`<name>.poster.jpg` is the still of a video). They ship with the app, except the moving backgrounds of the church seasons: the first time one is asked for it is downloaded, and until it is here the answer is 503 (show its still). Requires `displays.view`.',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      parameters: [
        {
          name: 'file',
          in: 'path',
          required: true,
          schema: { type: 'string', example: 'mountain-sunrise.jpg' },
        },
        rangeParameter,
      ],
      responses: {
        ...fileResponses,
        '503': errorResponse(
          'A moving background that is not on the church computer yet: its download has started, ask again in a few seconds',
        ),
      },
    },
  },
  '/api/media/theme-backgrounds': {
    get: {
      tags: ['Background Media'],
      summary: 'Where the moving backgrounds are',
      description:
        "The church seasons' moving backgrounds and whether each is on the church computer. The websocket sends one as `moving_background` while it downloads. Empty from the web app's own server, which plays them from the hub. Requires `displays.view`.",
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      responses: {
        '200': {
          description: 'Every moving background',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: { type: 'array', items: movingBackgroundState },
                },
              },
            },
          },
        },
        '401': { $ref: '#/components/responses/Unauthorized' },
        '403': errorResponse('Missing `displays.view` permission'),
      },
    },
  },
  '/api/media/theme-backgrounds/{name}/download': {
    post: {
      tags: ['Background Media'],
      summary: 'Download a moving background',
      description:
        'Downloads a moving background a church chose to the church computer (2 to 5 MB), or tries again one that failed. Answers once it is there, at once when it already is; the websocket sends `moving_background` meanwhile. Requires `displays.view`.',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      parameters: [
        {
          name: 'name',
          in: 'path',
          required: true,
          schema: { type: 'string', example: 'golden-lights' },
        },
      ],
      responses: {
        '200': {
          description: 'It is on the church computer',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { data: movingBackgroundState },
              },
            },
          },
        },
        '401': { $ref: '#/components/responses/Unauthorized' },
        '403': errorResponse('Missing `displays.view` permission'),
        '404': errorResponse('No such moving background'),
        '502': errorResponse(
          'It could not be downloaded (no internet, or it arrived damaged): ask again',
        ),
      },
    },
  },
}
