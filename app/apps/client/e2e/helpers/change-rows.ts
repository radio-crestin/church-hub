import type { APIRequestContext, Locator } from '@playwright/test'

/** The newest logged mixer change's id (0: none yet). */
export async function lastChangeId(
  request: APIRequestContext,
): Promise<number> {
  const res = await request.get('/api/mixing/changes?limit=1')
  return (await res.json()).data.changes[0]?.id ?? 0
}

/**
 * The texts of a Changes list's rows logged after `since`: a test's own, as
 * the log also keeps what earlier specs changed on the same server.
 */
export async function changeRowsSince(
  list: Locator,
  since: number,
): Promise<string[]> {
  const rows = await list.getByTestId(/^mixing-change-\d+$/).all()
  const texts: string[] = []
  for (const row of rows) {
    const id = Number((await row.getAttribute('data-testid'))?.split('-').pop())
    if (id > since) texts.push((await row.textContent()) ?? '')
  }
  return texts
}
