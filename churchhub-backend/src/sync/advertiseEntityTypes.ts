import type { MiddlewareHandler } from 'hono'

import { ENTITY_TYPES } from './types'

/**
 * Tells clients which entity types this service takes (`X-Sync-Entity-Types`
 * on every /sync answer): an app holds back a type its service has not
 * named (an older service refuses a whole batch with one it doesn't know).
 */
export const advertiseEntityTypes: MiddlewareHandler = async (c, next) => {
  await next()
  c.res.headers.set('X-Sync-Entity-Types', ENTITY_TYPES.join(','))
}
