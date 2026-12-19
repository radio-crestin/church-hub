import { z } from 'zod'

import { fileSourceOf } from './fileSourceOf'
import { fileFields } from './profileFields'
import { importCalibration, setMicCalibration } from '../../equipment'
import { defineTool } from '../../mcp/defineTool'

/** How to point the mic while measuring, from how the file was made. */
function pointing(orientationDeg: number | undefined): string {
  if (orientationDeg === undefined)
    return 'Ask how the file was made (0° or 90°) if its source says so, and point the mic the same way while measuring.'
  return `Point the mic ${orientationDeg === 90 ? 'at the ceiling (90°)' : 'at the speaker (0°)'} while measuring.`
}

export const equipmentImportCalibrationTool = defineTool({
  name: 'equipment_import_calibration',
  description:
    "Import a measurement mic's calibration file into its profile: from an https URL (a maker's download link), a file on this computer the person picked (its full path), or the file's text pasted. Formats: REW/miniDSP .cal/.txt/.frd (\"freq dB [phase]\", an optional \"Sens Factor\" header and serial), .csv, .rtf, .ods, .xlsx, or a .zip holding one (orientationDeg picks the 0° or the 90° file of a pair). 20 MB at most. It is validated (increasing frequencies, at least 8 rows, corrections within ±30 dB) and normalised to one table; measurements with this mic are then corrected by it. A per-unit file (with the mic's serial) beats a generic one; importing again replaces the one before. orientationDeg is how the file was made: 0 = capsule pointing at the speaker, 90 = pointing at the ceiling; measure with the mic pointing the same way. remove: true drops the calibration. A file from the person's browser goes to POST /api/mixing/equipment/{micId}/calibration instead.",
  input: z.object({
    micId: z.string().max(200).min(1).describe('Mic profile id or name'),
    ...fileFields,
    orientationDeg: z.union([z.literal(0), z.literal(90)]).optional(),
    type: z
      .enum(['generic', 'per-unit'])
      .optional()
      .describe(
        'Found from the file when left out: a serial means per-unit, "generic" in its name generic',
      ),
    serial: z
      .string()
      .max(200)
      .optional()
      .describe(
        "The mic's serial number, for a per-unit file that does not state it",
      ),
  }),
  permission: 'mixing.setup',
  run: async (
    { micId, remove, orientationDeg, type, serial, ...file },
    caller,
  ) => {
    if (remove) return { profile: setMicCalibration(micId, null) }
    const { mic, calibration } = await importCalibration(
      micId,
      fileSourceOf(file, caller),
      { orientationDeg, type, serial },
    )
    return {
      mic: mic.name,
      calibration,
      next: pointing(calibration.orientationDeg),
    }
  },
})
