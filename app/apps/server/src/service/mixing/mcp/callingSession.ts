import { AsyncLocalStorage } from 'node:async_hooks'

import type { ToolCaller } from './types'

const session = new AsyncLocalStorage<string | null>()

/** Runs a tool's work as its caller's Church Hub session, whatever it starts included. */
export function runInSession<T>(
  { sessionId }: Pick<ToolCaller, 'sessionId'>,
  work: () => T,
): T {
  return session.run(sessionId ?? null, work)
}

/** The Church Hub session (terminal tab) whose agent's tool runs now; null outside one. */
export const callingSession = (): string | null => session.getStore() ?? null
