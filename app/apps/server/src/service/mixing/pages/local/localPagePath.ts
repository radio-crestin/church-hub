import type { Page } from '../types'

/** Where every device opens a page served on this computer, under Church Hub's own address: the secret is its key. */
export const LOCAL_PAGE_PREFIX = '/api/mixing/pages/'

export function localPagePath(page: Page): string | null {
  const server = page.live?.server
  return server
    ? `${LOCAL_PAGE_PREFIX}${page.id}/local/${server.secret}/`
    : null
}
