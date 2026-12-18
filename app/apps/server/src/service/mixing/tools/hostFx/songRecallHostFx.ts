import { z } from 'zod'

import { songIdArg } from './songSaveHostFx'
import { recallSongHostFx } from '../../hostfx/songs/recallSongHostFx'
import { defineTool } from '../../mcp/defineTool'

export const songRecallHostFxTool = defineTool({
  name: 'song_recall_host_fx',
  description:
    "Set the host effects back the way they were saved with a song (song_save_host_fx): each slot's effects, parameters " +
    "(the delay's tempo too) and bypass. Changes are smoothed, safe between songs. Slots the console no longer has are listed " +
    'as missing.',
  input: z.object({ songId: songIdArg }),
  permission: 'mixing.control',
  run: ({ songId }) => recallSongHostFx(songId),
})
