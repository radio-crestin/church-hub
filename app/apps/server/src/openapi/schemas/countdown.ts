import {
  COUNTDOWN_ENDINGS,
  COUNTDOWN_PLACES,
  COUNTDOWN_SIZE,
  MAX_COUNTDOWN_MINUTES,
} from '../../service/countdown/types'

export const countdownSchemas = {
  CountdownConfig: {
    type: 'object',
    description:
      "A countdown's settings: a presentation's item, or one shown from the Control Room",
    required: [
      'until',
      'title',
      'display',
      'size',
      'place',
      'atZero',
      'message',
      'fadeMusic',
    ],
    properties: {
      until: {
        type: 'string',
        enum: ['time', 'minutes'],
        description: 'With `time` or `minutes`, as named here',
      },
      time: {
        type: 'string',
        example: '10:00',
        description:
          "HH:MM, 24 hours, on the church computer's clock: the nearest one, so one just passed is over",
      },
      minutes: { type: 'integer', minimum: 1, maximum: MAX_COUNTDOWN_MINUTES },
      title: {
        type: 'string',
        description: "The words above the time; '' for none",
      },
      display: {
        type: 'string',
        enum: ['slide', 'over'],
        description:
          "A slide of its own, or over the presentation's next slides (never one shown from the Control Room)",
      },
      size: {
        type: 'number',
        minimum: COUNTDOWN_SIZE.min,
        maximum: COUNTDOWN_SIZE.max,
        description: "The height of the digits, in % of the screen's height",
      },
      place: { type: 'string', enum: [...COUNTDOWN_PLACES] },
      atZero: {
        type: 'string',
        enum: [...COUNTDOWN_ENDINGS],
        description:
          'What happens at zero: its `message` is shown, the presentation goes on (`continue`; before a web page, which never goes up by itself, 00:00 stays), the screens empty (`clear`), or 00:00 stays (`stay`)',
      },
      message: { type: 'string', description: 'Plain text' },
      fadeMusic: {
        type: 'boolean',
        description: 'The music fades out at zero',
      },
    },
  },
  ShownCountdown: {
    type: 'object',
    description:
      'The countdown on the screens: every screen counts to `endsAt` by the church computer’s clock (the WebSocket’s `pong` carries it as `now`)',
    properties: {
      itemId: {
        type: 'integer',
        nullable: true,
        description:
          "The presentation's item it is; null for one from the Control Room",
      },
      config: { $ref: '#/components/schemas/CountdownConfig' },
      endsAt: {
        type: 'integer',
        description: 'When it reaches zero, epoch ms',
      },
      pausedMs: {
        type: 'integer',
        nullable: true,
        description: 'The time left while it is paused; null while it runs',
      },
      ended: {
        type: 'string',
        enum: ['zero', 'stopped'],
        nullable: true,
        description: 'It reached zero, or was stopped; null before',
      },
    },
  },
}
