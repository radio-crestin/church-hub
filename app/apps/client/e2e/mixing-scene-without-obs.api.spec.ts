import { type APIRequestContext, expect, test } from '@playwright/test'

import {
  clearMixerAutomations,
  readAutomation,
  saveMixerAutomation,
} from './helpers/automations'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * A church without OBS still has scenes: the ones it creates in Church Hub.
 * Switching one in the app sets off its mixer automation, and leaving it for
 * a scene with none goes back to the normal mix (or, for what that doesn't
 * set, to what the console had before). Deleting a scene or a song keeps its
 * automation, which says what it lost, until someone who may removes it.
 */

type Request = APIRequestContext

interface Strip {
  on: boolean
  level: number
}

const STAMP = Date.now()
const SERMON = `E2E Predica ${STAMP}`
const BREAK = `E2E Pauza ${STAMP}`
/** The choir, and a channel only the sermon sets. */
const CHOIR = 31
const SPARE = 32
const START: Strip = { on: true, level: -10 }

const on = (number: number, value: boolean) => ({
  target: { kind: 'channel', number },
  param: 'on',
  value,
})
const level = (number: number, value: number) => ({
  target: { kind: 'channel', number },
  param: 'level',
  value,
})

const sceneIds: number[] = []

async function strip(request: Request, number: number): Promise<Strip> {
  const res = await request.get('/api/mixing/state')
  expect(res.status()).toBe(200)
  const { channels } = (await res.json()).data as { channels: Strip[] }
  const { on, level } = channels[number - 1] as Strip
  return { on, level: Math.round(level) }
}

const expectStrip = (request: Request, number: number, expected: Strip) =>
  expect.poll(() => strip(request, number)).toEqual(expected)

async function createScene(request: Request, sceneName: string) {
  const res = await request.post('/api/livestream/obs/scenes', {
    data: { sceneName },
  })
  expect(res.status()).toBe(201)
  sceneIds.push((await res.json()).data.id)
  return sceneIds.at(-1) as number
}

async function switchScene(request: Request, sceneName: string) {
  const res = await request.post(
    `/api/livestream/obs/scene/${encodeURIComponent(sceneName)}`,
  )
  expect(res.ok()).toBe(true)
}

const problemsOf = async (request: Request, id: number) =>
  (await readAutomation(request, `mixer:${id}`))?.problems

let sermonId: number

test.describe.configure({ mode: 'serial' })

test.describe('Mixing scenes without OBS', () => {
  test.beforeAll(async ({ request }) => {
    await request.post('/api/livestream/obs/disconnect')
    const status = (
      await (await request.get('/api/livestream/obs/status')).json()
    ).data
    expect(status.connected).toBe(false)

    const connected = await connectFreshPracticeMixer(request)
    expect((await connected.json()).data.state).toBe('connected')
    await clearMixerAutomations(request)
    await request.post('/api/mixing/apply', {
      data: {
        changes: [CHOIR, SPARE].flatMap((n) => [
          on(n, START.on),
          level(n, START.level),
        ]),
      },
    })
  })

  test.afterAll(async ({ request }) => {
    await clearMixerAutomations(request)
    for (const id of sceneIds) {
      await request.delete(`/api/livestream/obs/scenes/${id}`)
    }
    await request.post('/api/mixing/disconnect')
  })

  test('the sermon mutes the choir; a break with no rule brings it back to the normal mix', async ({
    request,
  }) => {
    await createScene(request, SERMON)
    await createScene(request, BREAK)
    await saveMixerAutomation(request, {
      trigger: { kind: 'always' },
      values: [on(CHOIR, true), level(CHOIR, -5)],
    })
    sermonId = await saveMixerAutomation(request, {
      trigger: { kind: 'scene', scenes: [SERMON] },
      values: [on(CHOIR, false), level(SPARE, -30)],
    })
    await expectStrip(request, CHOIR, { on: true, level: -5 })

    await switchScene(request, SERMON)
    await expectStrip(request, CHOIR, { on: false, level: -5 })
    await expectStrip(request, SPARE, { on: true, level: -30 })
    await switchScene(request, BREAK)
    // The choir: the normal mix's value. The spare channel: as it was.
    await expectStrip(request, CHOIR, { on: true, level: -5 })
    await expectStrip(request, SPARE, START)
  })

  test('a deleted scene keeps its automation, flagged, until someone who may removes it', async ({
    request,
    baseURL,
  }) => {
    const user = await request.post('/api/users', {
      data: {
        name: `E2E scenes only ${STAMP}`,
        permissions: ['settings.view', 'settings.edit', 'mixing.view'],
      },
    })
    expect(user.ok()).toBe(true)
    const { user: created, token } = (await user.json()).data
    const as = (method: string, path: string) =>
      fetch(`${baseURL}${path}`, {
        method,
        headers: { 'X-User-Auth': token },
      })
    try {
      expect(await problemsOf(request, sermonId)).toEqual([])
      const id = sceneIds.shift() as number
      expect((await as('DELETE', `/api/livestream/obs/scenes/${id}`)).ok).toBe(
        true,
      )
      expect(await problemsOf(request, sermonId)).toEqual([
        { kind: 'lostScene', scene: SERMON },
      ])
      const path = `/api/automations/mixer/${sermonId}`
      expect((await as('DELETE', path)).status).toBe(403)

      // The scene made again under its name sets it off again.
      await createScene(request, SERMON)
      expect(await problemsOf(request, sermonId)).toEqual([])
    } finally {
      await request.delete(`/api/users/${created.id}`)
    }
  })

  test('the automation of a deleted song says so, and can still be removed', async ({
    request,
  }) => {
    const song = await request.post('/api/songs', {
      data: {
        title: `E2E Mixing gone ${STAMP}`,
        slides: [{ content: 'Only slide', sortOrder: 0 }],
      },
    })
    const songId = (await song.json()).data.id
    const id = await saveMixerAutomation(request, {
      trigger: { kind: 'song', songIds: [songId] },
      values: [level(SPARE, -20)],
    })
    await request.delete(`/api/songs/${songId}`)
    expect(await problemsOf(request, id)).toEqual([
      { kind: 'lostSong', songId },
    ])
    expect((await request.delete(`/api/automations/mixer/${id}`)).ok()).toBe(
      true,
    )
  })
})
