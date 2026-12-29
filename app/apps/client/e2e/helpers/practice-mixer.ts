import { existsSync, readdirSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { type APIRequestContext, expect } from '@playwright/test'

import { TEST_DB_PATH } from '../../playwright.config'

/**
 * The practice mixer keeps its scene next to the database and reads it back
 * on every connect, so a strip renamed by one spec, or by an earlier run on
 * the same test data, would still be there for the next. Disconnecting and
 * deleting the scene makes the next connect start from the demo band (Kick
 * on ch 1, Lead Vox on ch 13, Mon Vox on bus 1). The practice console saved
 * in Settings › Mixing › Devices is forgotten too, so a name given to it by a spec that
 * stopped midway ("Rehearsal desk") is not what the next connect finds.
 */
export async function resetPracticeMixer(request: APIRequestContext) {
  expect((await request.post('/api/mixing/disconnect')).ok()).toBe(true)
  await forgetSavedPracticeConsoles(request)
  // Each practice console keeps its own scene: practice.scn, practice-2.scn...
  const mock = join(dirname(TEST_DB_PATH), 'mixing', 'mock')
  const files = existsSync(mock) ? readdirSync(mock) : []
  for (const file of files.filter((f) => /^practice(-\d+)?\.scn$/.test(f))) {
    rmSync(join(mock, file), { force: true })
  }
}

/** Connects the practice mixer, fresh from the demo band. */
export async function connectFreshPracticeMixer(request: APIRequestContext) {
  await resetPracticeMixer(request)
  return request.post('/api/mixing/connect', { data: { kind: 'practice' } })
}

async function forgetSavedPracticeConsoles(request: APIRequestContext) {
  const res = await request.get('/api/mixing/consoles')
  expect(res.ok()).toBe(true)
  const { consoles } = (await res.json()).data as {
    consoles: { id: string; kind: string }[]
  }
  for (const saved of consoles.filter((c) => c.kind === 'practice')) {
    const removed = await request.delete(`/api/mixing/consoles/${saved.id}`)
    expect(removed.ok()).toBe(true)
  }
}
