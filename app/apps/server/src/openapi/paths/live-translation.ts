const translationErrorCode = {
  type: 'string',
  enum: [
    'api_key_missing',
    'api_key_invalid',
    'quota_exceeded',
    'network',
    'no_target_language',
    'sound_card',
    'unknown',
  ],
  description:
    'Why the translation could not start or stopped working; the page explains each code in the operator’s language.',
}

export const liveTranslationPaths = {
  '/api/live-translation/devices': {
    get: {
      tags: ['Live Translation'],
      summary: 'List the microphones and speakers of this computer',
      description:
        'Read again on every call, so one just plugged in is there. Empty when the sound cards could not be read.',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      responses: {
        '200': {
          description: 'The sound cards',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  devices: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        id: {
                          type: 'string',
                          description:
                            'What the settings keep as `inputDeviceId` or `outputDeviceId`',
                        },
                        name: { type: 'string' },
                        inputChannels: { type: 'integer' },
                        outputChannels: { type: 'integer' },
                        isDefaultInput: { type: 'boolean' },
                        isDefaultOutput: { type: 'boolean' },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
  '/api/live-translation/start': {
    post: {
      tags: ['Live Translation'],
      summary: 'Start the live translation',
      description:
        'Starts translating the microphone into each target language. Fields left out are taken from the saved settings; a key sent as `••••••••` means the saved one. It answers once the provider has accepted the session, so a refused key or an exhausted quota fails the start. Needs `live_translation.use` or `control_room.control`.',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      requestBody: {
        required: true,
        content: { 'application/json': { schema: { type: 'object' } } },
      },
      responses: {
        '200': {
          description: 'Started',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { success: { type: 'boolean' } },
              },
            },
          },
        },
        '400': {
          description:
            'Nothing to start with: no API key for the engine (`api_key_missing`) or no target language (`no_target_language`)',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  error: { type: 'string' },
                  code: translationErrorCode,
                },
              },
            },
          },
        },
        '500': {
          description:
            'The provider refused or could not be reached: `api_key_invalid`, `quota_exceeded`, `network` or `unknown`. `error` carries the provider’s own text.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  error: { type: 'string' },
                  code: translationErrorCode,
                },
              },
            },
          },
        },
      },
    },
  },
  '/api/live-translation/state': {
    get: {
      tags: ['Live Translation'],
      summary: 'Get the live translation state',
      description:
        'Whether it is running, its languages, the transcript, and the last engine error with its `errorCode`. Pages also receive it as `translation_state` over the WebSocket.',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      responses: {
        '200': {
          description: 'The state',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  isActive: { type: 'boolean' },
                  error: { type: 'string' },
                  errorCode: translationErrorCode,
                },
              },
            },
          },
        },
      },
    },
  },
  '/api/live-translation/settings': {
    get: {
      tags: ['Live Translation'],
      summary: 'Get the saved live translation settings',
      description:
        'Engine, languages, voices and devices. The API keys are stored sealed and returned as `••••••••` when set.',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      responses: {
        '200': {
          description: 'The settings',
          content: { 'application/json': { schema: { type: 'object' } } },
        },
      },
    },
    put: {
      tags: ['Live Translation'],
      summary: 'Save the live translation settings',
      description:
        'A `geminiApiKey` or `openaiApiKey` sent as `••••••••` keeps the key saved before; an empty one clears it. Keys are sealed before they are stored.',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      requestBody: {
        required: true,
        content: { 'application/json': { schema: { type: 'object' } } },
      },
      responses: {
        '200': {
          description: 'Saved; the settings as GET returns them',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean' },
                  settings: { type: 'object' },
                },
              },
            },
          },
        },
      },
    },
  },
  '/api/live-translation/stream-secret': {
    get: {
      tags: ['Live Translation'],
      summary: 'Get the listener link’s room id',
      description:
        'The id in the listener link (<relay>/listen/<secret>): a hosted room\'s id ("h1" + 43 characters). The host key it comes from stays on the server.',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      responses: {
        '200': {
          description: 'The room id, and whether to show the one-time notice',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  secret: { type: 'string', pattern: '^h1[A-Za-z0-9_-]{43}$' },
                  link: {
                    type: 'string',
                    description:
                      "The listener link: the listener page of this computer's signaling relay (<relay>/listen/<secret>)",
                  },
                  linkChanged: {
                    type: 'boolean',
                    description:
                      'The listener link of an earlier version stopped with the update; the dashboard says so until dismissed',
                  },
                },
              },
            },
          },
        },
      },
    },
  },
  '/api/live-translation/stream-secret/reset': {
    post: {
      tags: ['Live Translation'],
      summary: 'Make a new listener link',
      description:
        'A new host key and room id; the link shared before stops and connected listeners are disconnected.',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      responses: {
        '200': {
          description: 'The new room id and its listener link',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  secret: { type: 'string' },
                  link: {
                    type: 'string',
                    description:
                      "The listener link: the listener page of this computer's signaling relay (<relay>/listen/<secret>)",
                  },
                },
              },
            },
          },
        },
      },
    },
  },
  '/api/live-translation/link-changed': {
    delete: {
      tags: ['Live Translation'],
      summary: 'Dismiss the "listener link changed" notice',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      responses: {
        '200': {
          description: 'Dismissed',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { success: { type: 'boolean' } },
              },
            },
          },
        },
      },
    },
  },
}
