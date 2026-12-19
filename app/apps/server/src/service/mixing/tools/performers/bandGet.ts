import { z } from 'zod'

import { noteLimitField } from './performerInputs'
import { defineTool } from '../../mcp/defineTool'
import { listSoundNotes } from '../../notes'
import { findPerformer, requireBand } from '../../performers'
import { NOTES } from '../notes/noteInputs'

export const bandGetTool = defineTool({
  name: 'band_get',
  description: `A band with its members, its songs (each with its own target; a Church Hub song's key and tempo come from the library) and its latest sound notes (soundNotes: the band's and its songs'). ${NOTES}`,
  input: z.object({
    bandId: z.string().max(200).min(1),
    noteLimit: noteLimitField,
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ bandId, noteLimit }) => {
    const band = requireBand(bandId)
    return {
      ...band,
      members: band.memberIds.flatMap((id) => {
        const p = findPerformer(id)
        return p ? [{ id: p.id, name: p.name, role: p.role }] : []
      }),
      soundNotes: listSoundNotes({ bandId, limit: noteLimit ?? 30 }),
    }
  },
})
