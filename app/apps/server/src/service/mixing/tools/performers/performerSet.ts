import { performerInputSchema } from './performerInputs'
import { defineTool } from '../../mcp/defineTool'
import { setPerformer } from '../../performers'

export const performerSetTool = defineTool({
  name: 'performer_set',
  description:
    "Add a performer (give name) or change one (give id): role, voice, monitor wishes, bands, and optionally the Church Hub user they are. Fields left out stay; null clears one. Ask the user what you don't know rather than guessing a voice type or problem areas. Then put them on the stage with room_link_performer.",
  input: performerInputSchema,
  permission: 'mixing.setup',
  run: (input) => setPerformer(input),
})
