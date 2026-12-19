import { z } from 'zod'

import { deleteSongHostFx } from '../../hostfx/songs/deleteSongHostFx'
import { saveSongHostFx } from '../../hostfx/songs/saveSongHostFx'
import { songOf } from '../../hostfx/songs/songOf'
import { defineTool } from '../../mcp/defineTool'

export const songIdArg = z
  .number()
  .int()
  .positive()
  .optional()
  .describe('The library song (its id); default: the song on screen now')

export const songSaveHostFxTool = defineTool({
  name: 'song_save_host_fx',
  description:
    "Save the host effects (the computer's plate, tempo delay, doubler…) as they are set now with a song, the way " +
    "performer_save_settings saves each singer's channel: the chain of every Host FX send (or the slots named), each effect " +
    "with its parameters, bypass and an installed plug-in's state. song_recall_host_fx sets them again when the song comes " +
    'back. `forget: true` deletes what was saved with the song.',
  input: z.object({
    songId: songIdArg,
    slotIds: z
      .array(z.string().min(1))
      .optional()
      .describe('Only these slots (host_fx_slots); default every send slot'),
    forget: z
      .boolean()
      .optional()
      .describe("Delete the song's saved Host FX instead"),
  }),
  permission: 'mixing.control',
  run: ({ songId, slotIds, forget }) => {
    if (!forget) return saveSongHostFx(songId, slotIds)
    const song = songOf(songId)
    deleteSongHostFx(song.key)
    return { song: song.title, songId: song.key, forgotten: true }
  },
})
