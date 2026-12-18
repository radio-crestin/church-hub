import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { micTable } from '../../signal/micTable'
import { signalPageUrls } from '../../signal/sessions/signalPageUrls'
import { liveSignalSessions } from '../../signal/sessions/signalSessionStore'

export const appSignalSessionsTool = defineTool({
  name: 'app_signal_sessions',
  description:
    "For Church Hub's Mixing page (Rooms › Phone line check): the phone test-signal pages of the last three hours, newest first, each with its links, steps, current message and the table of the mics checked.",
  input: z.object({}),
  permission: 'mixing.view',
  readOnly: true,
  run: () =>
    liveSignalSessions().map((session) => ({
      id: session.id,
      title: session.title,
      status: session.status,
      signal: session.signal.kind,
      step: session.step,
      steps: session.steps.map(({ label, detail, channel, model }) => ({
        label,
        ...(detail && { detail }),
        ...(channel && { channel }),
        ...(model && { model }),
      })),
      message: session.message ?? null,
      urls: signalPageUrls(session.id),
      mics: micTable(session.results),
      createdAt: session.createdAt,
      expiresAtMs: session.expiresAtMs,
    })),
})
