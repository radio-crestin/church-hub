import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { browseFolder } from '../../recordings/import/browseFolder'

export const recordingImportBrowseTool = defineTool({
  name: 'recording_import_browse',
  description:
    'Browse folders on the computer running Church Hub for a session to import: lists sub-folders, sessions (Waveform .tracktionedit, Reaper .rpp, Ableton .als), audio files, and formats that need exporting first (Studio One, Logic, Pro Tools, Cubase) with how. Starts at the home folder; also lists Music, Documents, Desktop, Downloads and mounted drives.',
  input: z.object({
    path: z
      .string()
      .optional()
      .describe('Folder to list (default: home; "~" works)'),
  }),
  permission: 'mixing.control',
  readOnly: true,
  run: ({ path }) => browseFolder(path),
})
