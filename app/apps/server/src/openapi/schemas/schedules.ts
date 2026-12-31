export const scheduleSchemas = {
  AutomationTrigger: {
    type: 'object',
    description: 'Something in OBS that starts or stops a presentation',
    required: ['event'],
    properties: {
      event: {
        type: 'string',
        enum: [
          'scene_selected',
          'stream_started',
          'stream_stopped',
          'recording_started',
          'recording_stopped',
        ],
        description:
          'An OBS scene is selected (in OBS or Church Hub), or the livestream or recording starts or stops',
      },
      sceneName: {
        type: 'string',
        nullable: true,
        description: 'The scene that fires it; required for scene_selected',
      },
    },
  },
  ScheduleAutomationSettings: {
    type: 'object',
    description: 'How a presentation runs by itself',
    properties: {
      autoplaySeconds: {
        type: 'integer',
        nullable: true,
        minimum: 1,
        maximum: 3600,
        description:
          "Seconds each slide stays up while it runs; null = manual. An item's own advanceSeconds wins over it",
      },
      autoplayByText: {
        type: 'boolean',
        description:
          'A slide with more text stays up longer than autoplaySeconds, so it can be read',
      },
      loop: {
        type: 'boolean',
        description: 'Past the last step, start again from the first',
      },
      musicVolume: {
        type: 'integer',
        nullable: true,
        minimum: 0,
        maximum: 100,
        description: 'Music player volume set when it starts; null = unchanged',
      },
      startOnAppStart: {
        type: 'boolean',
        description:
          'Started by itself when Church Hub starts. Setting it on one presentation turns it off on the others',
      },
      startOnDays: {
        type: 'object',
        nullable: true,
        required: ['days', 'from'],
        description:
          "Started by itself on these days from this time, or right away when the computer is turned on later: until its first countdown's time, else for two hours. Never over something on the screens. Kept on this computer only, not synced; null = never",
        properties: {
          days: {
            type: 'array',
            minItems: 1,
            items: { type: 'integer', minimum: 0, maximum: 6 },
            description: '0 (Sunday) to 6 (Saturday)',
          },
          from: { type: 'string', example: '09:30' },
        },
      },
      startTrigger: {
        allOf: [{ $ref: '#/components/schemas/AutomationTrigger' }],
        nullable: true,
        description:
          'Started by itself when this happens in OBS (not again while it is on screen); null = never. When several match, the oldest presentation starts',
      },
      stopTrigger: {
        allOf: [{ $ref: '#/components/schemas/AutomationTrigger' }],
        nullable: true,
        description:
          'Stopped and taken off the screens when this happens while it is on screen; null = never',
      },
    },
  },
  ScheduleAutomationState: {
    type: 'object',
    description:
      'What the presentation runner is doing. Also sent over the WebSocket as `schedule_automation`',
    required: ['running'],
    properties: {
      running: { type: 'boolean' },
      scheduleId: { type: 'integer' },
      title: { type: 'string' },
      stepIndex: {
        type: 'integer',
        description: 'Position of the step on screen in the running order',
      },
      stepCount: { type: 'integer' },
      stepSeconds: {
        type: 'integer',
        description: 'How long the step on screen stays up',
      },
      loop: { type: 'boolean' },
      nextStepAt: {
        type: 'integer',
        description: 'When the next step goes up (epoch ms)',
      },
    },
  },
  Schedule: {
    type: 'object',
    properties: {
      id: { type: 'integer' },
      uuid: {
        type: 'string',
        description: 'The church’s identity for it, the same on every device',
      },
      title: { type: 'string' },
      description: { type: 'string', nullable: true },
      automation: { $ref: '#/components/schemas/ScheduleAutomationSettings' },
      templateId: {
        type: 'integer',
        nullable: true,
        description:
          'The slide template its slides are drawn with on screens that follow presentations; null = each screen’s own',
      },
      itemCount: { type: 'integer' },
      songCount: { type: 'integer' },
      childScheduleIds: {
        type: 'array',
        items: { type: 'integer' },
        description:
          'The presentations its `schedule` items play (to offer only those that make no loop)',
      },
      createdAt: { type: 'integer', description: 'Unix timestamp' },
      updatedAt: { type: 'integer', description: 'Unix timestamp' },
    },
  },
  ScheduleItemConfig: {
    type: 'object',
    description:
      "An item's settings. Music: { source: 'folder', folderId }, { source: 'playlist', playlistId } or { source: 'tracks', fileIds }, with shuffle. Video: { source: 'file', mediaId } or { source: 'random' }, with loop (plays again until the step changes) and background (no step of its own: loops behind the steps after it). Verses: { source: 'book', bookCode } or { source: 'topic', topicKey }, with translationId and count (null = all of a topic's passages in order, else that many at random each loop). A countdown: CountdownConfig. A Versete Biblice slide: { count }. A Slides item: its deck (SlideDeck). A web page: { url, title }",
    additionalProperties: true,
  },
  ScheduleItem: {
    type: 'object',
    properties: {
      id: { type: 'integer' },
      scheduleId: { type: 'integer' },
      itemType: {
        type: 'string',
        enum: [
          'song',
          'slide',
          'bible_passage',
          'music',
          'video',
          'verses',
          'countdown',
          'slides',
          'web_page',
          'schedule',
        ],
        description:
          '`schedule`: another presentation, played in its place (`childScheduleId`)',
      },
      childScheduleId: {
        type: 'integer',
        nullable: true,
        description: "A `schedule` item's presentation",
      },
      childSchedule: {
        type: 'object',
        nullable: true,
        description:
          "A `schedule` item's presentation with its items (nested ones too); null where it would contain itself",
        properties: {
          id: { type: 'integer' },
          title: { type: 'string' },
          items: {
            type: 'array',
            items: { $ref: '#/components/schemas/ScheduleItem' },
          },
        },
      },
      itemConfig: {
        allOf: [{ $ref: '#/components/schemas/ScheduleItemConfig' }],
        nullable: true,
      },
      skipped: {
        type: 'boolean',
        description:
          'A countdown while the church keeps countdowns off in Settings: no step of the presentation',
      },
      music: {
        type: 'object',
        nullable: true,
        description: "A music item's tracks",
        properties: {
          folderName: { type: 'string', nullable: true },
          playlistName: { type: 'string', nullable: true },
          trackCount: { type: 'integer' },
        },
      },
      video: {
        type: 'object',
        nullable: true,
        description: 'The video a video item shows this run',
        properties: {
          mediaId: { type: 'string' },
          url: { type: 'string' },
        },
      },
      songId: { type: 'integer', nullable: true },
      song: {
        type: 'object',
        nullable: true,
        properties: {
          id: { type: 'integer' },
          title: { type: 'string' },
          categoryName: { type: 'string', nullable: true },
          tagNames: { type: 'array', items: { type: 'string' } },
        },
      },
      slides: {
        type: 'array',
        items: { $ref: '#/components/schemas/SongSlide' },
      },
      keyLine: { type: 'string', nullable: true },
      templateId: {
        type: 'integer',
        nullable: true,
        description:
          'This item’s own slide template; null = the presentation’s',
      },
      advanceSeconds: {
        type: 'integer',
        nullable: true,
        description:
          "Seconds each slide of this item stays up when the presentation runs by itself; null = the presentation's timing",
      },
      midi: {
        allOf: [{ $ref: '#/components/schemas/ScheduleItemMidi' }],
        nullable: true,
        description:
          'A MIDI file played when the running presentation reaches this song item, its slides following the music',
      },
      isSung: {
        type: 'boolean',
        description: 'Manual "already sung" marker, scoped to this schedule',
      },
      sungAt: {
        type: 'integer',
        nullable: true,
        description: 'Unix timestamp in ms when marked sung, null otherwise',
      },
      slideType: { $ref: '#/components/schemas/SlideTemplate' },
      slideContent: { type: 'string', nullable: true },
      note: {
        type: 'string',
        nullable: true,
        description:
          'Words for those who edit or run the presentation, shown on no screen; what a blank screen says in the list. null when there is none, and for whoever holds neither programs.edit nor control_room.control',
      },
      sortOrder: { type: 'integer' },
      createdAt: { type: 'integer', description: 'Unix timestamp' },
      updatedAt: { type: 'integer', description: 'Unix timestamp' },
    },
  },
  ScheduleItemMidi: {
    type: 'object',
    description:
      "A song item's MIDI file: rendered with the bundled FluidR3 GM SoundFont and played through the music player; each slide goes up at its time in the music",
    properties: {
      hash: { type: 'string', description: 'SHA-256 of the stored file' },
      fileName: { type: 'string' },
      repeatsVerses: {
        type: 'boolean',
        description:
          'The tune plays again until the last slide; false = once. The rest is of the way it plays now, each keeping its own verse times',
      },
      parts: { $ref: '#/components/schemas/PlayedParts' },
      durationSeconds: {
        type: 'number',
        description: 'The length of the music, all its parts played',
      },
      verseTimes: {
        type: 'array',
        items: { type: 'number' },
        nullable: true,
        description:
          'The second each slide (choruses expanded) starts at; null = the song split evenly across its slides. A slide that shares its start with the next, or starts as the music ends, has no music in a file played once and does not go up',
      },
      timesSource: {
        type: 'string',
        enum: ['ear', 'found', 'even'],
        description:
          "Set by a person, found in the file's notes, or split evenly",
      },
    },
  },
  ScheduleWithItems: {
    allOf: [
      { $ref: '#/components/schemas/Schedule' },
      {
        type: 'object',
        properties: {
          items: {
            type: 'array',
            items: { $ref: '#/components/schemas/ScheduleItem' },
          },
          otherVersions: { $ref: '#/components/schemas/OtherVersions' },
        },
      },
    ],
  },
  ScheduleSearchResult: {
    type: 'object',
    properties: {
      id: { type: 'integer' },
      title: { type: 'string' },
      description: { type: 'string', nullable: true },
      itemCount: { type: 'integer' },
      matchedContent: { type: 'string' },
    },
  },
  UpsertScheduleInput: {
    type: 'object',
    required: ['title'],
    properties: {
      id: {
        type: 'integer',
        description: 'If provided, updates existing schedule',
      },
      title: { type: 'string' },
      description: { type: 'string', nullable: true },
      automation: {
        allOf: [{ $ref: '#/components/schemas/ScheduleAutomationSettings' }],
        description: 'Only the settings given change',
      },
    },
  },
  AddToScheduleInput: {
    type: 'object',
    required: ['scheduleId'],
    properties: {
      scheduleId: { type: 'integer' },
      songId: {
        type: 'integer',
        description: 'Add a song to the schedule',
      },
      slideType: { $ref: '#/components/schemas/SlideTemplate' },
      slideContent: {
        type: 'string',
        description: 'Content for standalone slide',
      },
      note: {
        type: 'string',
        nullable: true,
        maxLength: 5000,
        description: "Its note, or a blank screen's text",
      },
      afterItemId: {
        type: 'integer',
        description: 'Insert after this item ID',
      },
      childScheduleId: {
        type: 'integer',
        description:
          'Add another presentation, played in its place; refused when it is or includes this one',
      },
    },
  },
  UpdateScheduleSlideInput: {
    type: 'object',
    required: ['id', 'slideType', 'slideContent'],
    properties: {
      id: { type: 'integer' },
      slideType: { $ref: '#/components/schemas/SlideTemplate' },
      slideContent: { type: 'string' },
    },
  },
  ReplaceScheduleItemsInput: {
    type: 'object',
    required: ['items'],
    properties: {
      items: {
        type: 'array',
        items: { $ref: '#/components/schemas/ReplaceScheduleItem' },
      },
      openedItemIds: {
        type: 'array',
        items: { type: 'integer' },
        description:
          'The items the presentation had when the text now saved was opened: one added since by someone else stays, after the item it follows, and one removed since stays removed. Left out by apps from before v0.1.131, whose text has no line for a blank screen, music or a video: those stay then, and an entry sent as it was stays that entry',
      },
      allOrNothing: {
        type: 'boolean',
        description:
          'Refused, with nothing changed, when a passage is not in this Bible; without it the others are saved. skippedItems says which either way',
      },
    },
  },
  ReplaceScheduleItem: {
    type: 'object',
    description:
      'An item that stays (keepItemId), or a new one: a song, a slide, readings, a scene or a blank screen',
    properties: {
      keepItemId: {
        type: 'integer',
        description:
          'An item already in this presentation that stays as it is, with its formatting, sung mark, timing and settings; only its place changes, and its note when given. The other fields are ignored then',
      },
      type: { type: 'string', enum: ['song', 'slide'] },
      songId: { type: 'integer' },
      slideType: { $ref: '#/components/schemas/SlideTemplate' },
      slideContent: { type: 'string' },
      obsSceneName: { type: 'string' },
      biblePassage: { $ref: '#/components/schemas/BiblePassageInput' },
      verseteTineriEntries: {
        type: 'array',
        items: { $ref: '#/components/schemas/BibleReadingInput' },
      },
      note: {
        type: 'string',
        nullable: true,
        maxLength: 5000,
        description: "Its note, or a blank screen's text",
      },
    },
  },
  VerseSegment: {
    type: 'object',
    required: ['startVerse', 'endVerse'],
    description: 'A run of verses inside one chapter, both ends included',
    properties: {
      startVerse: { type: 'integer' },
      endVerse: { type: 'integer' },
    },
  },
  BibleReadingInput: {
    type: 'object',
    required: [
      'translationId',
      'bookCode',
      'bookName',
      'startChapter',
      'startVerse',
      'endChapter',
      'endVerse',
    ],
    description:
      'One reading of a "Versete Biblice" slide. For a comma verse list with a gap ("Ioan 3:16-18,20") send verseSegments; startVerse/endVerse are then the outer bounds.',
    properties: {
      personName: { type: 'string', description: 'Who reads it (optional)' },
      translationId: { type: 'integer' },
      bookCode: { type: 'string', example: 'JHN' },
      bookName: { type: 'string', example: 'Ioan' },
      startChapter: { type: 'integer', example: 3 },
      startVerse: { type: 'integer', example: 16 },
      endChapter: { type: 'integer', example: 3 },
      endVerse: { type: 'integer', example: 20 },
      verseSegments: {
        type: 'array',
        items: { $ref: '#/components/schemas/VerseSegment' },
        description:
          'Only inside startChapter. Example for 3:16-18,20: [{startVerse:16,endVerse:18},{startVerse:20,endVerse:20}]',
      },
    },
  },
  BiblePassageInput: {
    allOf: [
      { $ref: '#/components/schemas/BibleReadingInput' },
      {
        type: 'object',
        required: ['translationAbbreviation'],
        properties: { translationAbbreviation: { type: 'string' } },
      },
    ],
    description:
      'A passage picked from the Bible; stored as one "Versete Biblice" slide with no person',
  },
  ReorderScheduleItemsInput: {
    type: 'object',
    required: ['itemIds'],
    properties: {
      itemIds: {
        type: 'array',
        items: { type: 'integer' },
        description: 'Ordered array of schedule item IDs',
      },
    },
  },
}
