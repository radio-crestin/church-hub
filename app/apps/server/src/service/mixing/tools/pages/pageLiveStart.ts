import { z } from 'zod'

import { pageIdInput } from './pageInputs'
import { defineTool } from '../../mcp/defineTool'
import { LIVE_SOURCES, pageSummary, startPageLive } from '../../pages'

export const pageLiveStartTool = defineTool({
  name: 'page_live_start',
  description:
    "Make a saved page live (live meters, a state that follows the console): while it is on screen, the app pushes the sources you name to it, which it reads with churchHub.on(name, fn) or, in JSX, churchHub.useLive(name, initial): 'levels' (the meters, about 20 a second), 'state' (the mix: strips, names, mutes, faders) and 'changes' (the change log). Show the page first with page_show; page_live_stop stops it. " +
    "AI Mixing's live pages were served by a Python script; Church Hub pages have no network, so title, port and pid are accepted and ignored.",
  input: z.object({
    id: pageIdInput,
    sources: z
      .array(z.enum(LIVE_SOURCES))
      .min(1)
      .describe('What the app pushes to the page while it is on screen'),
    title: z.string().optional().describe('Ignored'),
    port: z.number().int().optional().describe('Ignored'),
    pid: z.number().int().optional().describe('Ignored'),
  }),
  permission: 'mixing.control',
  run: ({ id, sources }) => pageSummary(startPageLive(id, sources)),
})
