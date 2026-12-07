import { expect, test } from 'bun:test'
import app from '../src/index'

/** Run with `bun test` from churchhub-backend/. */
test('the sync docs page loads a pinned Scalar build', async () => {
  const response = await app.request('https://backend.test/sync/docs', {}, {})
  expect(await response.text()).toMatch(/@scalar\/api-reference@\d+\.\d+\.\d+"/)
})

test('the document names the super admin routes and the admin panel', async () => {
  const doc = (await (await app.request('https://backend.test/sync/openapi.json', {}, {})).json()) as {
    paths: Record<string, unknown>
  }
  for (const path of ['/sync/member/churches', '/sync/member/churches/{churchId}/devices', '/sync/member/libraries', '/admin', '/admin/callback', '/admin/api/audit']) {
    expect(doc.paths[path]).toBeDefined()
  }
})
