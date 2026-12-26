import { errorBody, json } from './mixing-schemas'

const token = {
  name: 'token',
  in: 'path',
  required: true,
  schema: { type: 'string' },
  description:
    "The sync test's random token (obs_sync_start's `page.path`): known only while that test is the current one.",
}

const pattern = {
  type: 'object',
  properties: {
    beepHz: { type: 'number' },
    beepMs: { type: 'number' },
    flashMs: { type: 'number' },
    offsetsMs: { type: 'array', items: { type: 'number' } },
    countdownMs: { type: 'number' },
    switchAtMs: {
      type: 'number',
      description:
        'With two sounds to measure: when to call `switch`, from the first flash',
    },
  },
}

const over = {
  description: 'Not the current sync test (over, or never started)',
  content: errorBody,
}
const refused = {
  description:
    'The test can’t take this now (already running, over, OBS refused)',
  content: errorBody,
}

const signal = (summary: string, description: string, body: object) => ({
  post: {
    tags: ['Mixing agents'],
    summary,
    description,
    security: [],
    parameters: [token],
    responses: {
      '200': { description: 'Done', content: json(body) },
      '404': over,
      '409': refused,
    },
  },
})

/**
 * The OBS camera sync's flash page for phones: public, its test's token is
 * the key. The tools themselves (obs_*) are REST twins under /api/mixing/tools.
 */
export const mixingObsSyncPaths = {
  '/obs-sync/{token}/': {
    get: {
      tags: ['Mixing agents'],
      summary: 'The camera sync flash page',
      description:
        'The flash + beep page a phone opens for a camera sync test (HTML, English or Romanian by Accept-Language). `?autostart` starts it without a tap (an OBS Browser Source). Public: the token is the key.',
      security: [],
      parameters: [token],
      responses: {
        '200': {
          description: 'The page',
          content: { 'text/html': { schema: { type: 'string' } } },
        },
        '404': over,
      },
    },
  },
  '/obs-sync/{token}/state': {
    get: {
      tags: ['Mixing agents'],
      summary: 'How the sync test went',
      description:
        'What the flash page shows when the test is over: its status, its error, and each camera’s delay (picture after sound, ms). Nothing about OBS itself.',
      security: [],
      parameters: [token],
      responses: {
        '200': {
          description: 'The test',
          content: json({
            type: 'object',
            properties: {
              status: {
                type: 'string',
                enum: [
                  'waiting',
                  'recording',
                  'analyzing',
                  'measured',
                  'failed',
                  'cancelled',
                ],
              },
              error: { type: ['string', 'null'] },
              cameras: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    delayMs: { type: 'number' },
                    problem: { type: ['string', 'null'] },
                  },
                },
              },
            },
          }),
        },
        '404': over,
      },
    },
  },
  '/obs-sync/{token}/ready': signal(
    'The flash page is about to flash',
    'OBS starts recording; the answer says go, with the pattern to play.',
    {
      type: 'object',
      properties: { go: { const: true }, pattern },
    },
  ),
  '/obs-sync/{token}/switch': signal(
    'The first round of flashes is over',
    'The mixer’s sound by its other way into OBS (straight from the mixer, or Church Hub’s mix) takes over for the second round, so one test measures both. Only when the pattern has `switchAtMs`; else nothing changes.',
    { type: 'object', properties: { ok: { const: true } } },
  ),
  '/obs-sync/{token}/done': signal(
    'The flash page showed its last flash',
    'The recording stops 2.5 s later (the slowest camera’s picture is on its way), then OBS is put back and each camera is measured.',
    { type: 'object', properties: { ok: { const: true } } },
  ),
  '/obs-sync/{token}/cancel': signal(
    'Stop the sync test',
    'The recording is thrown away and OBS is put back as it was.',
    { type: 'object', description: 'The test as it ended' },
  ),
}
