import { errorBody, json, security } from './mixing-schemas'

const micId = {
  name: 'micId',
  in: 'path',
  required: true,
  schema: { type: 'string' },
  description:
    'The mic profile id or name: a built-in model ("shure-sm58") or a saved profile',
}

const fileName = {
  name: 'name',
  in: 'query',
  required: true,
  schema: { type: 'string' },
  description:
    'The file name; its extension picks the reader: .cal, .txt, .frd, .csv, .rtf, .ods, .xlsx or .zip',
}

const rawFile = {
  required: true,
  content: {
    'application/octet-stream': {
      schema: { type: 'string', format: 'binary' },
    },
  },
}

const refusals = {
  '400': {
    description:
      'No table in the file, a table that is not plausible, an unsupported format, or an unknown mic',
    content: errorBody,
  },
  '403': { description: 'Needs `mixing.setup`', content: errorBody },
  '413': { description: 'The file is larger than 20 MB', content: errorBody },
}

const query = (name: string, schema: object, description: string) => ({
  name,
  in: 'query',
  required: false,
  schema,
  description,
})

export const mixingEquipmentPaths = {
  '/api/mixing/equipment/{micId}/calibration': {
    post: {
      tags: ['Mixing agents'],
      summary: "Upload a measurement mic's calibration file",
      description:
        "The browser's twin of the `equipment_import_calibration` tool: the file as the raw body (20 MB at most), REW/miniDSP .cal/.txt/.frd, .csv, .rtf, .ods, .xlsx or a .zip holding one. It is validated (increasing frequencies, at least 8 rows, corrections within ±30 dB), normalised to one table and stored on the mic's profile, replacing the one before. Needs `mixing.setup`.",
      security,
      parameters: [
        micId,
        fileName,
        query(
          'orientationDeg',
          { type: 'integer', enum: [0, 90] },
          'How the file was made (0 = at the speaker, 90 = at the ceiling); picks the file of a pair in a .zip',
        ),
        query(
          'type',
          { type: 'string', enum: ['generic', 'per-unit'] },
          'Found from the file when left out (a serial means per-unit)',
        ),
        query(
          'serial',
          { type: 'string' },
          "The mic's serial, for a per-unit file that does not state it",
        ),
      ],
      requestBody: rawFile,
      responses: {
        '200': {
          description: "The mic's name and the calibration's summary",
          content: json({
            type: 'object',
            properties: {
              data: {
                type: 'object',
                properties: {
                  mic: { type: 'string' },
                  calibration: { type: 'object' },
                },
              },
            },
          }),
        },
        ...refusals,
      },
    },
  },
  '/api/mixing/equipment/{micId}/response': {
    post: {
      tags: ['Mixing agents'],
      summary: "Upload a mic's frequency response curve",
      description:
        "The browser's twin of the `equipment_import_mic_response` tool: a datasheet curve or a measurement as the raw body, in the calibration formats. It is normalised to 0 dB at 1 kHz, thinned to at most 200 points and stored on the mic's profile (a built-in model becomes a saved copy). Needs `mixing.setup`.",
      security,
      parameters: [
        micId,
        fileName,
        query(
          'curveSource',
          { type: 'string' },
          'Where the curve comes from: the datasheet URL and page, or who measured it',
        ),
      ],
      requestBody: rawFile,
      responses: {
        '200': {
          description:
            'The saved profile, the curve, warnings and the mic report (as `equipment_mic_response`)',
          content: json({
            type: 'object',
            properties: {
              data: {
                type: 'object',
                properties: {
                  profile: { type: 'object' },
                  curve: { type: 'object' },
                  warnings: { type: 'array', items: { type: 'string' } },
                  report: { type: 'object' },
                },
              },
            },
          }),
        },
        ...refusals,
      },
    },
  },
}
