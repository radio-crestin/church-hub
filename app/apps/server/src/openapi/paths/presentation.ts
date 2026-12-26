export const presentationPaths = {
  '/api/presentation/verse-loop': {
    get: {
      tags: ['Presentation'],
      summary: "Get the verse slideshow's timer",
      description:
        'How long the verse of a playing (looping or auto-advancing) verse slideshow has left; null when none plays. Changing the `bible_reading_speed` setting rescales it.',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      responses: {
        '200': {
          description: 'The running timer, or null',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: {
                    $ref: '#/components/schemas/VerseLoopTimer',
                    nullable: true,
                  },
                },
              },
            },
          },
        },
        '401': { $ref: '#/components/responses/Unauthorized' },
      },
    },
  },
  '/api/presentation/interrupted': {
    get: {
      tags: ['Presentation'],
      summary: 'Get the slide a crash took off the screens',
      description:
        'What the screens showed when Church Hub stopped without being closed, for up to 3 hours; null when it was closed normally, once anything is shown again, or once it is dismissed. Needs control_room.control.',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      responses: {
        '200': {
          description: 'The slide, or null',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: {
                    $ref: '#/components/schemas/InterruptedSlide',
                    nullable: true,
                  },
                },
              },
            },
          },
        },
        '401': { $ref: '#/components/responses/Unauthorized' },
      },
    },
    delete: {
      tags: ['Presentation'],
      summary: 'Let the interrupted slide go',
      description: 'No page offers it anymore. Needs control_room.control.',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      responses: {
        '200': { description: 'Dismissed (or none was waiting)' },
        '401': { $ref: '#/components/responses/Unauthorized' },
      },
    },
  },
  '/api/presentation/interrupted/resume': {
    post: {
      tags: ['Presentation'],
      summary: 'Put the interrupted slide back on the screens',
      description:
        'Shows it as it was, even if it was hidden; a video plays from its start. No music starts and the song is not counted again. Needs control_room.control.',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      responses: {
        '200': {
          description: 'Put back',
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
        '404': { description: 'None waits to be put back' },
      },
    },
  },
  '/api/presentation/state': {
    get: {
      tags: ['Presentation'],
      summary: 'Get presentation state',
      description:
        'Returns the current presentation state including active slide',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      responses: {
        '200': {
          description: 'Current presentation state',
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
      },
    },
    put: {
      tags: ['Presentation'],
      summary: 'Update presentation state',
      description:
        'Update the presentation state (current slide, presenting status)',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              $ref: '#/components/schemas/UpdatePresentationStateInput',
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'State updated',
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
      },
    },
  },
  '/api/presentation/stop': {
    post: {
      tags: ['Presentation'],
      summary: 'Stop presentation',
      description: 'Stop the current presentation and clear the state',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      responses: {
        '200': {
          description: 'Presentation stopped',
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
      },
    },
  },
  '/api/presentation/clear': {
    post: {
      tags: ['Presentation'],
      summary: 'Clear/hide current slide',
      description: 'Hide the current slide temporarily (can be shown again)',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      responses: {
        '200': {
          description: 'Slide hidden',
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
      },
    },
  },
  '/api/presentation/show': {
    post: {
      tags: ['Presentation'],
      summary: 'Show last displayed slide',
      description: 'Show the last displayed slide after clearing',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      responses: {
        '200': {
          description: 'Slide shown',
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
      },
    },
  },
  '/api/presentation/navigate-queue': {
    post: {
      tags: ['Presentation'],
      summary: 'Navigate queue slides',
      description: 'Navigate to next or previous slide in the queue',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['direction'],
              properties: {
                direction: {
                  type: 'string',
                  enum: ['next', 'prev'],
                  description: 'Navigation direction',
                },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Navigation result',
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
        '400': { $ref: '#/components/responses/BadRequest' },
        '401': { $ref: '#/components/responses/Unauthorized' },
      },
    },
  },
  '/api/presentation/temporary-bible': {
    post: {
      tags: ['Presentation'],
      summary: 'Present Bible verse temporarily',
      description:
        'Present a Bible verse directly (bypasses queue). Supports dual-version display with optional secondary translation.',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              $ref: '#/components/schemas/PresentTemporaryBibleInput',
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Bible verse presented',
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
        '400': { $ref: '#/components/responses/BadRequest' },
        '401': { $ref: '#/components/responses/Unauthorized' },
      },
    },
  },
  '/api/presentation/temporary-versete-tineri': {
    post: {
      tags: ['Presentation'],
      summary: 'Present Bible readings in order',
      description:
        'Present a list of Bible readings as a "Versete Biblice" slide, one at a time; navigate-temporary steps through them. With loop, they advance by themselves and start over (the slideshow of the Bible page bookmarks).',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              $ref: '#/components/schemas/PresentTemporaryVerseteTineriInput',
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Readings presented',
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
        '400': { $ref: '#/components/responses/BadRequest' },
        '401': { $ref: '#/components/responses/Unauthorized' },
      },
    },
  },
  '/api/presentation/temporary-song': {
    post: {
      tags: ['Presentation'],
      summary: 'Present song temporarily',
      description: 'Present a song directly (bypasses queue)',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              $ref: '#/components/schemas/PresentTemporarySongInput',
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Song presented',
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
        '400': { $ref: '#/components/responses/BadRequest' },
        '401': { $ref: '#/components/responses/Unauthorized' },
      },
    },
  },
  '/api/presentation/temporary-image': {
    post: {
      tags: ['Presentation'],
      summary: 'Present a gallery image',
      description:
        'Show a gallery image full screen on the displays, fit inside the screen on black (temporaryContent type image). 400 when the id is malformed or the file is not an image, 404 when it is not in the gallery. Hide or clear-temporary takes it off.',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/PresentGalleryMediaInput' },
          },
        },
      },
      responses: {
        '200': {
          description: 'Image presented',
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
        '400': { $ref: '#/components/responses/BadRequest' },
        '401': { $ref: '#/components/responses/Unauthorized' },
        '404': { $ref: '#/components/responses/NotFound' },
      },
    },
  },
  '/api/presentation/temporary-video': {
    post: {
      tags: ['Presentation'],
      summary: 'Present a gallery video',
      description:
        'Play a gallery video full screen on the displays, once, from its start (temporaryContent type video). 400 when the id is malformed or the file is not a video, 404 when it is not in the gallery. Hide or clear-temporary takes it off.',
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/PresentGalleryMediaInput' },
          },
        },
      },
      responses: {
        '200': {
          description: 'Video presented',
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
        '400': { $ref: '#/components/responses/BadRequest' },
        '401': { $ref: '#/components/responses/Unauthorized' },
        '404': { $ref: '#/components/responses/NotFound' },
      },
    },
  },
  '/api/presentation/navigate-temporary': {
    post: {
      tags: ['Presentation'],
      summary: 'Navigate within temporary content',
      description:
        "Navigate to next or previous item within temporary content (verse or song slide). A verse presented from a Bible topic steps through the topic's passages instead of its chapter, and clears the screen past the topic's last verse. Content presented as a program step moves its scheduleItemIndex along with it, so the program keeps its place.",
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              $ref: '#/components/schemas/NavigateTemporaryInput',
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Navigation result',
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
        '400': { $ref: '#/components/responses/BadRequest' },
        '401': { $ref: '#/components/responses/Unauthorized' },
      },
    },
  },
}
