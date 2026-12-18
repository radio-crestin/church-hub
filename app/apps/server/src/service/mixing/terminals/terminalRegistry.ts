import type { RunningSession } from './createSession'

/** The sessions running now, terminals and conversations, by id (AI Mixing's Terminals). */
export const terminalRegistry = new Map<string, RunningSession>()
