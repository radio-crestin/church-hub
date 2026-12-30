import type { APIRequestContext } from '@playwright/test'

/**
 * Waits until an agent may apply its next change set: the server lets an agent apply one
 * set per `minAiSetIntervalMs`, and an earlier spec's agent may have just used it. The
 * server says how long: a set that left its values as they were counts too, and no log
 * shows it.
 */
export async function waitForAgentWriteWindow(
  request: APIRequestContext,
): Promise<void> {
  const res = await request.get('/api/mixing/test/agent-write-window')
  const { waitMs } = (await res.json()).data as { waitMs: number }
  if (waitMs > 0) await new Promise((resolve) => setTimeout(resolve, waitMs))
}
