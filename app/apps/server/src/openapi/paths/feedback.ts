const error = (description: string) => ({
  description,
  content: {
    'application/json': {
      schema: {
        type: 'object',
        properties: { error: { type: 'string' }, code: { type: 'string' } },
      },
    },
  },
})

const text = (description?: string) => ({ type: 'string', description })

/** The sidebar's Feedback button. */
export const feedbackPaths = {
  '/api/feedback': {
    post: {
      tags: ['Feedback'],
      summary: 'Send feedback to Church Hub',
      description:
        "Relays a message, a marked-up picture of the page, or both to Church Hub's backend, which keeps them privately for its administrators. Any signed-in user may send it; at most 5 a minute and 50 a day from one network.",
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                message: text('At most 5000 characters'),
                picture: text(
                  'data:image/(jpeg|png|webp);base64,…, at most 5 MB',
                ),
                pictureNotes: {
                  type: 'array',
                  maxItems: 30,
                  items: { type: 'string', maxLength: 300 },
                  description: 'The notes placed on the picture, in order',
                },
                email: text('For a reply'),
                route: text('The page it is about'),
                viewport: text('The window size, e.g. 1920x1080'),
                osVersion: text(),
                appVersion: text(),
              },
            },
          },
        },
      },
      responses: {
        '201': { description: 'Received' },
        '400': error('Nothing to send, or an invalid field (invalid_request)'),
        '401': error('Not signed in'),
        '403': error('A projector window or a screen link, not a person'),
        '413': error('The picture is too large (too_large)'),
        '429': error('Too much feedback from this network (rate_limited)'),
        '503': error('The backend does not answer (service_unreachable)'),
      },
    },
  },
}
