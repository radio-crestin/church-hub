import { errorBody, json, security } from './mixing-schemas'

const data = (schema: object) =>
  json({ type: 'object', properties: { data: schema } })

const mixRef = {
  type: 'object',
  properties: {
    kind: { type: 'string', enum: ['main', 'bus'] },
    number: { type: 'integer', description: 'The bus, for kind bus' },
  },
}

const monitorStatus = {
  type: 'object',
  properties: {
    consoleId: {
      type: ['string', 'null'],
      description: 'null: no console is chosen',
    },
    routings: {
      type: 'array',
      description:
        'Mixes put on USB for Monitor audio (monitor_routing_apply), and whether the console still has each.',
      items: {
        type: 'object',
        properties: {
          mixKey: { type: 'string', example: 'bus-2' },
          mix: mixRef,
          label: { type: 'string', example: "Bus 2 'Iosif IEM'" },
          usbChannels: { type: 'array', items: { type: 'integer' } },
          since: { type: 'integer', description: 'Unix ms' },
          state: { type: 'string', enum: ['ok', 'lost', 'unknown'] },
          differs: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                address: { type: 'string' },
                wanted: { type: ['string', 'number'] },
                now: { type: ['string', 'number', 'null'] },
              },
            },
          },
          groupId: { type: ['string', 'null'] },
        },
      },
    },
    mixes: {
      type: 'array',
      description:
        'Main L/R and every bus, named, with the USB channels each is on now; only while connected.',
      items: {
        type: 'object',
        properties: {
          mix: mixRef,
          mixKey: { type: 'string', example: 'main' },
          label: { type: 'string', example: 'Main L/R' },
          channels: { type: 'integer', enum: [1, 2] },
          usbChannels: { type: 'array', items: { type: 'integer' } },
          held: { type: 'boolean' },
        },
      },
    },
    solo: {
      type: 'object',
      description: 'The solo loop as a mix; only with a loop, while connected.',
      properties: {
        mixKey: { type: 'string', enum: ['solo'] },
        label: { type: 'string', example: 'Solo (Ch 31-32)' },
        usbChannels: { type: 'array', items: { type: 'integer' } },
        loopChannels: { type: 'array', items: { type: 'integer' } },
        problem: { type: 'string' },
      },
    },
    virtual: {
      type: ['object', 'null'],
      description:
        "Church Hub's virtual mixer that plays, and the parts of it that can be heard alone; null: this computer has none.",
      properties: {
        id: { type: 'string', example: 'virtual' },
        name: { type: ['string', 'null'] },
        running: { type: 'boolean', description: 'Heard only while it runs' },
        parts: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              mixKey: { type: 'string', example: 'broadcast:group:Speech' },
              kind: { type: 'string', enum: ['group', 'fx', 'channel'] },
              name: { type: 'string' },
            },
          },
        },
      },
    },
    streams: {
      type: 'array',
      description: 'The mixes streaming now, and how many listen.',
      items: {
        type: 'object',
        properties: {
          mixKey: { type: 'string' },
          listeners: { type: 'integer' },
        },
      },
    },
  },
}

export const mixingMonitorPaths = {
  '/api/mixing/monitor': {
    get: {
      tags: ['Mixing'],
      summary: 'Monitor audio: the mixes',
      description:
        'The virtual mixer that plays, with or without a console; and every mix the chosen console has and where it is on USB now, the solo loop as a mix, the monitor routings saved for it, and the streams running. Route a mix with the monitor_routing_apply tool. Needs `mixing.view`.',
      security,
      responses: {
        '200': { description: 'The mixes', content: data(monitorStatus) },
      },
    },
  },
  '/api/mixing/monitor/stream': {
    get: {
      tags: ['Mixing'],
      summary: 'Monitor audio: listen to a mix (WebSocket)',
      description:
        'Upgrades to a WebSocket that streams one mix live, from the console\'s USB or Church Hub\'s own virtual mixer, whole or one part of it (a group, an effect, or one input before its fader and mute): first a JSON `{type: "start", mixKey, label, sampleRate, channels, frame}`, then each 10 ms Opus packet as a binary message. A refusal or an end is a JSON `{type: "error", code, message}` before the socket closes; `code` is noConsole, consoleChanged (the console was changed or disconnected while it played), noSoloLoop, soloNotOnUsb, noMix, notOnUsb, mixOff (the virtual mixer isn\'t running), noPart (it has no such group, effect or input), noAudioDevice, channelNotOnCard (the mix is on a USB channel the sound card does not have), cardNotOpened (the sound card is there and will not open, often held by another program), audioProcess, usbLost, released (Release took the mix off USB), lost (the console lost the routing) or refused (the listener was signed out or lost the permission while listening: checked every 3 s). It never streams from another sound card than the console\'s: a request naming `device` is refused (400). The mix streams only while someone listens. Needs `mixing.view`; one input alone, `mixing.control`.',
      security,
      parameters: [
        {
          name: 'mix',
          in: 'query',
          required: true,
          schema: { type: 'string', example: 'bus-2' },
          description:
            'main, solo, bus-N, broadcast, or one part of it: broadcast:<group|fx|channel>:<name>',
        },
        {
          name: 'token',
          in: 'query',
          required: false,
          schema: { type: 'string' },
          description:
            "The user's token, for a client that can send neither the `user_auth` cookie nor a header with a WebSocket, as on `/ws`",
        },
      ],
      responses: {
        '101': { description: 'Switching to the WebSocket' },
        '400': {
          description:
            'No such mix, a `device` named, or not a WebSocket request',
          content: errorBody,
        },
      },
    },
  },
}
