import { type APIRequestContext, expect } from '@playwright/test'

/**
 * Closes what the first start after an update shows, for a server whose
 * data is an older version's: "What's new" opens over every page.
 */
export async function closeAfterUpdateNotices(api: APIRequestContext) {
  for (const notice of ['whats-new', 'cloud-backup']) {
    const response = await api.delete(`/api/after-update/${notice}`)
    expect(response.ok(), `${notice} closed`).toBe(true)
  }
}
