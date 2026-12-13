const analyticsConfigSchema = {
  type: 'object',
  properties: {
    enabled: {
      type: 'boolean',
      description:
        "The installation's switch: when off, no device sends anything to PostHog, whatever it answered",
    },
    installId: {
      type: 'string',
      format: 'uuid',
      description: 'Random id of this install, tied to nothing personal',
    },
    computer: {
      type: 'object',
      description:
        "The church computer's own answer, only in answers to this machine's windows (they follow it, and the server and desktop shell report only once it accepted)",
      properties: {
        answer: {
          type: 'string',
          enum: ['accepted', 'declined'],
          nullable: true,
          description: 'Null until the main window has asked',
        },
        deviceId: {
          type: 'string',
          format: 'uuid',
          nullable: true,
          description:
            "The computer's random device id, made the first time it accepted (PostHog's distinct_id while it accepts)",
        },
      },
    },
  },
}

const analyticsResponse = {
  content: {
    'application/json': {
      schema: {
        type: 'object',
        properties: { data: analyticsConfigSchema },
      },
    },
  },
}

export const analyticsPaths = {
  '/api/analytics': {
    get: {
      tags: ['Analytics'],
      summary: 'Whether the installation lets usage data be shared (public)',
      description:
        'Public, so the client knows before any login whether to start PostHog. A device sends only once its own user accepted and this switch is on. See docs/privacy-policy.md for what is collected.',
      security: [],
      responses: {
        '200': { description: 'The current choice', ...analyticsResponse },
      },
    },
    put: {
      tags: ['Analytics'],
      summary: "Turn the installation's usage-data switch on or off",
      description:
        'When off, no device, the server and the desktop shell included, sends events, errors or session replays to PostHog, whatever each device answered.',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['enabled'],
              properties: { enabled: { type: 'boolean' } },
            },
          },
        },
      },
      responses: {
        '200': { description: 'Saved', ...analyticsResponse },
        '400': { description: '`enabled` is not a boolean' },
        '401': { description: 'Not authenticated' },
        '403': { description: 'Needs settings.edit' },
      },
    },
  },
  '/api/analytics/computer': {
    put: {
      tags: ['Analytics'],
      summary: "The church computer's own answer to sharing usage data",
      description:
        "Sent by the desktop app's main window once its user answers. The first yes makes the computer's random device id, used only while the answer is yes. Only from this machine.",
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['accepted'],
              properties: { accepted: { type: 'boolean' } },
            },
          },
        },
      },
      responses: {
        '200': { description: 'Saved', ...analyticsResponse },
        '400': { description: '`accepted` is not a boolean' },
        '401': { description: 'Not authenticated' },
        '403': { description: 'Not from this machine' },
      },
    },
  },
}
