export const songSchemas = {
  SongCategory: {
    type: 'object',
    properties: {
      id: { type: 'integer' },
      name: { type: 'string' },
      priority: {
        type: 'integer',
        description: 'Priority for search ranking (higher = more important)',
      },
      songCount: {
        type: 'integer',
        description: 'Number of songs in this category',
      },
      createdAt: { type: 'integer', description: 'Unix timestamp' },
      updatedAt: { type: 'integer', description: 'Unix timestamp' },
    },
  },
  Song: {
    type: 'object',
    properties: {
      id: { type: 'integer' },
      title: { type: 'string' },
      categoryId: { type: 'integer', nullable: true },
      songGroupId: {
        type: 'integer',
        nullable: true,
        description:
          'Group this song belongs to; null = standalone (its own canonical version)',
      },
      sourceFilename: { type: 'string', nullable: true },
      author: { type: 'string', nullable: true },
      copyright: { type: 'string', nullable: true },
      ccli: { type: 'string', nullable: true },
      tempo: { type: 'string', nullable: true },
      timeSignature: { type: 'string', nullable: true },
      theme: { type: 'string', nullable: true },
      altTheme: { type: 'string', nullable: true },
      hymnNumber: { type: 'string', nullable: true },
      keyLine: { type: 'string', nullable: true },
      presentationOrder: { type: 'string', nullable: true },
      background: {
        oneOf: [
          { $ref: '#/components/schemas/ScreenBackgroundConfig' },
          { type: 'null' },
        ],
        description:
          "Background shown behind this song's slides instead of the screen's own; null = use the screen's background. Image/video URLs are relative `/api/media/backgrounds/<id>` paths.",
      },
      presentationCount: {
        type: 'integer',
        description: 'Number of times the song was presented',
      },
      lastPresentedAt: {
        type: 'integer',
        nullable: true,
        description: 'Unix timestamp of when the song was last presented',
      },
      lastManualEdit: {
        type: 'integer',
        nullable: true,
        description: 'Unix timestamp of last manual edit from UI',
      },
      createdAt: { type: 'integer', description: 'Unix timestamp' },
      updatedAt: { type: 'integer', description: 'Unix timestamp' },
    },
  },
  SlideStyleOverride: {
    type: 'object',
    nullable: true,
    description:
      'How this slide departs from the screen default text style. Null means the screen settings apply as-is.',
    properties: {
      fontScale: {
        type: 'number',
        description: "Multiplier applied to the screen's font size",
      },
      alignment: { type: 'string', enum: ['left', 'center', 'right'] },
      bold: { type: 'boolean' },
      italic: { type: 'boolean' },
      underline: { type: 'boolean' },
      ranges: {
        type: 'array',
        description:
          "Styling applied to runs of the slide's normalized plain text",
        items: {
          type: 'object',
          properties: {
            start: { type: 'integer' },
            end: { type: 'integer' },
            bold: { type: 'boolean' },
            italic: { type: 'boolean' },
            underline: { type: 'boolean' },
            fontScale: { type: 'number' },
          },
        },
      },
    },
  },
  SongSlide: {
    type: 'object',
    properties: {
      id: { type: 'integer' },
      songId: { type: 'integer' },
      content: { type: 'string' },
      sortOrder: { type: 'integer' },
      label: { type: 'string', nullable: true },
      notes: {
        type: 'string',
        nullable: true,
        description: 'Per-slide speaker note',
      },
      styleOverrides: {
        $ref: '#/components/schemas/SlideStyleOverride',
      },
      createdAt: { type: 'integer', description: 'Unix timestamp' },
      updatedAt: { type: 'integer', description: 'Unix timestamp' },
    },
  },
  SongWithSlides: {
    allOf: [
      { $ref: '#/components/schemas/Song' },
      {
        type: 'object',
        properties: {
          slides: {
            type: 'array',
            items: { $ref: '#/components/schemas/SongSlide' },
          },
          otherVersions: { $ref: '#/components/schemas/OtherVersions' },
          category: {
            oneOf: [
              { $ref: '#/components/schemas/SongCategory' },
              { type: 'null' },
            ],
          },
        },
      },
    ],
  },
  SongSearchResult: {
    type: 'object',
    properties: {
      id: { type: 'integer' },
      title: { type: 'string' },
      categoryId: { type: 'integer', nullable: true },
      categoryName: { type: 'string', nullable: true },
      keyLine: { type: 'string', nullable: true },
      highlightedTitle: { type: 'string' },
      matchedContent: { type: 'string' },
      presentationCount: { type: 'integer' },
    },
  },
  UpsertSongInput: {
    type: 'object',
    required: ['title'],
    properties: {
      id: {
        type: 'integer',
        description: 'If provided, updates existing song',
      },
      title: { type: 'string' },
      categoryId: { type: 'integer', nullable: true },
      sourceFilename: { type: 'string', nullable: true },
      author: { type: 'string', nullable: true },
      copyright: { type: 'string', nullable: true },
      ccli: { type: 'string', nullable: true },
      tempo: { type: 'string', nullable: true },
      timeSignature: { type: 'string', nullable: true },
      theme: { type: 'string', nullable: true },
      altTheme: { type: 'string', nullable: true },
      hymnNumber: { type: 'string', nullable: true },
      keyLine: { type: 'string', nullable: true },
      presentationOrder: { type: 'string', nullable: true },
      background: {
        oneOf: [
          { $ref: '#/components/schemas/ScreenBackgroundConfig' },
          { type: 'null' },
        ],
        description:
          "Per-song background override. An object sets it, null clears it (back to the screen's background), omitting the field leaves it unchanged. `type` must be transparent, color, image or video; `opacity` a number in [0, 1]; `color`/`imageUrl`/`videoUrl` strings — otherwise 400.",
      },
      slides: {
        type: 'array',
        items: {
          type: 'object',
          required: ['content', 'sortOrder'],
          properties: {
            id: { oneOf: [{ type: 'integer' }, { type: 'string' }] },
            content: { type: 'string' },
            sortOrder: { type: 'integer' },
            label: { type: 'string', nullable: true },
            notes: { type: 'string', nullable: true },
            styleOverrides: { $ref: '#/components/schemas/SlideStyleOverride' },
          },
        },
      },
    },
  },
  UpsertSongSlideInput: {
    type: 'object',
    required: ['songId', 'content'],
    properties: {
      id: {
        type: 'integer',
        description: 'If provided, updates existing slide',
      },
      songId: { type: 'integer' },
      content: { type: 'string' },
      chords: {
        type: 'array',
        nullable: true,
        items: {
          type: 'object',
          required: ['wordIndex', 'chord'],
          properties: {
            wordIndex: {
              type: 'integer',
              description:
                "The word's position in the slide; each line break takes a position too",
            },
            chord: { type: 'string', example: 'Am' },
            charIndex: {
              type: 'integer',
              minimum: 1,
              description:
                'The letter of the word the chord starts on (its offset in the word); omitted: the first letter',
            },
          },
        },
        description: 'Chords placed on the lyrics; null or omitted clears them',
      },
      sortOrder: { type: 'integer' },
      label: { type: 'string', nullable: true },
      notes: { type: 'string', nullable: true },
      styleOverrides: { $ref: '#/components/schemas/SlideStyleOverride' },
    },
  },
  ReorderSongSlidesInput: {
    type: 'object',
    required: ['slideIds'],
    properties: {
      slideIds: {
        type: 'array',
        items: { type: 'integer' },
        description: 'Ordered array of slide IDs',
      },
    },
  },
  BatchImportSongInput: {
    type: 'object',
    required: ['title'],
    properties: {
      title: { type: 'string' },
      categoryId: { type: 'integer', nullable: true },
      sourceFilename: { type: 'string', nullable: true },
      author: { type: 'string', nullable: true },
      copyright: { type: 'string', nullable: true },
      ccli: { type: 'string', nullable: true },
      tempo: { type: 'string', nullable: true },
      timeSignature: { type: 'string', nullable: true },
      theme: { type: 'string', nullable: true },
      altTheme: { type: 'string', nullable: true },
      hymnNumber: { type: 'string', nullable: true },
      keyLine: { type: 'string', nullable: true },
      presentationOrder: { type: 'string', nullable: true },
      sourceId: {
        type: 'string',
        nullable: true,
        description:
          'The song source a new song comes from, exactly as the source has it: it then follows the source',
      },
      sourceSongId: {
        type: 'string',
        nullable: true,
        description: 'Its id there',
      },
      tagNames: {
        type: 'array',
        items: { type: 'string' },
        description:
          'Tags a new song gets, by name; one the library lacks is created',
      },
      slides: {
        type: 'array',
        items: {
          type: 'object',
          required: ['content', 'sortOrder'],
          properties: {
            content: { type: 'string' },
            sortOrder: { type: 'integer' },
            label: { type: 'string', nullable: true },
            notes: { type: 'string', nullable: true },
            styleOverrides: { $ref: '#/components/schemas/SlideStyleOverride' },
          },
        },
      },
    },
  },
  BatchImportResult: {
    type: 'object',
    properties: {
      successCount: { type: 'integer' },
      failedCount: { type: 'integer' },
      skippedCount: {
        type: 'integer',
        description: 'Number of songs skipped (e.g., manually edited songs)',
      },
      songIds: {
        type: 'array',
        items: { type: 'integer' },
      },
      errors: {
        type: 'array',
        items: { type: 'string' },
      },
    },
  },
  UpsertCategoryInput: {
    type: 'object',
    required: ['name'],
    properties: {
      id: {
        type: 'integer',
        description: 'If provided, updates existing category',
      },
      name: { type: 'string' },
      priority: {
        type: 'integer',
        description:
          'Orders the categories; in search it only orders equally good matches. A non-integer is refused with 400.',
      },
      isHidden: {
        type: 'integer',
        enum: [0, 1],
        description: '1 hides the category and its songs; 0 shows them',
      },
    },
  },
  ReorderCategoriesInput: {
    type: 'object',
    required: ['categoryIds'],
    properties: {
      categoryIds: {
        type: 'array',
        items: { type: 'integer' },
        description: 'Ordered array of category IDs (first = highest priority)',
      },
    },
  },
  SongGroupMember: {
    type: 'object',
    properties: {
      songId: { type: 'integer' },
      title: { type: 'string' },
      isPrimary: { type: 'boolean' },
      hymnNumber: { type: 'string', nullable: true },
      author: { type: 'string', nullable: true },
      keyLine: { type: 'string', nullable: true },
      categoryName: { type: 'string', nullable: true },
    },
  },
  SongGroup: {
    type: 'object',
    properties: {
      id: { type: 'integer' },
      canonicalTitle: { type: 'string' },
      primarySongId: { type: 'integer', nullable: true },
      members: {
        type: 'array',
        items: { $ref: '#/components/schemas/SongGroupMember' },
      },
      memberSongIds: {
        type: 'array',
        items: { type: 'integer' },
      },
      createdAt: { type: 'integer', description: 'Unix timestamp' },
      updatedAt: { type: 'integer', description: 'Unix timestamp' },
    },
  },
  LinkSongsInput: {
    type: 'object',
    required: ['songIdA', 'songIdB'],
    properties: {
      songIdA: { type: 'integer' },
      songIdB: { type: 'integer' },
    },
  },
  SetPrimarySongInput: {
    type: 'object',
    required: ['songId'],
    properties: {
      songId: { type: 'integer' },
    },
  },
  SongVersionSuggestion: {
    type: 'object',
    properties: {
      songId: { type: 'integer' },
      title: { type: 'string' },
      hymnNumber: { type: 'string', nullable: true },
      author: { type: 'string', nullable: true },
      categoryName: { type: 'string', nullable: true },
      keyLine: {
        type: 'string',
        nullable: true,
        description: 'The song\'s musical key ("gama melodie"), free-text.',
      },
      score: {
        type: 'number',
        description: 'Blended title-similarity + FTS rank, 0..1.',
      },
      reason: {
        type: 'string',
        enum: ['title', 'lyrics', 'mixed'],
        description: 'Coarse explanation of why the match scored high.',
      },
    },
  },
  SongThemeSuggestion: {
    type: 'object',
    properties: {
      songId: { type: 'integer' },
      title: { type: 'string' },
      hymnNumber: { type: 'string', nullable: true },
      author: { type: 'string', nullable: true },
      categoryName: { type: 'string', nullable: true },
      keyLine: { type: 'string', nullable: true },
      score: {
        type: 'number',
        description:
          "Cosine of the two songs' weighted word stems, plus 0.1 per shared named theme, capped at 1.",
      },
      themes: {
        type: 'array',
        items: {
          type: 'string',
          enum: [
            'christmas',
            'easter',
            'cross',
            'lordsSupper',
            'baptism',
            'pentecost',
            'thanksgiving',
            'wedding',
            'farewell',
            'secondComing',
            'heaven',
            'shepherd',
            'prayer',
            'mother',
            'repentance',
            'mission',
            'scripture',
          ],
        },
        description: 'Named themes both songs are on.',
      },
      sharedWords: {
        type: 'array',
        items: { type: 'string' },
        description:
          'The distinctive words both songs hold, as the given song writes them, most distinctive first (up to 4).',
      },
    },
  },
  DiscoveryCandidateInput: {
    type: 'object',
    required: ['tempId', 'title', 'lyrics'],
    properties: {
      tempId: {
        type: 'string',
        description:
          'Client-assigned correlation id, echoed back in the result.',
      },
      title: { type: 'string' },
      lyrics: {
        type: 'string',
        description: 'Joined slide text — drives the fuzzy similarity pass.',
      },
      sourceFilename: { type: 'string', nullable: true },
    },
  },
  DiscoveryMatchResult: {
    type: 'object',
    properties: {
      tempId: { type: 'string' },
      verdict: {
        type: 'string',
        enum: [
          'exact-source',
          'exact-lyrics',
          'exact-filename',
          'exact-title',
          'similar',
          'new',
        ],
        description:
          'How the candidate relates to the library: an exact filename/title duplicate, a fuzzy version match, or genuinely new.',
      },
      exactSongId: {
        type: 'integer',
        nullable: true,
        description: 'The matched library song id for the exact-* verdicts.',
      },
      similar: {
        type: 'array',
        description:
          'Fuzzy version matches (empty unless verdict is "similar").',
        items: { $ref: '#/components/schemas/SongVersionSuggestion' },
      },
    },
  },
}
