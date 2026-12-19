import { dirname, join } from 'node:path'
import { fileSceneStores, MockDriver } from '@church-hub/mixer-osc'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { clearStage } from './helpers/clear-stage'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'
import { TEST_DB_PATH } from '../playwright.config'

/**
 * Applying and undoing a console setup (CH-291) on the practice mixer's demo
 * band, each test with a plan of its own: two Applies at once write it once
 * and Undo still finds the console as it was; apply backs the whole console
 * up, locks nothing from automation and saves the named snapshot; a plan the
 * console moved away from is refused; only a room's newest setups are kept.
 *
 * The default `request` fixture is the super admin (auth.setup.ts).
 */

interface Strip {
  name: string
  on: boolean
  level: number
}

async function tool<T>(
  request: APIRequestContext,
  name: string,
  input: object,
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data: input })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data as T
}

const plan = (request: APIRequestContext) =>
  tool<{ setupId: string }>(request, 'console_setup_plan', { reorder: false })

async function channelNames(request: APIRequestContext): Promise<string[]> {
  const res = await request.get('/api/mixing/state')
  expect(res.status()).toBe(200)
  return ((await res.json()).data.channels as Strip[]).map((c) => c.name)
}

/** Someone renaming a channel on the console: another app writing the practice mixer. */
async function renameOnConsole(channel: number, name: string): Promise<void> {
  const desk = new MockDriver(
    fileSceneStores(join(dirname(TEST_DB_PATH), 'mixing', 'mock')),
  )
  await desk.connect({ ip: 'practice', port: 0 })
  try {
    await desk.setParameter(
      `/ch/${String(channel).padStart(2, '0')}/config/name`,
      name,
    )
  } finally {
    await desk.disconnect()
  }
}

test.describe('Mixing: applying and undoing a console setup', () => {
  test.beforeEach(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect((await res.json()).data.state).toBe('connected')
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
    await clearStage(request)
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
    await request.post('/api/mixing/disconnect')
  })

  test('two Applies at once write it once, and Undo puts the console back', async ({
    request,
  }) => {
    const namesBefore = await channelNames(request)
    const { setupId } = await plan(request)
    const both = await Promise.all(
      [0, 1].map(() =>
        request.post('/api/mixing/tools/console_setup_apply', {
          data: { setupId },
        }),
      ),
    )
    const statuses = both.map((r) => r.status()).sort()
    expect(statuses).toEqual([200, 400])
    const refused = both.find((r) => r.status() === 400)
    expect((await refused?.json()).error).toContain('was applied already')
    const winner = both.find((r) => r.status() === 200)
    expect((await winner?.json()).data).toMatchObject({
      status: 'applied',
      complete: true,
    })

    const undone = await tool<{ status: string }>(
      request,
      'console_setup_undo',
      { setupId },
    )
    expect(undone.status).toBe('undone')
    expect(await channelNames(request)).toEqual(namesBefore)
    // A second Undo finds nothing left to undo.
    const again = await request.post('/api/mixing/tools/console_setup_undo', {
      data: { setupId },
    })
    expect(again.status()).toBe(400)
  })

  test('apply backs the console up, locks nothing and saves the named snapshot', async ({
    request,
  }) => {
    const { setupId } = await plan(request)
    const sceneName = `E2E setup ${Date.now()}`
    const applied = await tool<{
      complete: boolean
      count: number
      backupId: number
      sceneId?: number
    }>(request, 'console_setup_apply', { setupId, sceneName })
    expect(applied.complete).toBe(true)
    expect(applied.count).toBeGreaterThan(0)

    const scenes = await request.get('/api/mixing/scenes')
    const all = (await scenes.json()).data as {
      id: number
      kind: string
      name: string
    }[]
    expect(all.find((s) => s.id === applied.backupId)).toMatchObject({
      kind: 'backup',
      name: 'Before console setup',
    })
    expect(all.find((s) => s.id === applied.sceneId)).toMatchObject({
      kind: 'snapshot',
      name: sceneName,
    })

    // A layout isn't a move to hold: automation and playbooks may still set its parameters.
    const locks = await request.get('/api/mixing/locks')
    expect((await locks.json()).data).toEqual([])

    const undone = await tool<{ backupId: number }>(
      request,
      'console_setup_undo',
      { setupId },
    )
    expect(undone.backupId).toBeGreaterThan(applied.backupId)
    const after = await request.get('/api/mixing/locks')
    expect((await after.json()).data).toEqual([])
  })

  test('a plan the console moved away from is refused: plan again', async ({
    request,
  }) => {
    const { setupId } = await plan(request)
    const setup = await tool<{
      diff: { groups: { strip: string }[] }
    }>(request, 'console_setup_get', { setupId })
    const strip = setup.diff.groups.find((g) => /^ch\/\d\d$/.test(g.strip))
    expect(strip).toBeTruthy()
    const channel = Number(strip?.strip.slice(3))
    await renameOnConsole(channel, 'Moved meanwhile')

    const stale = await request.post('/api/mixing/tools/console_setup_apply', {
      data: { setupId },
    })
    expect(stale.status()).toBe(409)
    expect((await stale.json()).error).toContain('plan again')
    // Nothing was written: the console keeps the name it was given, and the setup stays open.
    await expect
      .poll(async () => (await channelNames(request))[channel - 1])
      .toBe('Moved meanwhile')
    const still = await tool<{ status: string }>(request, 'console_setup_get', {
      setupId,
    })
    expect(still.status).toBe('proposed')
  })

  test("only a room's newest setups are kept", async ({ request }) => {
    test.setTimeout(120_000)
    const first = await plan(request)
    for (let i = 0; i < 20; i++) await plan(request)
    const gone = await request.post('/api/mixing/tools/console_setup_get', {
      data: { setupId: first.setupId },
    })
    expect(gone.status()).toBe(400)
    expect((await gone.json()).error).toContain('No console setup')
  })
})
