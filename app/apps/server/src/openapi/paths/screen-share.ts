const errorResponse = (description: string) => ({
  description,
  content: {
    'application/json': {
      schema: {
        type: 'object',
        properties: { error: { type: 'string' } },
      },
    },
  },
})

export const screenSharePaths = {
  '/api/screen-share/start': {
    post: {
      tags: ['Screen Share'],
      summary: 'Start a screen share',
      description:
        'Starts a screen share (replacing any running share) and returns the ingest token the sharer sends its frames with. The share goes on the screens when its first frame arrives, so the screens keep what they show until there is something to draw. The desktop app captures natively in Rust; a browser operator captures with getDisplayMedia.',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      requestBody: {
        required: false,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                scheduleId: { type: 'integer' },
                scheduleItemIndex: { type: 'integer' },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description:
            'The share started; it goes on the screens with its first frame',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: {
                    type: 'object',
                    properties: {
                      token: {
                        type: 'string',
                        description:
                          'Send it as X-Screen-Share-Token with every frame',
                      },
                    },
                    required: ['token'],
                  },
                },
              },
            },
          },
        },
        '401': { $ref: '#/components/responses/Unauthorized' },
        '403': { $ref: '#/components/responses/Forbidden' },
      },
    },
  },
  '/api/screen-share/stop': {
    post: {
      tags: ['Screen Share'],
      summary: 'Stop the screen share',
      description:
        'Ends the share, closes every viewer stream and takes the share off the screens.',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      responses: {
        '200': {
          description: 'The presentation state after the share ended',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: { $ref: '#/components/schemas/PresentationState' },
                },
              },
            },
          },
        },
        '401': { $ref: '#/components/responses/Unauthorized' },
        '403': { $ref: '#/components/responses/Forbidden' },
      },
    },
  },
  '/api/screen-share/frame': {
    post: {
      tags: ['Screen Share'],
      summary: 'Send one frame of the share',
      description:
        'One JPEG frame from a sharer without a stream socket (a browser), relayed to every MJPEG stream. Frames stop being accepted when the share ends or other content replaces it on the screens; with no frame for 15 seconds and no stream socket open, the share ends by itself.',
      parameters: [
        {
          name: 'X-Screen-Share-Token',
          in: 'header',
          required: true,
          schema: { type: 'string' },
          description: 'The token from POST /api/screen-share/start',
        },
      ],
      requestBody: {
        required: true,
        content: {
          'image/jpeg': { schema: { type: 'string', format: 'binary' } },
        },
      },
      responses: {
        '204': { description: 'Frame accepted' },
        '403': errorResponse('Wrong ingest token'),
        '409': errorResponse('No screen share running'),
        '413': errorResponse('Empty frame, or larger than 8 MB'),
      },
    },
  },
  '/api/screen-share/ingest': {
    get: {
      tags: ['Screen Share'],
      summary: 'Stream the share (sharer)',
      description:
        'WebSocket the sharer streams the share on (the desktop app does). Binary messages, first byte the kind: 1 = decoder configuration (u16 width, u16 height big-endian, then the H.264 avcC record), 2 = video (u8 flags with bit 0 = keyframe, u64 capture time in microseconds, then one access unit in AVCC), 3 = one JPEG frame for viewers without WebCodecs, 4 = no video (no payload: the H.264 encoder failed, only JPEG follows, and the screens switch to MJPEG). The server relays them untouched and answers with JSON text: {"type":"viewers","video","mjpeg","maxWidth","maxHeight"} (who watches, and the largest viewer size in device pixels), {"type":"keyframe"} and {"type":"congested"} (a viewer dropped frames: lower the bitrate). Opening it puts the share on the screens (the desktop app sends nothing until a screen watches), and an open socket keeps the share alive.',
      parameters: [
        {
          name: 'token',
          in: 'query',
          required: true,
          schema: { type: 'string' },
          description: 'The token from POST /api/screen-share/start',
        },
        {
          name: 'video',
          in: 'query',
          required: false,
          schema: { type: 'string', enum: ['0', '1'], default: '1' },
          description:
            '0: this sharer has no H.264 encoder (Linux) and sends JPEG only; the screens then show the MJPEG stream.',
        },
      ],
      responses: {
        '101': { description: 'Switching to the WebSocket protocol' },
        '400': errorResponse('Not a WebSocket upgrade'),
        '403': errorResponse('Wrong ingest token'),
        '409': errorResponse('No screen share running'),
      },
    },
  },
  '/api/screen-share/stream': {
    get: {
      tags: ['Screen Share'],
      summary: 'Watch the share as H.264 (WebCodecs)',
      description:
        'WebSocket a screen watches the share on: the sharer\'s binary messages (see /api/screen-share/ingest) relayed untouched, after a JSON {"type":"source","video":true|false} (false: the sharer sends JPEG only, watch /api/screen-share/stream.mjpg instead). The latest decoder configuration comes first, then video from the next keyframe on; a viewer that falls behind skips to the next keyframe. The viewer sends {"type":"size","width","height"} (device pixels shown) and {"type":"keyframe"} when its decoder needs one. With `jpeg=1`, JPEG frames come in this stream too when H.264 can\'t (`h264` other than 1, or a sharer without it), one at a time: the viewer sends {"type":"next"} once it drew the last. A page behind the encrypted link watches so (docs/direct-link.md).',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      parameters: ['jpeg', 'h264'].map((name) => ({
        name,
        in: 'query',
        required: false,
        description:
          name === 'jpeg'
            ? '1: JPEG frames come in this stream'
            : 'With jpeg=1, 1: the viewer decodes H.264',
        schema: { type: 'string', enum: ['0', '1'] },
      })),
      responses: {
        '101': { description: 'Switching to the WebSocket protocol' },
        '400': errorResponse('Not a WebSocket upgrade'),
        '401': { $ref: '#/components/responses/Unauthorized' },
        '403': { $ref: '#/components/responses/Forbidden' },
        '404': errorResponse('No screen share running'),
      },
    },
  },
  '/api/screen-share/stream.mjpg': {
    get: {
      tags: ['Screen Share'],
      summary: 'Watch the screen share',
      description:
        'The share as an MJPEG stream (multipart/x-mixed-replace), for an <img> on the browser screens. It starts with the latest frame and ends when the share ends; a slow viewer skips frames instead of falling behind.',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      responses: {
        '200': {
          description: 'The live stream',
          content: {
            'multipart/x-mixed-replace': {
              schema: { type: 'string', format: 'binary' },
            },
          },
        },
        '401': { $ref: '#/components/responses/Unauthorized' },
        '403': { $ref: '#/components/responses/Forbidden' },
        '404': errorResponse('No screen share running'),
      },
    },
  },
}
