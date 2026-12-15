import { type APIRequestContext, expect, test } from '@playwright/test'

import { WORSHIP_TEAM_ACCOUNT } from '../../server/src/service/users/defaultAccounts'

/**
 * Signed in as the worship team, the server lets them read the songs, the
 * Bible and the screens with what is on them, and make presentations and
 * fill them in (not delete one). It refuses every other change: no song,
 * screen or Bible written, nothing put on the screens, moved on or hidden.
 */

const uniq = Date.now()
let userId = 0
let songId = 0
let programId = 0
let screenId = 0
let translationId = 0
let worship: APIRequestContext

test.beforeAll(async ({ playwright, request }) => {
  const created = await request.post('/api/users', {
    data: {
      name: `E2E Worship read-only ${uniq}`,
      permissions: [...WORSHIP_TEAM_ACCOUNT.permissions],
    },
  })
  expect(created.ok(), await created.text()).toBe(true)
  userId = (await created.json()).data.user.id
  songId = (await (await request.get('/api/songs?limit=1')).json()).data
    .songs[0].id
  const program = await request.post('/api/schedules', {
    data: { title: `E2E Worship read-only program ${uniq}` },
  })
  programId = (await program.json()).data.id
  screenId = (await (await request.get('/api/screens')).json()).data[0].id
  translationId = (await (await request.get('/api/bible/translations')).json())
    .data[0].id

  worship = await playwright.request.newContext({
    baseURL: test.info().project.use.baseURL,
    storageState: { cookies: [], origins: [] },
  })
  const login = await worship.post('/api/auth/login', { data: { userId } })
  expect(login.ok(), await login.text()).toBe(true)
})

test.afterAll(async ({ request }) => {
  await worship?.dispose()
  await request.delete(`/api/schedules/${programId}`).catch(() => {})
  await request.delete(`/api/users/${userId}`).catch(() => {})
})

test('the worship team reads everything, fills in a presentation, and changes nothing else', async ({
  request,
}) => {
  await test.step('the worship team reads the songs, the Bible, the programs and the screens', async () => {
    for (const path of [
      `/api/songs/${songId}`,
      `/api/bible/translations/${translationId}`,
      `/api/schedules/${programId}`,
      '/api/screens',
      `/api/screens/${screenId}`,
      '/api/presentation/state',
    ]) {
      expect((await worship.get(path)).status(), path).toBe(200)
    }
  })
  await test.step('the worship team makes a presentation and fills it in', async () => {
    const created = await worship.post('/api/schedules', {
      data: { title: `E2E Worship makes ${uniq}` },
    })
    expect(created.status(), await created.text()).toBe(201)
    const id = (await created.json()).data.id as number
    try {
      const renamed = await worship.post('/api/schedules', {
        data: { id, title: `E2E Worship renamed ${uniq}` },
      })
      expect(renamed.ok(), await renamed.text()).toBe(true)
      const itemIds: number[] = []
      for (const data of [
        { songId },
        { slideType: 'announcement', slideContent: '<p>Bun venit!</p>' },
      ]) {
        const added = await worship.post(`/api/schedules/${id}/items`, { data })
        expect(added.ok(), await added.text()).toBe(true)
        itemIds.push((await added.json()).data.id)
      }
      const reordered = await worship.put(
        `/api/schedules/${id}/items/reorder`,
        {
          data: { itemIds: [...itemIds].reverse() },
        },
      )
      expect(reordered.ok(), await reordered.text()).toBe(true)
      const removed = await worship.delete(
        `/api/schedules/${id}/items/${itemIds[0]}`,
      )
      expect(removed.ok(), await removed.text()).toBe(true)
      // Deleting a presentation is not theirs.
      expect((await worship.delete(`/api/schedules/${id}`)).status()).toBe(403)
    } finally {
      await request.delete(`/api/schedules/${id}`)
    }
  })
  await test.step('every other change the worship team asks for is refused', async () => {
    const writes: [string, string, unknown?][] = [
      ['POST', '/api/songs', { title: `E2E Worship song ${uniq}`, slides: [] }],
      ['POST', '/api/songs', { id: songId, title: 'Renamed', slides: [] }],
      ['POST', '/api/songs', { id: songId, title: 'Renamed', keyLine: 'G' }],
      ['DELETE', `/api/songs/${songId}`],
      ['POST', `/api/songs/${songId}/reset-presentation-count`],
      ['DELETE', `/api/schedules/${programId}`],
      [
        'POST',
        '/api/screens',
        { name: `E2E Worship screen ${uniq}`, type: 'stage' },
      ],
      ['DELETE', `/api/screens/${screenId}`],
      ['DELETE', `/api/bible/translations/${translationId}`],
      ['POST', '/api/presentation/temporary-song', { songId }],
      ['POST', '/api/presentation/navigate-temporary', { direction: 'next' }],
      ['POST', '/api/presentation/clear-temporary'],
      ['PUT', '/api/presentation/state', { isHidden: true }],
    ]
    for (const [method, path, data] of writes) {
      const response = await worship.fetch(path, { method, data })
      expect(response.status(), `${method} ${path}`).toBe(403)
    }
  })
})
