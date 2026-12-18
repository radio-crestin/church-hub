import type { APIRequestContext } from '@playwright/test'

/**
 * Waits until an agent may apply its next change set: the server lets an agent apply one
 * set per `minAiSetIntervalMs`, and an earlier spec's agent may have just used it.
 */
export async function waitForAgentWriteWindow(
  request: APIRequestContext,
): Promise<void> {
  const { limits } = (await (await request.get('/api/mixing/safety')).json())
    .data as { limits: { minAiSetIntervalMs: number } }
  const { changes } = (
    await (await request.get('/api/mixing/changes?source=ai&limit=50')).json()
  ).data as { changes: { status: string; at: number }[] }
  const lastAi = changes.find((change) => change.status === 'applied')?.at ?? 0
  const settle = lastAi + limits.minAiSetIntervalMs - Date.now()
  if (settle > 0) await new Promise((resolve) => setTimeout(resolve, settle))
}
