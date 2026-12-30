import type { APIRequestContext } from '@playwright/test'

import { runTool } from './mixing-tool'

/**
 * Cancels the checks waiting for a phone on this server. One left running,
 * by an earlier spec too, takes the form that starts a line check away.
 */
export async function cancelRunningChecks(
  request: APIRequestContext,
): Promise<void> {
  const checks = await runTool<{ id: string; status: string }[]>(
    request,
    'app_signal_sessions',
  )
  for (const { id, status } of checks) {
    if (status !== 'active') continue
    await runTool(request, 'signal_phone_update', {
      sessionId: id,
      status: 'cancelled',
    })
  }
}
