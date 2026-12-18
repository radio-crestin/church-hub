import { rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { type APIRequestContext, expect } from '@playwright/test'

import { TEST_DB_PATH } from '../../playwright.config'

/**
 * The practice mixer keeps its scene next to the database and reads it back
 * on every connect, so a strip renamed by one spec, or by an earlier run on
 * the same test data, would still be there for the next. Disconnecting and
 * deleting the scene makes the next connect start from the demo band (Kick
 * on ch 1, Lead Vox on ch 13, Mon Vox on bus 1).
 */
export async function resetPracticeMixer(request: APIRequestContext) {
  expect((await request.post('/api/mixing/disconnect')).ok()).toBe(true)
  rmSync(join(dirname(TEST_DB_PATH), 'mixing', 'mock', 'practice.scn'), {
    force: true,
  })
}

/** Connects the practice mixer, fresh from the demo band. */
export async function connectFreshPracticeMixer(request: APIRequestContext) {
  await resetPracticeMixer(request)
  return request.post('/api/mixing/connect', { data: { kind: 'practice' } })
}
