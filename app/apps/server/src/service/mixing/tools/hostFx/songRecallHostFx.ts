import { z } from 'zod'

import { songIdArg } from './songSaveHostFx'
import { recallSongHostFx } from '../../hostfx/songs/recallSongHostFx'
import { undoSongRecall } from '../../hostfx/songs/undoSongRecall'
import { defineTool } from '../../mcp/defineTool'

export const songRecallHostFxTool = defineTool({
  name: 'song_recall_host_fx',
  description:
    "Set the host effects back the way they were saved with a song (song_save_host_fx): each slot's effects, parameters " +
    "(the delay's tempo too) and bypass. Changes are smoothed, safe between songs. Slots the console no longer has are listed " +
    'as missing. Returns undoId: calling again with `undo: undoId` sets the chains back as they were before the recall ' +
    "(once; effect chains aren't console changes, so osc_undo_change doesn't undo them).",
  input: z.object({
    songId: songIdArg,
    undo: z
      .string()
      .min(1)
      .optional()
      .describe(
        "A recall's undoId: set its chains back as they were before it (songId is ignored)",
      ),
  }),
  permission: 'mixing.control',
  run: async ({ songId, undo }) =>
    undo ? await undoSongRecall(undo) : await recallSongHostFx(songId),
})
