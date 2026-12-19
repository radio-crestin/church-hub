import { errorBody, json, security } from './mixing-schemas'

/** Test servers only: a recording whose writer stalls once stopped, as a disk that doesn't answer. */
export const mixingRecordingTestPaths = {
  '/api/mixing/test/recording-stall': {
    post: {
      tags: ['Mixing'],
      summary: "Stall a recording's writer (test servers only)",
      description:
        "Only on a test server (CHURCH_HUB_TEST_MIXING_HOOKS=true), 404 elsewhere; the audio process honours it only there too. Needs `mixing.control`. Once the recording is stopped, its writer stalls before its last frames (`drainMs`: the stop can't answer, and times out) or before the disk sync (`syncMs`: the stop answers, the files close later).",
      security,
      requestBody: {
        required: true,
        content: json({
          type: 'object',
          properties: {
            recordingId: {
              type: 'string',
              description: 'The recording running now when omitted',
            },
            drainMs: { type: 'integer', minimum: 0, maximum: 60000 },
            syncMs: { type: 'integer', minimum: 0, maximum: 60000 },
          },
        }),
      },
      responses: {
        '200': {
          description: 'The stall is set: `{recordingId, drainMs, syncMs}`',
          content: json({
            type: 'object',
            properties: { data: { type: 'object' } },
          }),
        },
        '409': { description: 'Nothing is recording', content: errorBody },
      },
    },
  },
}
