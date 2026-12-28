export const songsPaths = {
  '/api/songs/search': {
    get: {
      tags: ['Songs'],
      summary: 'Search songs',
      description: 'Search songs by title or content with highlighted matches',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      parameters: [
        {
          name: 'q',
          in: 'query',
          required: true,
          schema: { type: 'string' },
          description: 'Search query',
        },
        {
          name: 'categoryIds',
          in: 'query',
          required: false,
          schema: { type: 'string' },
          description: 'Comma-separated list of category IDs to filter by',
        },
        {
          name: 'tagIds',
          in: 'query',
          required: false,
          schema: { type: 'string' },
          description:
            'Comma-separated list of tag IDs; songs with ANY of them match',
        },
      ],
      responses: {
        '200': {
          description: 'Search results',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: {
                    type: 'array',
                    items: { $ref: '#/components/schemas/SongSearchResult' },
                  },
                },
              },
            },
          },
        },
        '401': { $ref: '#/components/responses/Unauthorized' },
      },
    },
  },
  '/api/songs/last-shown': {
    get: {
      tags: ['Songs'],
      summary: 'The song shown last on the screens',
      description:
        'The song shown last, by id and title, from any category (a hidden one too) and whether or not its count was reset since; null when no song ever was. Needs `songs.view`.',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      responses: {
        '200': {
          description: 'The song shown last, or null',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['data'],
                properties: {
                  data: {
                    type: 'object',
                    nullable: true,
                    required: ['id', 'title'],
                    properties: {
                      id: { type: 'integer' },
                      title: { type: 'string' },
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
  '/api/songs/alternate-titles': {
    post: {
      tags: ['Songs'],
      summary: 'Give songs back the names their source knows them by',
      description:
        'Adds alternate titles to songs already in the library, matching each entry on the source filename the import recorded. A library imported with "use the first verse as the title" stores each song under its opening line and loses the name it is actually known by; this recovers it so the song can be found by that name again. Songs that already carry the name are left alone, so the call is safe to repeat. Touched songs are re-indexed for search.',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['entries'],
              properties: {
                entries: {
                  type: 'array',
                  maxItems: 500,
                  items: {
                    type: 'object',
                    required: ['sourceFilename', 'titles'],
                    properties: {
                      sourceFilename: {
                        type: 'string',
                        description:
                          'The source file the song was imported from',
                      },
                      titles: {
                        type: 'array',
                        items: { type: 'string' },
                        description: 'Names the source knows that song by',
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'How much of the library the entries reached',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: {
                    type: 'object',
                    properties: {
                      matched: {
                        type: 'integer',
                        description:
                          'Entries that found at least one song in the library',
                      },
                      updated: {
                        type: 'integer',
                        description:
                          'Songs that gained a name they did not already have',
                      },
                    },
                  },
                },
              },
            },
          },
        },
        '400': { description: 'entries is missing, or over 500 of them' },
        '401': { $ref: '#/components/responses/Unauthorized' },
        '403': { $ref: '#/components/responses/Forbidden' },
      },
    },
  },
  '/api/songs/correct-lyrics': {
    post: {
      tags: ['Songs'],
      summary: 'Proof-read a passage of lyrics',
      description:
        'Corrects missing Romanian diacritics, obvious misspellings, capitalisation and proper names in a passage of lyrics, without rewriting it. The line structure is preserved: the answer always has the same number of lines as the request. Uses the provider configured for AI song search.',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['text'],
              properties: {
                text: {
                  type: 'string',
                  description:
                    'The passage to proof-read, lines separated by newlines',
                },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'The corrected passage',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: {
                    type: 'object',
                    properties: {
                      text: {
                        type: 'string',
                        description:
                          'The corrected passage, with the same line structure',
                      },
                      changed: {
                        type: 'boolean',
                        description: 'False when nothing needed correcting',
                      },
                    },
                  },
                },
              },
            },
          },
        },
        '400': {
          description: 'Text is required',
        },
        '401': { $ref: '#/components/responses/Unauthorized' },
        '403': { $ref: '#/components/responses/Forbidden' },
        '500': {
          description: 'AI is not configured, or the correction failed',
        },
      },
    },
  },
  '/api/songs/ai-search': {
    post: {
      tags: ['Songs'],
      summary: 'AI-enhanced semantic search',
      description:
        'Search songs using AI to interpret intent and find semantically relevant results. Generates multiple search terms from the query and combines results.',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['query'],
              properties: {
                query: {
                  type: 'string',
                  description: 'Search query (natural language)',
                },
                categoryId: {
                  type: 'integer',
                  description: 'Optional category filter',
                },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'AI search results',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: {
                    type: 'object',
                    properties: {
                      results: {
                        type: 'array',
                        items: {
                          $ref: '#/components/schemas/SongSearchResult',
                        },
                      },
                      termsUsed: {
                        type: 'array',
                        items: { type: 'string' },
                        description: 'AI-generated search terms used',
                      },
                      totalCandidates: {
                        type: 'integer',
                        description: 'Total candidates before limiting',
                      },
                      processingTimeMs: {
                        type: 'integer',
                        description: 'Processing time in milliseconds',
                      },
                    },
                  },
                },
              },
            },
          },
        },
        '400': {
          description: 'Invalid request',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  error: { type: 'string' },
                },
              },
            },
          },
        },
        '401': { $ref: '#/components/responses/Unauthorized' },
        '500': {
          description: 'AI search failed',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  error: { type: 'string' },
                },
              },
            },
          },
        },
      },
    },
  },
  '/api/songs/search/rebuild': {
    post: {
      tags: ['Songs'],
      summary: 'Rebuild FTS search index',
      description:
        'Rebuilds the full-text search index for all songs. Useful after batch imports or when search results seem incorrect.',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      responses: {
        '200': {
          description: 'Search index rebuilt successfully',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: {
                    type: 'object',
                    properties: {
                      success: {
                        type: 'boolean',
                        description: 'Whether the rebuild succeeded',
                      },
                      duration: {
                        type: 'integer',
                        description: 'Time taken in milliseconds',
                      },
                    },
                  },
                },
              },
            },
          },
        },
        '401': { $ref: '#/components/responses/Unauthorized' },
        '500': {
          description: 'Rebuild failed',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  error: { type: 'string' },
                },
              },
            },
          },
        },
      },
    },
  },
  '/api/songs/export': {
    get: {
      tags: ['Songs'],
      summary: 'Get songs with their slides, for an export',
      description:
        'Every song by title, or a category’s, with its slides as stored. A whole library is read in a process of its own, so it takes a few seconds and holds up nothing else. Requires `songs.view`.',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      parameters: [
        {
          name: 'categoryId',
          in: 'query',
          description: 'Only this category; every song when left out',
          schema: { type: 'integer' },
        },
      ],
      responses: {
        '200': {
          description: 'The songs',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: {
                    type: 'array',
                    items: { $ref: '#/components/schemas/SongWithSlides' },
                  },
                },
              },
            },
          },
        },
        '401': { $ref: '#/components/responses/Unauthorized' },
        '403': { $ref: '#/components/responses/Forbidden' },
        '503': {
          description:
            '`heavy_job_stopped`: it stopped before its end; it can be tried again',
        },
      },
    },
  },
  '/api/songs': {
    get: {
      tags: ['Songs'],
      summary: 'List songs (paginated)',
      description:
        'Returns one page of songs. Always paginated: without `limit` the first 50 songs come back, never the whole library. Songs in a hidden category are always left out (uncategorized songs stay).',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      parameters: [
        {
          name: 'limit',
          in: 'query',
          required: false,
          schema: { type: 'integer', default: 50, minimum: 1 },
          description: 'Page size. Defaults to 50 when missing or invalid.',
        },
        {
          name: 'offset',
          in: 'query',
          required: false,
          schema: { type: 'integer', default: 0 },
          description: 'Number of songs to skip',
        },
        {
          name: 'categoryIds',
          in: 'query',
          required: false,
          schema: { type: 'string' },
          description: 'Comma-separated list of category IDs to filter by',
        },
        {
          name: 'tagIds',
          in: 'query',
          required: false,
          schema: { type: 'string' },
          description:
            'Comma-separated list of tag IDs; songs with ANY of them match',
        },
        {
          name: 'presentedOnly',
          in: 'query',
          required: false,
          schema: { type: 'boolean', default: false },
          description: 'Filter to only songs that have been presented',
        },
        {
          name: 'inSchedulesOnly',
          in: 'query',
          required: false,
          schema: { type: 'boolean', default: false },
          description: 'Filter to only songs that are in at least one schedule',
        },
        {
          name: 'hasKeyLine',
          in: 'query',
          required: false,
          schema: { type: 'boolean', default: false },
          description: 'Filter to only songs that have a key line',
        },
        {
          name: 'uncategorizedOnly',
          in: 'query',
          required: false,
          schema: { type: 'boolean', default: false },
          description: 'Filter to only songs without a category',
        },
        {
          name: 'sortBy',
          in: 'query',
          required: false,
          schema: {
            type: 'string',
            enum: ['lastPlayed', 'mostPlayed', 'title', 'newest', 'oldest'],
            default: 'lastPlayed',
          },
          description: 'Sort order of the page',
        },
      ],
      responses: {
        '200': {
          description: 'One page of songs',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: {
                    type: 'object',
                    required: ['songs', 'total', 'hasMore'],
                    properties: {
                      songs: {
                        type: 'array',
                        items: { $ref: '#/components/schemas/Song' },
                      },
                      total: {
                        type: 'integer',
                        description: 'Songs matching the filters, all pages',
                      },
                      hasMore: {
                        type: 'boolean',
                        description: 'Whether a later page exists',
                      },
                    },
                  },
                },
              },
            },
          },
        },
        '401': { $ref: '#/components/responses/Unauthorized' },
      },
    },
    post: {
      tags: ['Songs'],
      summary: 'Create or update song',
      description:
        'Creates a new song or updates an existing one if id is provided. An optional `background` (ScreenBackgroundConfig) overrides the screen background for this song; null clears it, omitted leaves it unchanged. If the song is live, the presented snapshot (slides, key line, background) is refreshed.',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/UpsertSongInput' },
          },
        },
      },
      responses: {
        '200': {
          description: 'Song created/updated successfully',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: { $ref: '#/components/schemas/SongWithSlides' },
                },
              },
            },
          },
        },
        '400': {
          description:
            'Missing title, invalid JSON body, or invalid `background` (unknown `type`, `opacity` not a finite number in [0, 1], or a non-string `color`/`imageUrl`/`videoUrl`)',
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/Error' },
            },
          },
        },
        '401': { $ref: '#/components/responses/Unauthorized' },
      },
    },
  },
  '/api/songs/batch': {
    post: {
      tags: ['Songs'],
      summary: 'Batch import songs',
      description:
        'Import multiple songs at once. Requires `songs.create`; `overwriteDuplicates` also requires `songs.edit`.',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['songs'],
              properties: {
                songs: {
                  type: 'array',
                  items: {
                    $ref: '#/components/schemas/BatchImportSongInput',
                  },
                },
                categoryId: {
                  type: 'integer',
                  nullable: true,
                  description: 'Default category ID for imported songs',
                },
                overwriteDuplicates: {
                  type: 'boolean',
                  description:
                    'Whether to overwrite existing songs with same title',
                },
                skipManuallyEdited: {
                  type: 'boolean',
                  description:
                    'Skip songs that were manually edited (only used when overwriteDuplicates is true)',
                },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Batch import result',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: { $ref: '#/components/schemas/BatchImportResult' },
                },
              },
            },
          },
        },
        '400': { $ref: '#/components/responses/BadRequest' },
        '401': { $ref: '#/components/responses/Unauthorized' },
        '403': { $ref: '#/components/responses/Forbidden' },
      },
    },
  },
  '/api/songs/discovery/match': {
    post: {
      tags: ['Songs'],
      summary: 'Match external candidates against the library',
      description:
        'Classifies external (not-yet-imported) songs against the local library so the discovery flow can show only the ones the user lacks. Per candidate the verdict is one of exact-source (the same source song), exact-lyrics (the same lyrics fingerprint), exact-filename, exact-title, similar, or new. Batched: send at most 500 candidates per request.',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['candidates'],
              properties: {
                candidates: {
                  type: 'array',
                  maxItems: 500,
                  items: {
                    $ref: '#/components/schemas/DiscoveryCandidateInput',
                  },
                },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Per-candidate match verdicts',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: {
                    type: 'array',
                    items: {
                      $ref: '#/components/schemas/DiscoveryMatchResult',
                    },
                  },
                },
              },
            },
          },
        },
        '400': { $ref: '#/components/responses/BadRequest' },
        '401': { $ref: '#/components/responses/Unauthorized' },
      },
    },
  },
  '/api/songs/{id}': {
    get: {
      tags: ['Songs'],
      summary: 'Get song by ID',
      description: 'Returns a song with all its slides and category',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      parameters: [
        {
          name: 'id',
          in: 'path',
          required: true,
          schema: { type: 'integer' },
          description: 'Song ID',
        },
      ],
      responses: {
        '200': {
          description: 'Song with slides',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: { $ref: '#/components/schemas/SongWithSlides' },
                },
              },
            },
          },
        },
        '401': { $ref: '#/components/responses/Unauthorized' },
        '404': { $ref: '#/components/responses/NotFound' },
      },
    },
    delete: {
      tags: ['Songs'],
      summary: 'Delete song',
      description: 'Delete a song and all its slides',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      parameters: [
        {
          name: 'id',
          in: 'path',
          required: true,
          schema: { type: 'integer' },
        },
      ],
      responses: {
        '200': {
          description: 'Song deleted',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: { $ref: '#/components/schemas/OperationResult' },
                },
              },
            },
          },
        },
        '401': { $ref: '#/components/responses/Unauthorized' },
        '404': { $ref: '#/components/responses/NotFound' },
      },
    },
  },
  '/api/songs/{id}/slides/reorder': {
    put: {
      tags: ['Song Slides'],
      summary: 'Reorder song slides',
      description:
        'Reorder slides within a song by providing ordered slide IDs',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      parameters: [
        {
          name: 'id',
          in: 'path',
          required: true,
          schema: { type: 'integer' },
          description: 'Song ID',
        },
      ],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/ReorderSongSlidesInput' },
          },
        },
      },
      responses: {
        '200': {
          description: 'Slides reordered',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: { $ref: '#/components/schemas/OperationResult' },
                },
              },
            },
          },
        },
        '400': { $ref: '#/components/responses/BadRequest' },
        '401': { $ref: '#/components/responses/Unauthorized' },
      },
    },
  },
  '/api/song-slides': {
    post: {
      tags: ['Song Slides'],
      summary: 'Create or update song slide',
      description:
        "Creates a new slide or updates an existing one if id is provided. Saved as a manual edit of the song: it appears in the song's history, the other slides stay as they are, and a live song refreshes on the screens.",
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/UpsertSongSlideInput' },
          },
        },
      },
      responses: {
        '200': {
          description: 'Slide created/updated',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: { $ref: '#/components/schemas/SongSlide' },
                },
              },
            },
          },
        },
        '400': { $ref: '#/components/responses/BadRequest' },
        '401': { $ref: '#/components/responses/Unauthorized' },
      },
    },
  },
  '/api/song-slides/{id}': {
    delete: {
      tags: ['Song Slides'],
      summary: 'Delete song slide',
      description: 'Delete a song slide by ID',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      parameters: [
        {
          name: 'id',
          in: 'path',
          required: true,
          schema: { type: 'integer' },
          description: 'Slide ID',
        },
      ],
      responses: {
        '200': {
          description: 'Slide deleted',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: { $ref: '#/components/schemas/OperationResult' },
                },
              },
            },
          },
        },
        '401': { $ref: '#/components/responses/Unauthorized' },
        '404': { $ref: '#/components/responses/NotFound' },
      },
    },
  },
  '/api/song-slides/{id}/clone': {
    post: {
      tags: ['Song Slides'],
      summary: 'Clone song slide',
      description: 'Create a duplicate of an existing slide',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      parameters: [
        {
          name: 'id',
          in: 'path',
          required: true,
          schema: { type: 'integer' },
          description: 'Slide ID to clone',
        },
      ],
      responses: {
        '200': {
          description: 'Cloned slide',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: { $ref: '#/components/schemas/SongSlide' },
                },
              },
            },
          },
        },
        '401': { $ref: '#/components/responses/Unauthorized' },
        '404': { $ref: '#/components/responses/NotFound' },
      },
    },
  },
}
