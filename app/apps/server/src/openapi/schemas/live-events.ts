import {
  LIVE_EVENT_NAMES,
  LIVE_EVENT_VERSION,
} from '../../service/live-events/types'
import { WEBHOOK_TEST_EVENT } from '../../service/webhooks/types'

const nullable = (schema: Record<string, unknown>) => ({
  ...schema,
  nullable: true,
})
const nullableRef = (name: string) => ({
  anyOf: [{ $ref: `#/components/schemas/${name}` }, { type: 'null' }],
})

/**
 * A live event: what webhooks POST and each stream's metadata/events.jsonl
 * keeps (service/live-events/types.ts).
 */
export const liveEventSchemas = {
  LiveEvent: {
    type: 'object',
    description:
      'One thing that happened live, with the stream, the presentation and the screens as they were at that moment. Church Hub’s webhook format, documented field by field in docs/webhooks.md; `metadata/events.jsonl` in each stream’s folder holds the same objects, one per line.',
    required: [
      'version',
      'id',
      'event',
      'occurredAt',
      'stream',
      'content',
      'screen',
    ],
    properties: {
      version: {
        type: 'integer',
        const: LIVE_EVENT_VERSION,
        example: LIVE_EVENT_VERSION,
        description:
          'The format’s version. Fields are only added within a version; a removal or a change of meaning raises it.',
      },
      id: {
        type: 'string',
        example: 'evt_8f14e45f-ceea-467f-a0e6-ae3c5f8e1d2b',
        description:
          'The same event in every webhook, on every retry, and in events.jsonl (also the `X-ChurchHub-Delivery` header): deduplicate by it',
      },
      event: {
        type: 'string',
        enum: [...LIVE_EVENT_NAMES, WEBHOOK_TEST_EVENT],
        description: `\`${WEBHOOK_TEST_EVENT}\` only comes from Send test in Settings › Webhooks`,
      },
      occurredAt: { type: 'string', format: 'date-time' },
      stream: { $ref: '#/components/schemas/LiveStreamInfo' },
      content: { $ref: '#/components/schemas/LiveContent' },
      screen: { $ref: '#/components/schemas/LiveScreenInfo' },
      data: {
        type: 'object',
        additionalProperties: true,
        description:
          'Extras of some events: `previous` (the LiveContent that left) on `*.hidden` and `presentation.cleared`; `scene` and `previousScene` on `obs.scene_changed`; `error` (a message) on `stream.failed`, and on `stream.stopped` when stopping met an error',
      },
    },
  },
  LiveStreamInfo: {
    type: 'object',
    description:
      'The livestream the event happened in; all null when none runs',
    properties: {
      isLive: { type: 'boolean' },
      sessionId: nullable({
        type: 'string',
        example: '4f1c09b27ae35d8816c2a90be7d3f654',
      }),
      folder: nullable({
        type: 'string',
        example: '2026-12-13_10-00_4f1c09b27ae35d8816c2a90be7d3f654',
        description: 'The stream’s folder, on this PC and in the S3 bucket',
      }),
      source: nullable({
        type: 'string',
        enum: ['obs-direct', 'obs-relay', 'camera'],
      }),
      title: nullable({ type: 'string' }),
      youtubeUrl: nullable({ type: 'string', format: 'uri' }),
      broadcastId: nullable({ type: 'string' }),
      hlsUrl: nullable({
        type: 'string',
        format: 'uri',
        description: 'The public HLS master playlist',
      }),
      startedAt: nullable({
        type: 'string',
        format: 'date-time',
        description: 'The stream’s 0:00',
      }),
      offsetMs: nullable({
        type: 'integer',
        description: 'Milliseconds since the stream’s 0:00',
      }),
    },
  },
  LiveContent: {
    type: 'object',
    description: 'What the presentation holds, and whether the screens show it',
    properties: {
      type: nullable({
        type: 'string',
        enum: [
          'song',
          'bible',
          'bible_passage',
          'versete_tineri',
          'announcement',
          'scene',
          'screen_share',
          'web_page',
          'video',
          'image',
          'deck_slide',
        ],
      }),
      kind: nullable({
        type: 'string',
        enum: ['song', 'bible', 'announcement', 'media'],
      }),
      key: nullable({
        type: 'string',
        description: 'The same for the same song, chapter or media',
      }),
      position: nullable({
        type: 'integer',
        description: 'The slide, verse or entry within it (0-based)',
      }),
      visible: {
        type: 'boolean',
        description: 'On the screens now: presenting, not hidden',
      },
      text: {
        type: 'string',
        description: 'The plain text on screen: the slide or verse',
      },
      song: nullableRef('LiveSong'),
      bible: nullableRef('LiveBible'),
      announcement: nullable({
        type: 'object',
        properties: { text: { type: 'string' } },
      }),
      media: nullableRef('LiveMedia'),
    },
  },
  LiveSong: {
    type: 'object',
    properties: {
      id: { type: 'integer' },
      title: { type: 'string' },
      number: nullable({ type: 'string', example: 'PDC 19' }),
      musicalKey: nullable({ type: 'string' }),
      slideIndex: { type: 'integer', description: '0-based' },
      slideCount: { type: 'integer' },
      slideText: { type: 'string' },
    },
  },
  LiveBible: {
    type: 'object',
    properties: {
      reference: { type: 'string', example: 'Ioan 3:16' },
      translation: { type: 'string', example: 'VDC' },
      book: { type: 'string' },
      bookCode: { type: 'string', example: 'JHN' },
      chapter: { type: 'integer' },
      verses: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            number: { type: 'integer' },
            text: { type: 'string' },
          },
        },
      },
      secondary: nullable({
        type: 'object',
        description: 'The second translation shown beside it',
        properties: {
          translation: { type: 'string' },
          text: { type: 'string' },
        },
      }),
      reader: nullable({
        type: 'string',
        description: 'Versete tineri: who reads it',
      }),
    },
  },
  LiveMedia: {
    type: 'object',
    properties: {
      type: {
        type: 'string',
        enum: [
          'scene',
          'screen_share',
          'web_page',
          'video',
          'image',
          'deck_slide',
        ],
      },
      url: nullable({ type: 'string' }),
      sceneName: nullable({ type: 'string' }),
      slideIndex: nullable({ type: 'integer' }),
      slideCount: nullable({ type: 'integer' }),
    },
  },
  LiveScreenInfo: {
    type: 'object',
    properties: {
      isPresenting: { type: 'boolean' },
      isHidden: { type: 'boolean', description: 'The screens are blanked' },
      obsScene: nullable({ type: 'string' }),
    },
  },
}
