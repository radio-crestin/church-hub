import { z } from 'zod'

import { pageIdInput } from './pageInputs'
import { MixingInputError } from '../../console/mixingErrors'
import { defineTool } from '../../mcp/defineTool'
import { requireAdminOrLocalAgent } from '../../mcp/requireAdminOrLocalAgent'
import {
  LIVE_SOURCES,
  pageSummary,
  startLocalPage,
  startPageLive,
} from '../../pages'

export const pageLiveStartTool = defineTool({
  name: 'page_live_start',
  description:
    "Make a page live, one of two ways. sources: a saved page (show it first with page_show) that the app pushes data to while it is on screen, read with churchHub.on(name, fn) or, in JSX, churchHub.useLive(name, initial): 'levels' (the meters, about 20 a second), 'state' (the mix: strips, names, mutes, faders) and 'changes' (the change log). " +
    "port and pid: a page a program on this computer serves itself on 127.0.0.1:<port> (a Python script's own web server: live meters, buttons that call its own API); pid is the process listening there, checked now and on every request, never another host. Every device (phones too) opens it through Church Hub at the returned path, whose secret is its key; use relative links only (it is served under that prefix, sent as X-Forwarded-Prefix). Give title for a new page, or id to register the same page again after a restart, keeping its link. Only an administrator or an agent on this computer may do this, as it opens a program on this computer to every device. " +
    'page_live_stop stops either; a served page also stops by itself once its process no longer listens on the port.',
  input: z.object({
    id: pageIdInput
      .optional()
      .describe(
        'The page; with sources, a saved one; with port and pid, the same served page again (default: a new one)',
      ),
    sources: z
      .array(z.enum(LIVE_SOURCES))
      .min(1)
      .optional()
      .describe('What the app pushes to the page while it is on screen'),
    title: z
      .string()
      .min(1)
      .max(120)
      .optional()
      .describe("With port and pid: the served page's title"),
    port: z
      .number()
      .int()
      .min(1)
      .max(65535)
      .optional()
      .describe('Where the program serves the page, on 127.0.0.1'),
    pid: z
      .number()
      .int()
      .positive()
      .optional()
      .describe('The process listening on that port'),
  }),
  permission: 'mixing.control',
  run: async ({ id, sources, title, port, pid }, caller) => {
    if (port === undefined && pid === undefined) {
      if (!id || !sources) {
        throw new MixingInputError(
          'Give id and sources (a saved page the app pushes data to), or port and pid (a page a program on this computer serves).',
        )
      }
      return pageSummary(startPageLive(id, sources))
    }
    if (port === undefined || pid === undefined || sources) {
      throw new MixingInputError(
        'A served page takes port and pid together, and no sources: the program sends its own data.',
      )
    }
    requireAdminOrLocalAgent(
      caller,
      'serve a page from a program on this computer',
    )
    return pageSummary(
      await startLocalPage({
        port,
        pid,
        id,
        title,
        author: { kind: caller.kind, agent: caller.agent },
      }),
    )
  },
})
