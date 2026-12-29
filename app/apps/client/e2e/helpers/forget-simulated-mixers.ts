import type { APIRequestContext } from '@playwright/test'

/** Removes the saved mixers simulated on this computer, so the specs that run after find none left. */
export async function forgetSimulatedMixers(request: APIRequestContext) {
  const { consoles } = (
    await (await request.get('/api/mixing/consoles')).json()
  ).data as { consoles: { id: string; host: string }[] }
  for (const { id, host } of consoles) {
    if (host === '127.0.0.1') await request.delete(`/api/mixing/consoles/${id}`)
  }
}
