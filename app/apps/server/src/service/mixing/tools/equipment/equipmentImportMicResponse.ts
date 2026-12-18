import { z } from 'zod'

import { fileSourceOf } from './fileSourceOf'
import { fileFields } from './profileFields'
import { importMicResponse, micReport, setMicResponse } from '../../equipment'
import { defineTool } from '../../mcp/defineTool'

export const equipmentImportMicResponseTool = defineTool({
  name: 'equipment_import_mic_response',
  description:
    "Import a mic's frequency response curve into its profile (a mic people added, or a better curve for a built-in one, which then becomes a saved copy): from an https URL, a file on this computer the person picked (its full path), or the file's text pasted with its fileName, in the same formats as calibration files (.txt/.frd/.csv \"Hz dB\" rows, .rtf, .ods, .xlsx, .zip). Absolute levels are fine: it is normalised to 0 dB at 1 kHz and thinned to at most 200 points. curveSource says where the curve comes from (the datasheet's URL and page, or who measured it). remove: true drops the curve. A file from the person's browser goes to POST /api/mixing/equipment/{micId}/response instead.",
  input: z.object({
    micId: z
      .string()
      .max(200)
      .min(1)
      .describe('Mic profile id or name (built-in or added)'),
    ...fileFields,
    curveSource: z
      .string()
      .max(5000)
      .optional()
      .describe(
        'Where the curve comes from, e.g. "Shure SM58 user guide p. 6, https://..."',
      ),
  }),
  permission: 'mixing.setup',
  run: async ({ micId, remove, curveSource, ...file }, caller) => {
    if (remove) return { profile: setMicResponse(micId, null) }
    const { mic, curve, warnings } = await importMicResponse(
      micId,
      fileSourceOf(file, caller),
      curveSource,
    )
    return {
      profile: mic,
      curve: {
        source: curve.source,
        note: curve.note,
        points: curve.points.length,
      },
      warnings,
      report: micReport(mic),
    }
  },
})
