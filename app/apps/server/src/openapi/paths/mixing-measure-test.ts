import { errorBody, json, security } from './mixing-schemas'

const testOnly =
  'Only on a test server (CHURCH_HUB_TEST_MIXING_HOOKS=true), 404 elsewhere. Needs `mixing.control`.'

/** Test servers only: a measurement's routing started and put back, as measure_speakers will around each sweep. */
export const mixingMeasureTestPaths = {
  '/api/mixing/test/measure-routing': {
    post: {
      tags: ['Mixing'],
      summary: "Start a measurement's routing (test servers only)",
      description: `${testOnly} Only the speaker under test plays: the stimulus channel (labelled TEST SIG, processing off, unity) fed to its mix alone, the mix's processing off, the strips feeding it and the other speakers' mixes muted, written as one change set and recorded as pending until put back.`,
      security,
      requestBody: {
        required: true,
        content: json({
          type: 'object',
          properties: {
            roomId: { type: 'string' },
            speakerId: { type: 'string' },
            stimulusChannel: { type: 'integer' },
            kind: { type: 'string', enum: ['sweep', 'verification'] },
            micChannel: { type: 'integer' },
            muteOtherSources: { type: 'boolean' },
            source: {
              type: 'string',
              enum: ['operator', 'ai'],
              description: "Who writes: `ai` gets the assistant's safety rules",
            },
          },
          required: ['speakerId', 'stimulusChannel'],
        }),
      },
      responses: {
        '200': {
          description:
            'The routing: its change set (`groupId`), the stimulus, the feed, what was muted',
          content: json({
            type: 'object',
            properties: { data: { type: 'object' } },
          }),
        },
        '400': { description: 'Refused, nothing written', content: errorBody },
      },
    },
  },
  '/api/mixing/test/measure-routing/restore': {
    post: {
      tags: ['Mixing'],
      summary: "Put a measurement's routing back (test servers only)",
      description: `${testOnly} Undoes the routing's change set; a value moved since is refused unless forced.`,
      security,
      requestBody: {
        required: true,
        content: json({
          type: 'object',
          properties: {
            groupId: { type: 'string' },
            force: { type: 'boolean' },
          },
          required: ['groupId'],
        }),
      },
      responses: {
        '200': {
          description: 'What was put back and refused',
          content: json({
            type: 'object',
            properties: { data: { type: 'object' } },
          }),
        },
      },
    },
  },
}
