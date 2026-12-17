import {
  type DefaultAccount,
  WORSHIP_TEAM_ACCOUNT,
  WORSHIP_TEAM_LEAD_ACCOUNT,
} from '@church-hub/permissions'
import { type APIRequestContext, expect, test } from '@playwright/test'

/**
 * Signed in as the worship team, the server lets them read the songs, the
 * Bible, the presentations and the screens with what is on them, and
 * propose a change to a presentation. It refuses every change: no
 * presentation made or changed, no song, screen or Bible written, nothing
 * put on the screens, moved on or hidden. Their lead makes presentations
 * and fills them in (not delete one).
 */

const uniq = Date.now()
const userIds: number[] = []
let songId = 0
let programId = 0
let screenId = 0
let translationId = 0
let worship: APIRequestContext
let lead: APIRequestContext

test.beforeAll(async ({ playwright, request }) => {
  async function signedIn(account: DefaultAccount) {
    const created = await request.post('/api/users', {
      data: {
        name: `E2E ${account.key} ${uniq}`,
        permissions: [...account.permissions],
      },
    })
    expect(created.ok(), await created.text()).toBe(true)
    const userId = (await created.json()).data.user.id as number
    userIds.push(userId)
    const context = await playwright.request.newContext({
      baseURL: test.info().project.use.baseURL,
      storageState: { cookies: [], origins: [] },
    })
    const login = await context.post('/api/auth/login', { data: { userId } })
    expect(login.ok(), await login.text()).toBe(true)
    return context
  }
  songId = (await (await request.get('/api/songs?limit=1')).json()).data
    .songs[0].id
  const program = await request.post('/api/schedules', {
    data: { title: `E2E Worship read-only program ${uniq}` },
  })
  programId = (await program.json()).data.id
  screenId = (await (await request.get('/api/screens')).json()).data[0].id
  translationId = (await (await request.get('/api/bible/translations')).json())
    .data[0].id
  worship = await signedIn(WORSHIP_TEAM_ACCOUNT)
  lead = await signedIn(WORSHIP_TEAM_LEAD_ACCOUNT)
})

test.afterAll(async ({ request }) => {
  await worship?.dispose()
  await lead?.dispose()
  await request.delete(`/api/schedules/${programId}`).catch(() => {})
  for (const id of userIds)
    await request.delete(`/api/users/${id}`).catch(() => {})
})

test('the worship team reads everything, proposes a change to a presentation, and changes nothing', async ({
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
  await test.step('the worship team proposes adding a song instead', async () => {
    const proposed = await worship.post(
      `/api/schedules/${programId}/proposals`,
      { data: { change: { kind: 'add', item: { kind: 'song', songId } } } },
    )
    expect(proposed.status(), await proposed.text()).toBe(201)
    const { data } = await (
      await request.get(`/api/schedules/${programId}`)
    ).json()
    expect(data.items ?? []).toHaveLength(0)
  })
  await test.step('every change the worship team asks for is refused', async () => {
    const writes: [string, string, unknown?][] = [
      ['POST', '/api/schedules', { title: `E2E Worship makes ${uniq}` }],
      ['POST', '/api/schedules', { id: programId, title: 'Renamed' }],
      ['POST', `/api/schedules/${programId}/items`, { songId }],
      ['PUT', `/api/schedules/${programId}/items/reorder`, { itemIds: [] }],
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

test('the worship team lead makes a presentation and fills it in, but does not delete it', async ({
  request,
}) => {
  const created = await lead.post('/api/schedules', {
    data: { title: `E2E Worship lead makes ${uniq}` },
  })
  expect(created.status(), await created.text()).toBe(201)
  const id = (await created.json()).data.id as number
  try {
    const renamed = await lead.post('/api/schedules', {
      data: { id, title: `E2E Worship lead renamed ${uniq}` },
    })
    expect(renamed.ok(), await renamed.text()).toBe(true)
    const itemIds: number[] = []
    for (const data of [
      { songId },
      { slideType: 'announcement', slideContent: '<p>Bun venit!</p>' },
    ]) {
      const added = await lead.post(`/api/schedules/${id}/items`, { data })
      expect(added.ok(), await added.text()).toBe(true)
      itemIds.push((await added.json()).data.id)
    }
    const reordered = await lead.put(`/api/schedules/${id}/items/reorder`, {
      data: { itemIds: [...itemIds].reverse() },
    })
    expect(reordered.ok(), await reordered.text()).toBe(true)
    const removed = await lead.delete(
      `/api/schedules/${id}/items/${itemIds[0]}`,
    )
    expect(removed.ok(), await removed.text()).toBe(true)
    expect((await lead.delete(`/api/schedules/${id}`)).status()).toBe(403)
  } finally {
    await request.delete(`/api/schedules/${id}`)
  }
})
