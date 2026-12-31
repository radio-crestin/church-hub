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
      isWaiting: {
        type: 'boolean',
        description:
          'Asked for on the screens, which show it as soon as it is ready',
      },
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
