import { type APIRequestContext, expect, test } from '@playwright/test'

import { rawRequest } from './helpers/raw-request'

/**
 * Access links on the church network: a link that signs whoever opens it
 * in as the user picked, with their permissions, until it is deleted; many
 * per user, each deleted alone, apart from the user's own token. Only who
 * manages the users makes, lists and deletes them.
 */

interface AccessLink {
  id: string
  kind: 'cloud' | 'network'
  userId: number
  userName: string
  name: string
  url: string
  lastSeenAt: number | null
}

async function addUser(
  request: APIRequestContext,
  name: string,
  permissions: string[],
) {
  const created = await request.post('/api/users', {
    data: { name, permissions },
  })
  expect(created.ok()).toBe(true)
  const { data } = await created.json()
  return { id: data.user.id as number, token: data.token as string }
}

async function makeNetworkLink(
  request: APIRequestContext,
  userId: number,
  name = '',
) {
  const made = await request.post('/api/access-links', {
    data: { userId, name, networkOnly: true },
  })
  expect(made.status()).toBe(201)
  return (await made.json()).data as AccessLink
}

async function listLinks(request: APIRequestContext) {
  const listed = await request.get('/api/access-links')
  expect(listed.ok()).toBe(true)
  return (await listed.json()).data as AccessLink[]
}

/** Who a token signs in as, as the app asks: null when it signs in no one. */
async function whoIs(baseURL: string, token: string) {
  const me = await rawRequest(baseURL, '/api/auth/me', {
    headers: { 'X-User-Auth': token },
  })
  return (JSON.parse(me.body) as { data: { name: string } | null }).data?.name
}

const tokenOf = (link: AccessLink) =>
  new URLSearchParams(new URL(link.url).hash.slice(1)).get('t') ?? ''

/** The sign-in a device gets when its person opens the link and says yes. */
async function openLink(baseURL: string, link: AccessLink) {
  const opened = await rawRequest(baseURL, '/api/auth/link-sign-in', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: tokenOf(link), confirmed: true }),
  })
  const { data } = JSON.parse(opened.body) as { data?: { token: string } }
  return { status: opened.status, token: data?.token ?? '' }
}

test.describe('Access links on the church network', () => {
  test('an access link signs in as its user until deleted; unknown users, bad bodies and cloud links off the cloud are refused; only who manages the users makes, lists and deletes them', async ({
    request,
    baseURL,
  }) => {
    await test.step('sign in as the user until deleted, each link alone, the user’s own token untouched', async () => {
      const base = baseURL as string
      const name = `E2E Access ${Date.now()}`
      const user = await addUser(request, name, ['songs.view'])
      try {
        const phone = await makeNetworkLink(request, user.id, 'Phone')
        const laptop = await makeNetworkLink(request, user.id, 'Laptop')
        expect(phone).toMatchObject({
          kind: 'network',
          userId: user.id,
          userName: name,
          name: 'Phone',
          lastSeenAt: null,
        })
        expect(phone.url).toMatch(/^http:\/\/[^/]+\/open-link#t=acc_/)
        expect(tokenOf(phone)).not.toBe(tokenOf(laptop))

        // Listed newest first, the address built afresh, the token in it.
        const listed = await listLinks(request)
        const ours = listed.filter((link) => link.userId === user.id)
        expect(ours.map((link) => link.id)).toEqual([laptop.id, phone.id])
        expect(ours[1]?.url).toBe(phone.url)

        // Opened by the user: signed in, with a sign-in of the device's own.
        const device = await openLink(base, phone)
        expect(device.status).toBe(200)
        expect(await whoIs(base, device.token)).toBe(name)
        expect(await whoIs(base, tokenOf(phone))).toBe(name)
        expect(await whoIs(base, tokenOf(laptop))).toBe(name)

        // Deleting one signs out only its device; the other and the user's token stay.
        const deleted = await request.delete(`/api/access-links/${phone.id}`)
        expect((await deleted.json()).data).toEqual({ deleted: true })
        expect(await whoIs(base, tokenOf(phone))).toBeUndefined()
        expect(await whoIs(base, device.token)).toBeUndefined()
        expect(await whoIs(base, tokenOf(laptop))).toBe(name)
        expect(await whoIs(base, user.token)).toBe(name)
        expect((await openLink(base, phone)).status).toBe(401)
        expect(
          (await listLinks(request)).some((link) => link.id === phone.id),
        ).toBe(false)
        expect(
          (await request.delete(`/api/access-links/${phone.id}`)).status(),
        ).toBe(404)

        // A deactivated user's links sign in no one.
        await request.put(`/api/users/${user.id}`, {
          data: { isActive: false },
        })
        expect(await whoIs(base, tokenOf(laptop))).toBeUndefined()
      } finally {
        await request.delete(`/api/users/${user.id}`)
      }
      // A removed user's links are gone from the list.
      expect(
        (await listLinks(request)).some((link) => link.userId === user.id),
      ).toBe(false)
    })
    await test.step('refuses an unknown user, a bad body, and a cloud link while the church is off the cloud', async () => {
      const unknown = await request.post('/api/access-links', {
        data: { userId: 999_999, networkOnly: true },
      })
      expect(unknown.status()).toBe(404)
      const bad = await request.post('/api/access-links', {
        data: { userId: 'me' },
      })
      expect(bad.status()).toBe(400)

      const user = await addUser(request, `E2E No Cloud ${Date.now()}`, [
        'songs.view',
      ])
      try {
        const cloud = await request.post('/api/access-links', {
          data: { userId: user.id },
        })
        expect(cloud.status()).toBe(409)
        expect((await cloud.json()).code).toBe('not_connected')
      } finally {
        await request.delete(`/api/users/${user.id}`)
      }
    })
    await test.step('only who manages the users makes, lists and deletes them', async () => {
      const base = baseURL as string
      const viewer = await addUser(request, `E2E Viewer ${Date.now()}`, [
        'users.view',
        'displays.edit',
      ])
      try {
        const headers = { 'X-User-Auth': viewer.token }
        const listed = await rawRequest(base, '/api/access-links', { headers })
        expect(listed.status).toBe(403)
        const made = await rawRequest(base, '/api/access-links', {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: viewer.id, networkOnly: true }),
        })
        expect(made.status).toBe(403)
      } finally {
        await request.delete(`/api/users/${viewer.id}`)
      }
    })
  })
})

test.describe('Access links never lift anyone above their maker', () => {
  test('a manager of users gives access only as someone holding no permission they lack', async ({
    request,
    baseURL,
  }) => {
    const base = baseURL as string
    const stamp = Date.now()
    const manager = await addUser(request, `E2E Manager ${stamp}`, [
      'users.view',
      'users.edit',
      'songs.view',
    ])
    const singer = await addUser(request, `E2E Singer ${stamp}`, ['songs.view'])
    const operator = await addUser(request, `E2E Operator ${stamp}`, [
      'songs.view',
      'displays.edit',
    ])
    const asManager = (userId: number) =>
      rawRequest(base, '/api/access-links', {
        method: 'POST',
        headers: {
          'X-User-Auth': manager.token,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ userId, networkOnly: true }),
      })
    try {
      const below = await asManager(singer.id)
      expect(below.status).toBe(201)
      const made = JSON.parse(below.body).data as AccessLink

      for (const userId of [operator.id, 1]) {
        const above = await asManager(userId)
        expect(above.status).toBe(403)
        expect(JSON.parse(above.body).code).toBe('not_allowed')
      }
      await request.delete(`/api/access-links/${made.id}`)
    } finally {
      for (const user of [manager, singer, operator]) {
        await request.delete(`/api/users/${user.id}`)
      }
    }
  })
})
