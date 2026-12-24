import {
  FEEDBACK_KEPT_DAYS,
  MESSAGE_MAX_LENGTH,
  PICTURE_NOTE_MAX_LENGTH,
  PICTURE_NOTES_MAX_COUNT,
  SHORT_FIELD_MAX_LENGTH,
} from './constants'

const error = (description: string) => ({
  description,
  content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
})
const short = { type: 'string', maxLength: SHORT_FIELD_MAX_LENGTH }

/** The OpenAPI path of the app's Feedback button, merged into the service's document (sync/openapi.ts). */
export const feedbackOpenApiPaths = {
  '/feedback': {
    post: {
      tags: ['Feedback'],
      summary: 'Send feedback: a message, a marked-up picture of the page, or both',
      description: `Kept for ${FEEDBACK_KEPT_DAYS} days in the private backup bucket and read only in the admin panel; never published. Rate limited per IP: FEEDBACK_RATE_LIMIT_PER_MINUTE (default 5) and FEEDBACK_RATE_LIMIT_PER_DAY (default 50).`,
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                message: { type: 'string', maxLength: MESSAGE_MAX_LENGTH },
                pictureNotes: {
                  type: 'array',
                  maxItems: PICTURE_NOTES_MAX_COUNT,
                  items: { type: 'string', maxLength: PICTURE_NOTE_MAX_LENGTH },
                },
                picture: {
                  type: 'string',
                  description: 'data:image/(jpeg|png|webp);base64,…, at most 5 MB',
                },
                email: { ...short, description: 'For a reply' },
                route: short,
                viewport: short,
                osVersion: short,
                appVersion: short,
                supportId: { ...short, description: 'The id the app’s logs are stored under' },
              },
            },
          },
        },
      },
      responses: {
        '201': { description: 'Received' },
        '400': error('Nothing to send, or an invalid field (invalid_request)'),
        '413': error('Larger than 8 MB, or the picture larger than 5 MB (too_large)'),
        '429': error('Too many requests (rate_limited)'),
        '503': error('No private bucket or rate limiter here (not_configured)'),
      },
    },
  },
}
