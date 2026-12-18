import { z } from 'zod'

import { mediaFoldersArg, routingFromArg, takeArg } from './schemas'
import { defineTool } from '../../mcp/defineTool'
import { importContext } from '../../recordings/import/importContext'
import { scanSession } from '../../recordings/import/scanSession'
import { checkDeviceId } from '../console/checkDeviceId'
import { deviceIdArg } from '../console/schemas'

export const recordingImportScanTool = defineTool({
  name: 'recording_import_scan',
  description:
    "Read a DAW session (Waveform/Tracktion .tracktionedit, Reaper .rpp, Ableton Live .als), a folder of stems, or a multichannel WAV (X-Live / SD card, one channel per input; numbered files in a folder follow on) without importing it. Returns its tracks (stereo ones as L and R), the audio files it can't find (missing: ask the user for the folder, then scan again with mediaFolders), sample rates, warnings, and a proposed console channel per track with the reason (track name vs. the console's channel names). An archive edit with one take per service lists its takes (date, length, files, size, rate; takesSummary) and plans one, the newest unless take is given. A track recorded from the console's USB (\"In 5\") maps to what the console sends on that USB channel (its routing now): a mix there (Main L/R) is a reference, left out; mappingNotes say which channels were never recorded, a track that is the only recording of another channel's input (alternative), and whether the routing may have differed then (routingThen). Show the mapping to the user to confirm or edit, then call recording_import.",
  input: z.object({
    path: z
      .string()
      .describe(
        'The session file, stems folder or WAV on the computer running Church Hub',
      ),
    mediaFolders: mediaFoldersArg,
    deviceId: deviceIdArg,
    take: takeArg,
    routingFrom: routingFromArg,
  }),
  permission: 'mixing.control',
  readOnly: true,
  run: async ({ path, mediaFolders, deviceId, take, routingFrom }) => {
    checkDeviceId(deviceId)
    return scanSession(path, mediaFolders ?? [], await importContext(), {
      take,
      routingFrom,
    })
  },
})
