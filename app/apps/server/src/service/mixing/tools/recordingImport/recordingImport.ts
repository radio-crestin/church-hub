import { z } from 'zod'

import { mediaFoldersArg, routingFromArg, takeArg } from './schemas'
import { defineTool } from '../../mcp/defineTool'
import { importContext } from '../../recordings/import/importContext'
import { startImport } from '../../recordings/import/startImport'
import { startImports } from '../../recordings/import/startImports'
import { checkDeviceId } from '../console/checkDeviceId'
import { deviceIdArg } from '../console/schemas'

export const recordingImportTool = defineTool({
  name: 'recording_import',
  description:
    'Import a session (as recording_import_scan reads it) as a recording that plays back through the channels like one recorded here. Each track is placed on the session\'s timeline (clip positions, trims, offsets, gain, fades, gaps as silence), converted to one sample rate. A track that is a whole mono WAV from the start is used where it is (not copied) unless copy is true. An archive edit imports one take (take, default the newest) or several (takes, or "all"): each its own recording named after the session and the take\'s date. Runs in the background: the recording shows status "importing" with imported.progress in recording_list, then "done".',
  input: z.object({
    path: z.string().describe('The session file, stems folder or WAV'),
    mediaFolders: mediaFoldersArg,
    deviceId: deviceIdArg,
    take: takeArg,
    takes: z
      .union([z.array(z.string()).min(1), z.literal('all')])
      .optional()
      .describe(
        'Several takes of an archive edit, or "all": each imported as its own recording',
      ),
    routingFrom: routingFromArg,
    name: z
      .string()
      .optional()
      .describe(
        "Name for the recording (default: the session's, with the take's date for a take)",
      ),
    sampleRate: z
      .number()
      .int()
      .min(8000)
      .max(384000)
      .optional()
      .describe('Rate to import at (default: the rate most tracks are at)'),
    copy: z
      .boolean()
      .default(false)
      .describe(
        "Copy every file into Church Hub's recordings instead of using the session's files where it can",
      ),
    tracks: z
      .array(
        z.object({
          key: z
            .string()
            .describe(
              'The track\'s key from recording_import_scan ("3", "3L")',
            ),
          channel: z
            .number()
            .int()
            .min(1)
            .nullable()
            .optional()
            .describe('Console channel it plays into'),
          include: z.boolean().optional().describe('false to leave it out'),
        }),
      )
      .optional()
      .describe(
        'Changes to the proposed mapping; tracks not listed keep the proposal',
      ),
  }),
  permission: 'mixing.control',
  run: async ({
    path,
    mediaFolders,
    deviceId,
    take,
    takes,
    routingFrom,
    name,
    sampleRate,
    copy,
    tracks,
  }) => {
    checkDeviceId(deviceId)
    const context = await importContext()
    if (takes) {
      const recordings = await startImports(
        path,
        { mediaFolders, routingFrom, name, sampleRate, copy, tracks, takes },
        context,
      )
      return { status: 'importing', recordings }
    }
    const recording = await startImport(
      path,
      { mediaFolders, take, routingFrom, name, sampleRate, copy, tracks },
      context,
    )
    return { status: 'importing', recording }
  },
})
