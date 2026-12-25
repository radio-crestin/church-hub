export const screenSchemas = {
  ScreenType: {
    type: 'string',
    enum: ['primary', 'stage', 'livestream', 'kiosk'],
    description:
      'Type of screen - primary (audience), stage (performers), livestream (overlay), or kiosk (single fullscreen display)',
  },
  ContentType: {
    type: 'string',
    enum: [
      'song',
      'song_first_slide',
      'song_last_slide',
      'bible',
      'bible_passage',
      'announcement',
      'versete_tineri',
      'screen_share',
      'empty',
    ],
    description: 'Type of content being rendered',
  },
  ScreenBackgroundType: {
    type: 'string',
    enum: ['transparent', 'color', 'image', 'video'],
    description: 'Type of screen background',
  },
  DisplayOpenMode: {
    type: 'string',
    enum: ['browser', 'native'],
    description: 'How the screen opens - browser tab or native window',
  },
  Position: {
    type: 'object',
    properties: {
      x: { type: 'number' },
      y: { type: 'number' },
      unit: { type: 'string', enum: ['px', '%'] },
    },
  },
  Size: {
    type: 'object',
    properties: {
      width: { type: 'number' },
      height: { type: 'number' },
      unit: { type: 'string', enum: ['px', '%'] },
    },
  },
  TextStyle: {
    type: 'object',
    properties: {
      fontFamily: { type: 'string' },
      maxFontSize: { type: 'number' },
      autoScale: { type: 'boolean' },
      color: { type: 'string' },
      bold: { type: 'boolean' },
      italic: { type: 'boolean' },
      underline: { type: 'boolean' },
      underlineColor: {
        type: 'string',
        description: "The line's hex colour; the text's when not given",
        example: '#FF3B30',
      },
      alignment: { type: 'string', enum: ['left', 'center', 'right'] },
      lineHeight: { type: 'number' },
      shadow: { type: 'boolean' },
    },
  },
  ScreenBackgroundConfig: {
    type: 'object',
    properties: {
      type: { $ref: '#/components/schemas/ScreenBackgroundType' },
      color: { type: 'string' },
      imageUrl: { type: 'string' },
      videoUrl: { type: 'string' },
      opacity: { type: 'number' },
    },
  },
  ClockElementConfig: {
    type: 'object',
    properties: {
      enabled: { type: 'boolean' },
      position: { $ref: '#/components/schemas/Position' },
      style: { $ref: '#/components/schemas/TextStyle' },
      format: { type: 'string', enum: ['12h', '24h'] },
      showSeconds: { type: 'boolean' },
    },
  },
  ScreenGlobalSettings: {
    type: 'object',
    properties: {
      defaultBackground: {
        $ref: '#/components/schemas/ScreenBackgroundConfig',
      },
      clockEnabled: { type: 'boolean' },
      clockConfig: { $ref: '#/components/schemas/ClockElementConfig' },
    },
  },
  NextSlideSectionConfig: {
    type: 'object',
    properties: {
      enabled: { type: 'boolean' },
      position: { $ref: '#/components/schemas/Position' },
      size: { $ref: '#/components/schemas/Size' },
      labelText: { type: 'string' },
      labelStyle: { $ref: '#/components/schemas/TextStyle' },
      contentStyle: { $ref: '#/components/schemas/TextStyle' },
      background: { $ref: '#/components/schemas/ScreenBackgroundConfig' },
    },
  },
  Screen: {
    type: 'object',
    properties: {
      id: { type: 'integer' },
      name: { type: 'string' },
      type: { $ref: '#/components/schemas/ScreenType' },
      isActive: { type: 'boolean' },
      openMode: { $ref: '#/components/schemas/DisplayOpenMode' },
      isFullscreen: { type: 'boolean' },
      alwaysOnTop: { type: 'boolean' },
      closeOnEscape: {
        type: 'boolean',
        description:
          'If true, the screen Tauri window closes on Escape and re-opens on the next presentation. If false (default), the window stays open showing the clock.',
      },
      isPreviewScreen: {
        type: 'boolean',
        description:
          'If true, every in-app preview (Control Room, Bible, songs, programs) mirrors this screen. At most one screen at a time; with none, the previews mirror the first primary screen. Setting it to true clears it on every other screen.',
      },
      openOnStartup: {
        type: 'boolean',
        description:
          "Open this screen's window automatically when the app launches. Independent of isActive: when false the window stays closed at launch but still opens as soon as content is presented. Defaults to true.",
      },
      showChords: {
        type: 'boolean',
        description:
          "Draw a song's chords above its lyrics on this screen (a musicians' screen). Per screen, not per template; the chord look is the template's song layout: chordScale (size as a share of the lyrics) and chordStyle (fontFamily, color, bold, italic, shadow, spacing).",
      },
      monitorNames: {
        type: 'array',
        items: { type: 'string' },
        description:
          'Names of the physical monitors this screen shows on, a window on each, as the OS reports them (e.g. "Built-in Retina Display", "\\\\.\\DISPLAY1", "HDMI-1"). Empty opens one window wherever it lands. Written both by the operator and by a window itself when it is dragged to another monitor.',
      },
      templateId: {
        type: 'integer',
        description: 'The slide template the screen draws with',
      },
      followsPresentation: {
        type: 'boolean',
        description:
          "A running presentation (or one of its items) restyles this screen with the presentation's template. On for primary and kiosk screens by default.",
      },
      sceneTemplates: {
        type: 'object',
        additionalProperties: { type: 'integer' },
        description:
          'OBS scene name → template id: while that scene is live, the screen draws with that template',
      },
      width: {
        type: 'integer',
        description: "The design canvas width in pixels (its template's)",
      },
      height: {
        type: 'integer',
        description: "The design canvas height in pixels (its template's)",
      },
      globalSettings: {
        $ref: '#/components/schemas/ScreenGlobalSettings',
        description: "The clock and fallback background (its template's)",
      },
      sortOrder: { type: 'integer' },
      createdAt: { type: 'integer', description: 'Unix timestamp' },
      updatedAt: { type: 'integer', description: 'Unix timestamp' },
    },
  },
  ScreenWithConfigs: {
    allOf: [
      { $ref: '#/components/schemas/Screen' },
      {
        type: 'object',
        properties: {
          contentConfigs: {
            type: 'object',
            description: 'Map of content type to its configuration',
          },
          nextSlideConfig: {
            $ref: '#/components/schemas/NextSlideSectionConfig',
          },
        },
      },
    ],
  },
  UpsertScreenInput: {
    type: 'object',
    required: ['name', 'type'],
    properties: {
      id: {
        type: 'integer',
        description: 'If provided, updates existing screen',
      },
      name: { type: 'string' },
      type: { $ref: '#/components/schemas/ScreenType' },
      isActive: { type: 'boolean' },
      openMode: { $ref: '#/components/schemas/DisplayOpenMode' },
      isFullscreen: { type: 'boolean' },
      alwaysOnTop: {
        type: 'boolean',
        default: true,
        description:
          'Keep the window above other windows. New screens default to true.',
      },
      closeOnEscape: { type: 'boolean' },
      isPreviewScreen: { type: 'boolean' },
      openOnStartup: {
        type: 'boolean',
        description:
          "Open this screen's window automatically when the app launches",
      },
      showChords: {
        type: 'boolean',
        description:
          'Chords above the lyrics of songs on this screen. New screens default to false.',
      },
      monitorNames: {
        type: 'array',
        items: { type: 'string' },
        description:
          'Monitors to show on, a window on each, by the names the OS reports. Empty opens one window wherever it lands.',
      },
      templateId: {
        type: 'integer',
        description: 'Draw with this slide template',
      },
      followsPresentation: { type: 'boolean' },
      width: {
        type: 'integer',
        description:
          "Saved into the screen's template (a bundled one is copied first)",
      },
      height: { type: 'integer' },
      globalSettings: { $ref: '#/components/schemas/ScreenGlobalSettings' },
      sortOrder: { type: 'integer' },
    },
  },
}
