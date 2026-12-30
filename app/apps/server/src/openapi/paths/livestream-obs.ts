/**
 * Livestream › OBS: the connection to OBS (obs-websocket), its scenes as
 * Church Hub lists them (names, visibility, shortcuts, the content types
 * that switch to them) and scene automation. Starting and stopping the
 * stream is in livestream-source.ts.
 */
const security = [{ bearerAuth: [] }, { cookieAuth: [] }]
const tags = ['Livestream']

const READ = 'Needs `livestream.use` or `settings.view`.'
const RUN = 'Needs `livestream.use` or `control_room.control`.'
const EDIT = 'Requires `settings.edit`.'

const errors = {
  '401': { $ref: '#/components/responses/Unauthorized' },
  '403': { $ref: '#/components/responses/Forbidden' },
}

const json = (schema: object, description: string) => ({
  description,
  content: {
    'application/json': {
      schema: { type: 'object', properties: { data: schema } },
    },
  },
})

const jsonBody = (properties: object, required: string[]) => ({
  required: true,
  content: {
    'application/json': {
      schema: { type: 'object', required, properties },
    },
  },
})

const success = json(
  { type: 'object', properties: { success: { type: 'boolean' } } },
  'Done',
)

const contentType = {
  type: 'string',
  enum: [
    'song_temporary',
    'song_schedule',
    'bible',
    'bible_passage',
    'announcement',
    'versete_tineri',
    'empty',
  ],
}

const connection = {
  type: 'object',
  properties: {
    connected: { type: 'boolean' },
    host: { type: 'string' },
    port: { type: 'integer' },
    error: { type: 'string' },
    updatedAt: { type: 'integer', description: 'ms epoch' },
  },
}

const scene = {
  type: 'object',
  properties: {
    id: { type: 'integer' },
    obsSceneName: { type: 'string' },
    displayName: { type: 'string' },
    isVisible: { type: 'boolean' },
    sortOrder: { type: 'integer' },
    shortcuts: {
      type: 'array',
      items: { type: 'string' },
      description: 'Keyboard or MIDI shortcuts that switch to it',
    },
    contentTypes: {
      type: 'array',
      items: contentType,
      description: 'What, shown live, switches to it (scene automation)',
    },
    isCurrent: { type: 'boolean' },
    isCustom: {
      type: 'boolean',
      description: 'Added in Church Hub, not found in OBS',
    },
  },
}
const scenes = { type: 'array', items: scene }

const sceneId = {
  name: 'id',
  in: 'path',
  required: true,
  schema: { type: 'integer' },
}

const automation = {
  type: 'object',
  properties: {
    isEnabled: { type: 'boolean' },
    previousSceneName: {
      type: 'string',
      nullable: true,
      description: 'The scene to go back to',
    },
    currentAutoScene: { type: 'string', nullable: true },
    lastContentType: {
      type: 'string',
      nullable: true,
      enum: [...contentType.enum, 'scene'],
    },
  },
}

const config = {
  type: 'object',
  properties: {
    id: { type: 'integer' },
    host: { type: 'string', example: '127.0.0.1' },
    port: { type: 'integer', example: 4455 },
    password: {
      type: 'string',
      description: 'Only for `settings.edit`',
    },
    passwordSet: {
      type: 'boolean',
      description: 'In place of `password`, without `settings.edit`',
    },
    autoConnect: {
      type: 'boolean',
      description:
        'Church Hub connects to OBS each time it starts. Off on a new install, on once someone connected OBS',
    },
  },
}

const badJson = { '400': { description: 'A field is missing, or not JSON' } }

export const livestreamObsPaths = {
  '/api/livestream/obs/status': {
    get: {
      tags,
      security,
      summary: 'The OBS connection and whether OBS streams or records',
      description: READ,
      responses: {
        '200': json(
          {
            type: 'object',
            properties: {
              ...connection.properties,
              isStreaming: { type: 'boolean' },
              isRecording: { type: 'boolean' },
            },
          },
          'The status',
        ),
        ...errors,
      },
    },
  },
  '/api/livestream/obs/connect': {
    post: {
      tags,
      security,
      summary: 'Connect to OBS',
      description: `At the saved address; it then reconnects by itself. An OBS on this computer needs nothing typed, for a caller with \`settings.edit\`: Church Hub reads the port and password from OBS's own settings, and switches its WebSocket server on where it never was. \`needs\` says what is missing for that: ask again every few seconds, and it goes on by itself. Every page hears \`obs_connection_status\`. Needs \`livestream.use\`, \`control_room.control\` or \`mixing.setup\`.`,
      responses: {
        '200': json(
          {
            type: 'object',
            properties: {
              ...connection.properties,
              needs: {
                type: 'string',
                nullable: true,
                enum: ['close_obs', 'open_obs', 'find_obs', 'wait'],
                description:
                  'null: connected. `close_obs`: OBS is open with its WebSocket server off, which it reads only as it starts. `open_obs`: all is set, OBS is closed. `find_obs`: no OBS was ever opened on this computer. `wait`: OBS is starting',
              },
            },
          },
          'The connection, and what it still needs',
        ),
        '500': {
          description:
            'OBS elsewhere is not running or its WebSocket server is off, the password is wrong or it timed out (`error` says which, `details` the cause)',
        },
        ...errors,
      },
    },
  },
  '/api/livestream/obs/disconnect': {
    post: {
      tags,
      security,
      summary: 'Disconnect from OBS',
      description: `Every page hears \`obs_connection_status\`. ${RUN}`,
      responses: { '200': json(connection, 'The connection'), ...errors },
    },
  },
  '/api/livestream/obs/scenes': {
    get: {
      tags,
      security,
      summary: 'The scenes, in order',
      description: `With OBS connected, its new scenes are added first. ${READ}`,
      parameters: [
        {
          name: 'visible',
          in: 'query',
          description: '`true`: only the visible scenes',
          schema: { type: 'boolean' },
        },
      ],
      responses: { '200': json(scenes, 'The scenes'), ...errors },
    },
    post: {
      tags,
      security,
      summary: 'Add a scene',
      description: `A scene OBS may not have (switching to it still drives scene automation and Mixing). ${EDIT}`,
      requestBody: jsonBody({ sceneName: { type: 'string' } }, ['sceneName']),
      responses: {
        '201': json(scene, 'The scene'),
        '400': {
          description: 'sceneName is missing, or a scene has that name',
        },
        ...errors,
      },
    },
  },
  '/api/livestream/obs/scenes/sync': {
    post: {
      tags,
      security,
      summary: 'Add the scenes OBS has that the list lacks',
      description: EDIT,
      responses: {
        '200': json(scenes, 'The scenes'),
        '500': { description: 'OBS answered an error' },
        ...errors,
      },
    },
  },
  '/api/livestream/obs/scenes/{id}': {
    put: {
      tags,
      security,
      summary: 'Change a scene',
      description: `Only the given fields change. New shortcuts take effect at once. ${EDIT}`,
      parameters: [sceneId],
      requestBody: jsonBody(
        {
          displayName: scene.properties.displayName,
          isVisible: scene.properties.isVisible,
          shortcuts: scene.properties.shortcuts,
          contentTypes: scene.properties.contentTypes,
        },
        [],
      ),
      responses: {
        '200': json(scene, 'The scene'),
        ...badJson,
        '404': { description: 'No such scene' },
        ...errors,
      },
    },
    delete: {
      tags,
      security,
      summary: 'Remove a scene from the list',
      description: `OBS keeps it. Its Mixing override stays until removed there. ${EDIT}`,
      parameters: [sceneId],
      responses: {
        '200': success,
        '400': { description: 'It could not be removed' },
        ...errors,
      },
    },
  },
  '/api/livestream/obs/scenes/reorder': {
    put: {
      tags,
      security,
      summary: 'Reorder the scenes',
      description: EDIT,
      requestBody: jsonBody(
        {
          sceneIds: {
            type: 'array',
            items: { type: 'integer' },
            description: 'Scene ids in the new order',
          },
        },
        ['sceneIds'],
      ),
      responses: { '200': json(scenes, 'The scenes'), ...badJson, ...errors },
    },
  },
  '/api/livestream/obs/shortcuts': {
    get: {
      tags,
      security,
      summary: 'Every scene shortcut',
      description: READ,
      responses: {
        '200': json(
          {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                shortcut: { type: 'string' },
                sceneName: { type: 'string', description: 'Its OBS name' },
              },
            },
          },
          'The shortcuts',
        ),
        ...errors,
      },
    },
  },
  '/api/livestream/obs/scene-automation': {
    get: {
      tags,
      security,
      summary: 'Scene automation’s state',
      description: `Scene automation switches to the scene mapped to what is shown live. ${READ}`,
      responses: { '200': json(automation, 'Its state'), ...errors },
    },
    put: {
      tags,
      security,
      summary: 'Turn scene automation on or off',
      description: EDIT,
      requestBody: jsonBody({ enabled: { type: 'boolean' } }, ['enabled']),
      responses: {
        '200': json(automation, 'Its state'),
        ...badJson,
        ...errors,
      },
    },
  },
  '/api/livestream/obs/scene/{name}': {
    post: {
      tags,
      security,
      summary: 'Switch to a scene',
      description: `Church Hub’s current scene changes even when OBS lacks it (a custom scene) or is not connected; every page hears \`obs_current_scene\`. ${RUN}`,
      parameters: [
        {
          name: 'name',
          in: 'path',
          required: true,
          description: 'Its OBS name, URL-encoded',
          schema: { type: 'string' },
        },
      ],
      responses: {
        '200': json(
          {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              sceneName: { type: 'string' },
            },
          },
          'Switched',
        ),
        '500': { description: 'It could not switch' },
        ...errors,
      },
    },
  },
  '/api/livestream/obs/config': {
    get: {
      tags,
      security,
      summary: 'How Church Hub reaches OBS',
      description: `The password only with \`settings.edit\` (they copy it into OBS); others get \`passwordSet\`. ${READ}`,
      responses: { '200': json(config, 'The settings'), ...errors },
    },
    put: {
      tags,
      security,
      summary: 'Change how Church Hub reaches OBS',
      description: `Only the given fields change. The saved password is kept only for the address it was saved for: a new host or port needs the password again. ${EDIT}`,
      requestBody: jsonBody(
        {
          host: config.properties.host,
          port: config.properties.port,
          password: { type: 'string' },
          autoConnect: config.properties.autoConnect,
        },
        [],
      ),
      responses: {
        '200': json(config, 'The settings'),
        '400': {
          description:
            'Not JSON, or a new host or port without the password again',
        },
        ...errors,
      },
    },
  },
}
