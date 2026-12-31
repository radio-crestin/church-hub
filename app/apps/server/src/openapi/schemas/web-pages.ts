export const webPageSchemas = {
  WebPage: {
    type: 'object',
    description:
      'A web page the desktop app holds open, on the screens or waiting under them',
    properties: {
      id: { type: 'string', format: 'uuid' },
      itemId: {
        type: 'integer',
        nullable: true,
        description: 'The presentation item it was opened from',
      },
      scheduleId: {
        type: 'integer',
        nullable: true,
        description: 'The presentation it was opened from',
      },
      isQuick: {
        type: 'boolean',
        description:
          'The control room’s own page, which its button opened and comes back to',
      },
      url: {
        type: 'string',
        format: 'uri',
        description: 'Where it is now: links followed in it move it on',
      },
      title: {
        type: 'string',
        description:
          'As a person called its address, while it is there; else its own title, or its site’s name when it has none',
      },
      status: { type: 'string', enum: ['loading', 'ready', 'failed'] },
      error: {
        type: 'string',
        nullable: true,
        enum: ['address', 'own', 'unreachable', 'stopped', 'no_app', null],
        description:
          '`own`: one of Church Hub’s pages, or a page on this computer; `unreachable`: the site doesn’t answer; `stopped`: it didn’t load in time, or its web view ended; `no_app`: no desktop app runs to show it',
      },
      canGoBack: { type: 'boolean' },
      zoom: { type: 'integer', description: 'Percent', example: 100 },
      muted: {
        type: 'boolean',
        description:
          'The operator turned its sound off (off the screens it is always silent)',
      },
      volume: {
        type: 'integer',
        description:
          'How loud it plays while its sound is on: percent of its own loudness',
        example: 100,
      },
      section: {
        allOf: [{ $ref: '#/components/schemas/WebPageSection' }],
        nullable: true,
        description: 'The only part of it the screens show; null: all of it',
      },
      isWaiting: {
        type: 'boolean',
        description:
          'Asked for on the screens, which show it as soon as it is ready',
      },
    },
  },
  WebPageSection: {
    type: 'object',
    description:
      'A part of a page as it is on the preview: parts of its width and height, 0 to 1',
    required: ['x', 'y', 'width', 'height'],
    properties: {
      x: { type: 'number', example: 0.1 },
      y: { type: 'number', example: 0.2 },
      width: { type: 'number', example: 0.5 },
      height: { type: 'number', example: 0.4 },
    },
  },
  UsedWebPage: {
    type: 'object',
    properties: {
      url: { type: 'string', format: 'uri' },
      title: { type: 'string' },
    },
  },
}
