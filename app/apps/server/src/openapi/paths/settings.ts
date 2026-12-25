/** How the settings API treats the API keys some settings hold. */
const SECRET_FIELDS =
  "API keys inside a setting (the AI search configs' `apiKey`, live translation's `geminiApiKey` and `openaiApiKey`) are stored sealed and returned as `••••••••` when set."

export const settingsPaths = {
  '/api/settings/{table}': {
    get: {
      tags: ['Settings'],
      summary: 'Get all settings from a table',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      parameters: [
        {
          name: 'table',
          in: 'path',
          required: true,
          schema: {
            type: 'string',
            enum: ['app_settings', 'user_preferences', 'cache_metadata'],
          },
          description: 'Settings table name',
        },
      ],
      responses: {
        '200': {
          description:
            'List of settings, without server secret keys. ' + SECRET_FIELDS,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: {
                    type: 'array',
                    items: { $ref: '#/components/schemas/Setting' },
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
      tags: ['Settings'],
      summary: 'Create or update a setting',
      description:
        'Upserts a key/value setting. Keys under the `divider.` namespace ' +
        '(persisted resizable-divider positions) are personal layout prefs ' +
        'writable by any authenticated user; other keys require the relevant ' +
        'settings permission. Secret fields (`apiKey`, `geminiApiKey`, ' +
        '`openaiApiKey`) are sealed before they are stored; one sent as ' +
        '`••••••••` keeps the value saved before, but only while the fields saying ' +
        'where it is sent (`provider`, `baseUrl`) are unchanged: otherwise the ' +
        'save is refused (400) and the key must be entered again. An empty ' +
        'one clears it. A `sidebar_configuration` with a custom page whose ' +
        '`url` is not an http(s) web page (`javascript:`, `data:`, …) is ' +
        'refused (400). Saving `language` renames the default accounts ' +
        '(Public, Worship team, Worship team lead) into it while they are still as this install ' +
        'seeded them.',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      parameters: [
        {
          name: 'table',
          in: 'path',
          required: true,
          schema: {
            type: 'string',
            enum: ['app_settings', 'user_preferences', 'cache_metadata'],
          },
        },
      ],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['key', 'value'],
              properties: {
                key: { type: 'string', description: 'Setting key' },
                value: { type: 'string', description: 'Setting value' },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Setting upserted successfully',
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
        '403': {
          description:
            'A server secret key (signaling room secrets, host keys): the settings API never reads, writes or deletes it',
        },
      },
    },
  },
  '/api/settings/{table}/{key}': {
    get: {
      tags: ['Settings'],
      summary: 'Get a setting by key',
      description:
        'Needs `settings.view`, except the keys a page itself reads: ' +
        '`sidebar_configuration` and `divider.*` (any signed-in user), the ' +
        'chosen Bible translations (`bible.view`) and ' +
        '`presentations_show_sung_marks` (`programs.view`).',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      parameters: [
        {
          name: 'table',
          in: 'path',
          required: true,
          schema: {
            type: 'string',
            enum: ['app_settings', 'user_preferences', 'cache_metadata'],
          },
        },
        {
          name: 'key',
          in: 'path',
          required: true,
          schema: { type: 'string' },
          description: 'Setting key',
        },
      ],
      responses: {
        '200': {
          description: `Setting value or null if not found. ${SECRET_FIELDS}`,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: {
                    oneOf: [
                      { $ref: '#/components/schemas/Setting' },
                      { type: 'null' },
                    ],
                  },
                },
              },
            },
          },
        },
        '401': { $ref: '#/components/responses/Unauthorized' },
        '403': {
          description:
            'A server secret key (signaling room secrets, host keys): the settings API never reads, writes or deletes it',
        },
      },
    },
    delete: {
      tags: ['Settings'],
      summary: 'Delete a setting',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      parameters: [
        {
          name: 'table',
          in: 'path',
          required: true,
          schema: {
            type: 'string',
            enum: ['app_settings', 'user_preferences', 'cache_metadata'],
          },
        },
        {
          name: 'key',
          in: 'path',
          required: true,
          schema: { type: 'string' },
        },
      ],
      responses: {
        '200': {
          description: 'Setting deleted',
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
        '403': {
          description:
            'A server secret key (signaling room secrets, host keys): the settings API never reads, writes or deletes it',
        },
        '404': { $ref: '#/components/responses/NotFound' },
      },
    },
  },
}
