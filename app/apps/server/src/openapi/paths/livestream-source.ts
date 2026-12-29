/**
 * Livestream › Stream source: where the stream's video comes from. OBS
 * straight to YouTube (`obs-direct`, the default), OBS through Church Hub's
 * SRT ingest (`obs-relay`) or a camera captured by Church Hub (`camera`).
 * The last two run Church Hub's FFmpeg, which sends to YouTube and writes
 * the stream's HLS.
 */
const security = [{ bearerAuth: [] }, { cookieAuth: [] }]
const tags = ['Livestream']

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

const source = {
  type: 'string',
  enum: ['obs-direct', 'obs-relay', 'camera'],
}

const camera = {
  type: 'object',
  properties: {
    videoDevice: {
      type: 'string',
      nullable: true,
      description: 'A camera id from /devices; null: the first camera',
    },
    videoDeviceName: {
      type: 'string',
      nullable: true,
      description:
        'The camera’s name, sent with `videoDevice`: what the app calls it once it is unplugged',
    },
    audioDevice: {
      type: 'string',
      nullable: true,
      description:
        'A microphone id from /devices; null: the first one; `none`: silence',
    },
    audioDeviceName: {
      type: 'string',
      nullable: true,
      description: 'The microphone’s name, sent with `audioDevice`',
    },
    resolution: { type: 'string', enum: ['720p', '1080p'] },
    fps: { type: 'integer', enum: [25, 30] },
    videoBitrateKbps: { type: 'integer', minimum: 500, maximum: 20000 },
    audioBitrateKbps: { type: 'integer', minimum: 64, maximum: 320 },
  },
}

const config = {
  type: 'object',
  properties: {
    source,
    ingestPort: {
      type: 'integer',
      minimum: 1024,
      maximum: 65535,
      description:
        'The UDP port of the SRT ingest OBS streams to (obs-relay); 1935 by default',
    },
    camera,
    ingest: {
      type: 'object',
      nullable: true,
      description:
        'With `obs-relay`: the SRT URLs OBS streams to (its Server, with an empty Stream Key), for OBS on this computer and on another. Their passphrase, the ingest key, only for `settings.edit`; without it, a caller is refused before any media. Null for the other sources.',
      properties: {
        local: {
          type: 'string',
          example:
            'srt://127.0.0.1:1935?mode=caller&passphrase=…&pbkeylen=32&latency=200000',
        },
        lan: {
          type: 'string',
          nullable: true,
          example:
            'srt://192.168.1.20:1935?mode=caller&passphrase=…&pbkeylen=32&latency=200000',
        },
      },
    },
  },
}

const device = {
  type: 'object',
  properties: {
    id: { type: 'string', description: 'What FFmpeg opens' },
    name: { type: 'string' },
  },
}

const obsSetup = {
  type: 'object',
  properties: {
    connected: { type: 'boolean', description: 'Church Hub talks to OBS' },
    obsVersion: {
      type: 'string',
      nullable: true,
      description: 'OBS’s version, when connected',
    },
    obsTooOld: {
      type: 'boolean',
      description: 'OBS is older than 28: it cannot stream to Church Hub',
    },
    usesChurchHub: {
      type: 'boolean',
      description:
        'OBS streams to Church Hub’s ingest now: this computer’s address, the port and the key',
    },
    pointsToChurchHub: {
      type: 'boolean',
      description:
        'OBS streams to a Church Hub ingest (a key Church Hub gave out), even with an older key, port or address',
    },
    canRestore: {
      type: 'boolean',
      description: 'OBS’s earlier stream destination is kept to give back',
    },
  },
}

const encoder = {
  type: 'string',
  enum: [
    'h264_videotoolbox',
    'h264_nvenc',
    'h264_qsv',
    'h264_amf',
    'h264_mf',
    'h264_vaapi',
    'libx264',
  ],
}

const captureProblem = {
  type: 'object',
  nullable: true,
  description:
    'Why the camera stream did not start or stopped; null: nothing found wrong',
  properties: {
    kind: { type: 'string', enum: ['capture'] },
    device: { type: 'string', enum: ['camera', 'microphone'] },
    reason: {
      type: 'string',
      enum: ['busy', 'missing', 'denied', 'silent', 'failed', 'none'],
      description:
        '`busy`: another program uses it; `missing`: unplugged; `denied`: the OS does not allow it; `silent`: it opens and sends nothing; `failed`: it does not open; `none`: the computer has none',
    },
    name: { type: 'string', nullable: true },
    usedBy: {
      type: 'string',
      nullable: true,
      enum: ['OBS', null],
      description: '`OBS` when OBS has this camera among its sources',
    },
  },
}

const obsProblem = {
  type: 'object',
  properties: {
    kind: { type: 'string', enum: ['obs'] },
    reason: {
      type: 'string',
      enum: [
        'not-started',
        'still-on-church-hub',
        'wrong-key',
        'keeps-dropping',
      ],
      description:
        '`not-started`: OBS streamed to Church Hub before the livestream was started; `still-on-church-hub`: the same, but the source is another one; `wrong-key`: OBS was turned away, its address holds no key or an old one; `keeps-dropping`: OBS connects, but the connection keeps breaking',
    },
  },
}

const status = {
  type: 'object',
  properties: {
    running: { type: 'boolean' },
    source: { ...source, nullable: true },
    encoder: {
      type: 'string',
      nullable: true,
      description: 'The video encoder; `copy` for the relay (no re-encoding)',
    },
    receiving: {
      type: 'boolean',
      description: 'OBS is connected (relay); the camera gives frames',
    },
    youtube: {
      type: 'boolean',
      description: 'YouTube gets the stream; else HLS only',
    },
    fps: { type: 'number', nullable: true },
    restarts: { type: 'integer' },
    error: {
      type: 'string',
      nullable: true,
      description: 'FFmpeg’s own words; `problem` says it plainly',
    },
    problem: {
      description:
        'What is wrong with OBS’s stream now (`obs-relay`), or why the camera’s stopped, as the Live Stream page says it; null: nothing known',
      nullable: true,
      oneOf: [obsProblem, captureProblem],
    },
    configuredSource: source,
  },
}

const live = {
  '409': { description: 'A stream runs: stop it first' },
}
const obsFailed = {
  '502': { description: 'OBS is not connected, or refused the change' },
}

export const livestreamSourcePaths = {
  '/api/livestream/source/config': {
    get: {
      tags,
      security,
      summary: 'The Stream source settings',
      description: 'Needs `livestream.use` or `settings.view`.',
      responses: { '200': json(config, 'The settings'), ...errors },
    },
    put: {
      tags,
      security,
      summary: 'Change the Stream source settings',
      description:
        'Any of the fields, `camera` by field. A new `ingestPort` also reaches an OBS set to stream to Church Hub. Needs `settings.edit`; refused while a stream runs.',
      requestBody: {
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                source,
                ingestPort: config.properties.ingestPort,
                camera,
              },
            },
          },
        },
      },
      responses: {
        '200': json(config, 'The settings saved'),
        '400': { description: 'A wrong value (the message names it)' },
        ...live,
        ...errors,
      },
    },
  },
  '/api/livestream/source/ingest-key': {
    post: {
      tags,
      security,
      summary: 'Make a new ingest stream key',
      description:
        'An OBS set to stream to Church Hub gets the new key too; any other OBS must be given it by hand. Needs `settings.edit`; refused while a stream runs.',
      responses: {
        '200': json(config, 'The settings, with the new key'),
        ...live,
        ...errors,
      },
    },
  },
  '/api/livestream/source/devices': {
    get: {
      tags,
      security,
      summary: 'The cameras and microphones FFmpeg can capture',
      description:
        'As the OS lists them (AVFoundation, DirectShow, V4L2 and PulseAudio). Needs `livestream.use` or `settings.view`.',
      responses: {
        '200': json(
          {
            type: 'object',
            properties: {
              video: { type: 'array', items: device },
              audio: { type: 'array', items: device },
            },
          },
          'The devices',
        ),
        ...errors,
      },
    },
  },
  '/api/livestream/source/encoder': {
    get: {
      tags,
      security,
      summary: 'The video encoder the camera source uses',
      description:
        'The first hardware encoder that encodes a test clip on this computer, else libx264 (tried once per server run). Needs `livestream.use` or `settings.view`.',
      responses: {
        '200': json(
          {
            type: 'object',
            properties: { encoder, hardware: { type: 'boolean' } },
          },
          'The encoder',
        ),
        ...errors,
      },
    },
  },
  '/api/livestream/source/status': {
    get: {
      tags,
      security,
      summary: 'The relay or camera stream now',
      description: 'Needs `livestream.use` or `settings.view`.',
      responses: { '200': json(status, 'Its status'), ...errors },
    },
  },
  '/api/livestream/source/obs': {
    get: {
      tags,
      security,
      summary: 'Where OBS streams to',
      description: 'Needs `livestream.use` or `settings.view`.',
      responses: {
        '200': json(obsSetup, 'OBS’s setup'),
        ...obsFailed,
        ...errors,
      },
    },
  },
  '/api/livestream/source/obs/use-church-hub': {
    post: {
      tags,
      security,
      summary: 'Set OBS to stream to Church Hub',
      description:
        'After the user agreed: OBS’s current stream destination is kept (sealed, never returned; the first one only, until it is given back, and never a Church Hub one), then OBS gets a custom server, this computer’s SRT ingest with the ingest key as passphrase, and an empty Stream Key. Needs OBS 28 or newer and `settings.edit`.',
      responses: {
        '200': json(obsSetup, 'OBS’s setup now'),
        '409': {
          description: 'A stream runs (stop it first), or OBS is older than 28',
        },
        ...obsFailed,
        ...errors,
      },
    },
  },
  '/api/livestream/source/obs/restore': {
    post: {
      tags,
      security,
      summary: 'Give OBS back its own stream destination',
      description: 'The one it had before Church Hub’s. Needs `settings.edit`.',
      responses: {
        '200': json(obsSetup, 'OBS’s setup now'),
        ...live,
        ...obsFailed,
        ...errors,
      },
    },
  },
  '/api/livestream/obs/stream/start': {
    post: {
      tags,
      security,
      summary: 'Start the livestream',
      description:
        'From the Stream source picked: OBS → YouTube, OBS → Church Hub or the camera. Answers once it is live; the `stream_start_progress` WebSocket message tells each step. Refused first when OBS (if connected) sends somewhere the source does not. Needs `livestream.use` or `control_room.control`.',
      responses: {
        '200': json(
          {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              broadcast: { type: 'object', nullable: true },
            },
          },
          'It is live',
        ),
        '409': {
          description:
            'A start is under way, or a stream already runs; or it was refused (`refused`: `obs-not-on-church-hub`, `obs-still-on-church-hub`); or Stop cancelled it',
        },
        '500': {
          description:
            'It failed; `error` says why, and `problem` what is wrong with the camera or microphone',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  error: { type: 'string' },
                  problem: captureProblem,
                },
              },
            },
          },
        },
        ...errors,
      },
    },
  },
  '/api/livestream/obs/stream/stop': {
    post: {
      tags,
      security,
      summary: 'Stop the livestream',
      description:
        'Cancels a start under way at its next step, and ends what it began. A relay or camera stream stops whatever the session says. Needs `livestream.use` or `control_room.control`.',
      responses: {
        '200': json(
          { type: 'object', properties: { success: { type: 'boolean' } } },
          'Stopped',
        ),
        '500': { description: 'OBS or YouTube answered an error' },
        ...errors,
      },
    },
  },
}
