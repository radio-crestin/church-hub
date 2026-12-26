const json = (description: string, schema: object) => ({
  description,
  content: { 'application/json': { schema } },
})

const error = (description: string) =>
  json(description, {
    type: 'object',
    properties: { error: { type: 'string' } },
  })

const state = json('What the screens show now', {
  type: 'object',
  properties: { data: { $ref: '#/components/schemas/PresentationState' } },
})

const shared = {
  tags: ['Countdown'],
  security: [{ bearerAuth: [] }, { cookieAuth: [] }],
}

const config = { $ref: '#/components/schemas/CountdownConfig' }

const body = (schema: object) => ({
  required: true,
  content: { 'application/json': { schema } },
})

export const countdownPaths = {
  '/api/countdown': {
    post: {
      ...shared,
      summary: 'Show a countdown on its own',
      description:
        'Shows a countdown on the screens without a presentation, in place of what they show. The church turns countdowns on with the setting `presentations_countdown` (off by default); while it is off, nothing counts and the countdowns in presentations are skipped. Needs control_room.control.',
      requestBody: body({
        type: 'object',
        required: ['config'],
        properties: { config },
      }),
      responses: {
        200: state,
        400: error('Settings that do not fit'),
        403: error('Missing permission'),
        409: error('The countdown is off in Settings'),
      },
    },
    patch: {
      ...shared,
      summary: 'Change the countdown on the screens',
      description:
        "Pauses it, moves it, or gives it other settings, one of a presentation's too (its item keeps its own). Another time or other minutes start it again; where it is shown (`display`) stays. Needs control_room.control.",
      requestBody: body({
        type: 'object',
        properties: {
          paused: { type: 'boolean' },
          addSeconds: {
            type: 'number',
            description: 'More time, or less when negative',
          },
          config,
        },
      }),
      responses: {
        200: state,
        400: error('A change that does not fit'),
        403: error('Missing permission'),
        404: error('No countdown is running'),
      },
    },
    delete: {
      ...shared,
      summary: 'Take the countdown off the screens',
      description:
        "Stops it: one of its own empties the screens, one over a presentation's slides leaves them. Needs control_room.control.",
      responses: { 200: state, 403: error('Missing permission') },
    },
  },
}
