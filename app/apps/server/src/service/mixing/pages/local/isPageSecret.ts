import { timingSafeEqual } from 'node:crypto'

import type { Page } from '../types'

/** Whether the secret opens this page while its program serves it, compared in constant time. */
export function isPageSecret(page: Page | null, secret: string): boolean {
  const server = page?.live?.server
  if (!server || page?.live?.stoppedAt) return false
  const a = Buffer.from(secret)
  const b = Buffer.from(server.secret)
  return a.length === b.length && timingSafeEqual(a, b)
}
