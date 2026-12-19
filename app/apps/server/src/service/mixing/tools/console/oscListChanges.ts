import { z } from 'zod'

import { listChanges } from '../../changes/log/listChanges'
import { requireMixerId } from '../../changes/log/requireMixerId'
import { stripFilterKey } from '../../changes/log/stripFilterKey'
import type { ChangeSource } from '../../changes/types'
import { MixingInputError } from '../../console/mixingErrors'
import { defineTool } from '../../mcp/defineTool'

/** Church Hub's sources, and AI Mixing's names for the same: agent = ai, app = operator, external = console. */
const SOURCES = {
  ai: 'ai',
  operator: 'operator',
  automation: 'automation',
  undo: 'undo',
  console: 'console',
  agent: 'ai',
  app: 'operator',
  external: 'console',
} as const satisfies Record<string, ChangeSource>

function sinceMs(since: string): number {
  const ms = Date.parse(since)
  if (Number.isNaN(ms)) {
    throw new MixingInputError(
      `since is not a time: "${since}". Use an ISO time such as 2026-12-19T10:00:00Z`,
    )
  }
  return ms
}

export const oscListChangesTool = defineTool({
  name: 'osc_list_changes',
  description:
    'Every change to the console, newest first, whoever made it: an agent (source "ai", with its name in `agent` and its Church Hub session in `sessionId`), a person in Church Hub ("operator"), the default mix and its scene or song overrides ("automation"), an undo ("undo"), and anyone on the desk itself or in another app such as X32-Edit ("console"). Each has its time, the parameter, before → after, the reason, and whether it was applied or skipped (and why: locked, protected, step_too_large, rate_limited); `groupId` ties a change set together, `undoneBy` says it was undone. Filter by agent, session, source, strip, time and mixer: to see what the engineer changed since you last looked, source ["console", "operator"] and since. Page back with `before` (the `nextBefore` of the last page).',
  input: z.object({
    deviceId: z
      .string()
      .min(1)
      .optional()
      .describe(
        'Only changes sent to this mixer: a saved console\'s id (device_list) or "virtual" (the broadcast mix). Omit it: every mixer\'s',
      ),
    agent: z
      .string()
      .min(1)
      .optional()
      .describe('Only this agent\'s changes, e.g. "Claude Code"'),
    sessionId: z
      .string()
      .min(1)
      .optional()
      .describe(
        "Only changes an agent made in this Church Hub session (its terminal tab's id)",
      ),
    terminalId: z
      .string()
      .min(1)
      .optional()
      .describe(
        "Only changes made from this terminal tab of Mixing › Agents. In Church Hub an agent's session is its terminal tab, so this is the same id as sessionId (AI Mixing's name for it)",
      ),
    source: z
      .array(z.enum(Object.keys(SOURCES) as [keyof typeof SOURCES]))
      .min(1)
      .optional()
      .describe(
        'Only changes made by these: "ai" (an agent), "operator" (a person in Church Hub), "automation", "undo", "console" (on the desk or in another app). AI Mixing\'s "agent", "app" and "external" are taken as ai, operator and console',
      ),
    strip: z
      .string()
      .min(1)
      .optional()
      .describe(
        'Only this strip or kind of strip: "channel:3" or "ch/03", "channel" or "ch" (every channel and its sends), "bus:1", "main"',
      ),
    since: z
      .string()
      .min(1)
      .optional()
      .describe('Only changes at or after this ISO time'),
    limit: z
      .number()
      .int()
      .min(1)
      .max(5000)
      .default(300)
      .describe('At most this many changes'),
    before: z
      .number()
      .int()
      .optional()
      .describe(
        "Only changes older than this id: the previous page's `nextBefore`",
      ),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({
    deviceId,
    agent,
    sessionId,
    terminalId,
    source,
    strip,
    since,
    limit,
    before,
  }) => {
    const sessions = [sessionId, terminalId].filter((id) => id !== undefined)
    if (sessions.length === 2 && sessionId !== terminalId) {
      throw new MixingInputError(
        'sessionId and terminalId name the same Church Hub session: pass one, or the same id',
      )
    }
    return listChanges({
      limit,
      before,
      mixers: deviceId ? [requireMixerId(deviceId)] : undefined,
      agents: agent ? [agent] : undefined,
      sessions: sessions.length > 0 ? [sessions[0] as string] : undefined,
      sources: source ? [...new Set(source.map((s) => SOURCES[s]))] : undefined,
      targets: strip ? [stripFilterKey(strip)] : undefined,
      since: since === undefined ? undefined : sinceMs(since),
    })
  },
})
