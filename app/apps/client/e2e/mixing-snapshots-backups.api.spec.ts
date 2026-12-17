import { chmodSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { MockDriver, setWorkdir } from '@church-hub/mixer-osc'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { TEST_DB_PATH } from '../playwright.config'

/**
 * The Changes view's server side on the practice mixer (CH-280): snapshots and
 * console backups (taken, on connect, diffed, restored as one change you can
 * undo, exported and imported as files), the change log's filters and net
 * diffs, locators and going back to a moment, and the console's own moves
 * logged only while someone watches, with what changed meanwhile caught up.
 */

interface Scene {
  id: number
  kind: 'snapshot' | 'backup'
  origin: string
  consoleId: string | null
  family: string
  name: string
  nodeCount: number
}

interface DiffEntry {
  target: { kind: string; number?: number }
  param: string
  address?: string
  before: unknown
  after: unknown
  count: number
  setup?: 'routing' | 'phantom' | 'console'
}

interface RestoreResult {
  planned: DiffEntry[]
  groupId: string | null
  applied: number
  failed: { address: string; error: string } | null
  partial: boolean
  held: { setup: string; count: number }[]
}

interface Change {
  id: number
  groupId: string
  source: string
  reason: string | null
  change: { target: { kind: string; number?: number }; param: string }
  after: unknown
}

const channel = (number: number) => ({ kind: 'channel', number })

async function data<T>(
  response: Promise<import('@playwright/test').APIResponse>,
  status = 200,
): Promise<T> {
  const res = await response
  expect(res.status(), await res.text()).toBe(status)
  return (await res.json()).data as T
}

async function level(request: APIRequestContext, number: number) {
  const state = await data<{ channels: { level: number }[] }>(
    request.get('/api/mixing/state'),
  )
  return state.channels[number - 1]?.level as number
}

async function setLevels(
  request: APIRequestContext,
  levels: Record<number, number>,
) {
  await data(
    request.post('/api/mixing/apply', {
      data: {
        changes: Object.entries(levels).map(([n, value]) => ({
          target: channel(Number(n)),
          param: 'level',
          value,
        })),
      },
    }),
  )
}

async function changes(
  request: APIRequestContext,
  query = '',
): Promise<Change[]> {
  return (
    await data<{ changes: Change[] }>(
      request.get(`/api/mixing/changes?limit=100${query}`),
    )
  ).changes
}

/** The practice mixer's own folder: its scene lives there. */
const practiceDir = () => join(dirname(TEST_DB_PATH), 'mixing')

/** The practice mixer as another app sees it, connected for `use`. */
async function onDesk<T>(use: (desk: MockDriver) => Promise<T>): Promise<T> {
  setWorkdir(practiceDir())
  const desk = new MockDriver()
  await desk.connect({ ip: 'practice', port: 0 })
  try {
    return await use(desk)
  } finally {
    await desk.disconnect()
  }
}

/** Someone moving a fader on the console: another app writing the practice mixer. */
async function moveOnConsole(
  address: string,
  value: number | string,
): Promise<void> {
  await onDesk((desk) => desk.setParameter(address, value))
}

/** What the console holds at `address`, read from the desk itself. */
const onConsole = (address: string) =>
  onDesk(async (desk) => (await desk.getParameter(address)).value)

/**
 * The connected console's id. Backups are checked for it alone: other specs
 * on this worker save, move and forget consoles, and those keep their own.
 */
async function activeConsoleId(request: APIRequestContext) {
  const { consoles } = await data<{
    consoles: { id: string; active: boolean }[]
  }>(request.get('/api/mixing/consoles'))
  const id = consoles.find((saved) => saved.active)?.id
  expect(id).toBeTruthy()
  return id
}

const watch = (request: APIRequestContext, seconds: number) =>
  data<{ watched: boolean }>(
    request.post('/api/mixing/watch', {
      data: { holder: 'e2e-timeline', seconds },
    }),
  )

test.describe('Mixing: the Changes view, snapshots and backups', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async ({ request }) => {
    const status = await data<{ state: string }>(
      request.post('/api/mixing/connect', { data: { kind: 'practice' } }),
    )
    expect(status.state).toBe('connected')
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
  })

  test.afterAll(async ({ request }) => {
    await watch(request, 0)
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
    await request.post('/api/mixing/disconnect')
  })

  test('connecting backs up the console once, and again only when it changed', async ({
    request,
  }) => {
    const consoleId = await activeConsoleId(request)
    const backups = async () =>
      (
        await data<Scene[]>(
          request.get(`/api/mixing/scenes?kind=backup&consoleId=${consoleId}`),
        )
      ).filter((scene) => scene.origin === 'connect')
    await expect
      .poll(async () => (await backups()).length, { timeout: 10_000 })
      .toBeGreaterThan(0)
    const [first] = await backups()
    expect(first).toMatchObject({
      kind: 'backup',
      origin: 'connect',
      family: 'x32',
    })
    expect(first?.nodeCount).toBeGreaterThan(1000)
    expect(first?.consoleId).toBe(consoleId)

    // The same console again, unchanged: no second backup.
    const count = (await backups()).length
    await request.post('/api/mixing/connect', { data: { kind: 'practice' } })
    await new Promise((resolve) => setTimeout(resolve, 1000))
    expect(await backups()).toHaveLength(count)

    // On demand.
    const made = await data<Scene>(
      request.post('/api/mixing/scenes', {
        data: { kind: 'backup', name: 'Before the service' },
      }),
      201,
    )
    expect(made).toMatchObject({ kind: 'backup', origin: 'manual' })
    const forConsole = await data<Scene[]>(
      request.get(
        `/api/mixing/scenes?kind=backup&consoleId=${first?.consoleId}`,
      ),
    )
    expect(forConsole.map((s) => s.id)).toContain(made.id)
    await data(request.delete(`/api/mixing/scenes/${made.id}`))
    await data(request.delete(`/api/mixing/scenes/${made.id}`), 404)

    // Undo brings back the same backup, not a copy: its id and origin.
    const back = await data<Scene>(
      request.post(`/api/mixing/scenes/${made.id}/undelete`),
      201,
    )
    expect(back).toMatchObject({
      id: made.id,
      origin: 'manual',
      kind: 'backup',
    })
    await data(request.post(`/api/mixing/scenes/${made.id}/undelete`), 404)
    await data(request.delete(`/api/mixing/scenes/${made.id}`))
  })

  test('the newest 20 connect backups of a console are kept', async ({
    request,
  }) => {
    const consoleId = await activeConsoleId(request)
    const connectBackups = async () =>
      (
        await data<Scene[]>(
          request.get(`/api/mixing/scenes?kind=backup&consoleId=${consoleId}`),
        )
      ).filter((scene) => scene.origin === 'connect')
    const newest = async () =>
      Math.max(0, ...(await connectBackups()).map((scene) => scene.id))
    for (let i = 0; i < 21; i++) {
      const before = await newest()
      await setLevels(request, { 16: -40 + i })
      await request.post('/api/mixing/connect', { data: { kind: 'practice' } })
      // A changed console: a new backup each time.
      await expect.poll(newest, { timeout: 5000 }).toBeGreaterThan(before)
    }
    await expect
      .poll(async () => (await connectBackups()).length, { timeout: 5000 })
      .toBe(20)
  })

  test('a snapshot is taken, renamed, compared and restored as one change you can undo', async ({
    request,
  }) => {
    await setLevels(request, { 3: -10, 4: -6 })
    const worship = await data<Scene>(
      request.post('/api/mixing/scenes', {
        data: { name: 'Worship', capture: true },
      }),
      201,
    )
    expect(worship).toMatchObject({ kind: 'snapshot', origin: 'capture' })
    const renamed = await data<Scene>(
      request.put(`/api/mixing/scenes/${worship.id}`, {
        data: { name: 'Worship set' },
      }),
    )
    expect(renamed.name).toBe('Worship set')

    await setLevels(request, { 3: -20, 4: -30 })
    const diff = await data<DiffEntry[]>(
      request.get(`/api/mixing/scenes/${worship.id}/diff?against=now`),
    )
    expect(diff).toHaveLength(2)
    expect(diff.find((e) => e.target.number === 3)).toMatchObject({
      param: 'level',
      before: -10,
      after: -20,
    })

    // A dry run writes nothing.
    const dry = await data<{ planned: DiffEntry[]; groupId: string | null }>(
      request.post(`/api/mixing/scenes/${worship.id}/restore`, {
        data: { dryRun: true },
      }),
    )
    expect(dry.planned).toHaveLength(2)
    expect(dry.groupId).toBeNull()
    expect(await level(request, 3)).toBeCloseTo(-20, 0)

    // Only channel 3.
    const one = await data<{ applied: number; groupId: string }>(
      request.post(`/api/mixing/scenes/${worship.id}/restore`, {
        data: { strips: ['ch/03'] },
      }),
    )
    expect(one.applied).toBe(1)
    expect(await level(request, 3)).toBeCloseTo(-10, 0)
    expect(await level(request, 4)).toBeCloseTo(-30, 0)

    // All of it: one group in the log, named after the snapshot.
    const all = await data<{ applied: number; groupId: string }>(
      request.post(`/api/mixing/scenes/${worship.id}/restore`),
    )
    expect(all.applied).toBe(1)
    expect(await level(request, 4)).toBeCloseTo(-6, 0)
    const group = await changes(request, `&group=${all.groupId}`)
    expect(group).toHaveLength(1)
    expect(group[0]).toMatchObject({
      source: 'operator',
      reason: 'restore:Worship set',
    })

    // Undo instead of a confirmation.
    await data(
      request.post(`/api/mixing/changes/groups/${one.groupId}/undo`, {
        data: {},
      }),
    )
    await data(
      request.post(`/api/mixing/changes/groups/${all.groupId}/undo`, {
        data: {},
      }),
    )
    expect(await level(request, 3)).toBeCloseTo(-20, 0)
    expect(await level(request, 4)).toBeCloseTo(-30, 0)
  })

  test('two snapshots compare (A/B) and a file moves between installs', async ({
    request,
  }) => {
    await setLevels(request, { 5: -12 })
    const a = await data<Scene>(
      request.post('/api/mixing/scenes', { data: { name: 'A' } }),
      201,
    )
    await setLevels(request, { 5: -3 })
    const b = await data<Scene>(
      request.post('/api/mixing/scenes', { data: { name: 'B' } }),
      201,
    )
    const ab = await data<DiffEntry[]>(
      request.get(`/api/mixing/scenes/${a.id}/diff?against=${b.id}`),
    )
    expect(ab).toEqual([
      expect.objectContaining({
        target: channel(5),
        param: 'level',
        before: -12,
        after: -3,
      }),
    ])

    const file = await request.get(`/api/mixing/scenes/${a.id}/file`)
    expect(file.status()).toBe(200)
    expect(file.headers()['content-disposition']).toContain('A.scn')
    const text = await file.text()
    expect(text.split('\n')[0]).toContain('#church-hub')

    const imported = await data<Scene>(
      request.post('/api/mixing/scenes/import', {
        data: { text, fileName: 'from-another-pc.scn' },
      }),
      201,
    )
    expect(imported).toMatchObject({
      kind: 'snapshot',
      origin: 'import',
      name: 'A',
      family: 'x32',
    })
    // Only the sound comes in: routing and the console's settings stay out.
    expect(imported.nodeCount).toBeLessThan(a.nodeCount)
    // Importing writes nothing to the console.
    expect(await level(request, 5)).toBeCloseTo(-3, 0)
    const same = await data<DiffEntry[]>(
      request.get(`/api/mixing/scenes/${imported.id}/diff?against=${a.id}`),
    )
    expect(same).toEqual([])

    // A console's own .scn (no header) is named after its file.
    const plain = await data<Scene>(
      request.post('/api/mixing/scenes/import', {
        data: {
          text: text.split('\n').slice(1).join('\n'),
          fileName: 'Sunday.scn',
          kind: 'backup',
        },
      }),
      201,
    )
    expect(plain).toMatchObject({ name: 'Sunday', kind: 'backup' })

    const bad = await request.post('/api/mixing/scenes/import', {
      data: { text: '/ch/01/mix ON -5.0 ON +0' },
    })
    expect(bad.status()).toBe(400)
  })

  test("a restore writes the sound and leaves routing and the console's settings until asked", async ({
    request,
  }) => {
    const before = {
      level: await level(request, 6),
      osc: (await onConsole('/config/osc/level')) as number,
      source: (await onConsole('/ch/06/config/source')) as number,
      output: (await onConsole('/outputs/main/01/src')) as number,
    }
    const scene = await data<Scene>(
      request.post('/api/mixing/scenes', { data: { name: 'Sound only' } }),
      201,
    )
    await setLevels(request, { 6: before.level > -20 ? -30 : -10 })
    await moveOnConsole('/config/osc/level', before.osc === -20 ? -30 : -20)
    await moveOnConsole('/ch/06/config/source', before.source === 7 ? 8 : 7)
    await moveOnConsole('/outputs/main/01/src', before.output === 5 ? 6 : 5)

    const diff = await data<DiffEntry[]>(
      request.get(`/api/mixing/scenes/${scene.id}/diff?against=now`),
    )
    const setupOf = (address: string) =>
      diff.find((entry) => entry.address === address)?.setup
    expect(setupOf('/config/osc/level')).toBe('console')
    expect(setupOf('/ch/06/config/source')).toBe('routing')
    expect(setupOf('/outputs/main/01/src')).toBe('routing')
    expect(setupOf('/ch/06/mix/fader')).toBeUndefined()
    expect(diff.some((entry) => entry.address?.startsWith('/-'))).toBe(false)

    // The sound comes back; routing and the oscillator stay, counted.
    const sound = await data<RestoreResult>(
      request.post(`/api/mixing/scenes/${scene.id}/restore`),
    )
    expect(sound.partial).toBe(false)
    expect(sound.applied).toBeGreaterThanOrEqual(1)
    expect(sound.planned.every((entry) => !entry.setup)).toBe(true)
    expect(sound.held).toEqual(
      expect.arrayContaining([
        { setup: 'routing', count: expect.any(Number) },
        { setup: 'console', count: expect.any(Number) },
      ]),
    )
    expect(await level(request, 6)).toBeCloseTo(before.level, 0)
    expect(await onConsole('/config/osc/level')).not.toBe(before.osc)
    expect(await onConsole('/ch/06/config/source')).not.toBe(before.source)
    expect(await onConsole('/outputs/main/01/src')).not.toBe(before.output)

    // Asked for by name, the setup comes back too, as one change to undo.
    const setup = await data<RestoreResult>(
      request.post(`/api/mixing/scenes/${scene.id}/restore`, {
        data: { withSetup: true },
      }),
    )
    expect(setup.held).toEqual([])
    expect(setup.groupId).toBeTruthy()
    expect(await onConsole('/config/osc/level')).toBe(before.osc)
    expect(await onConsole('/ch/06/config/source')).toBe(before.source)
    expect(await onConsole('/outputs/main/01/src')).toBe(before.output)
    await data(
      request.post(`/api/mixing/changes/groups/${setup.groupId}/undo`, {
        data: {},
      }),
    )
    expect(await onConsole('/ch/06/config/source')).not.toBe(before.source)
    await data(
      request.post(`/api/mixing/scenes/${scene.id}/restore`, {
        data: { withSetup: true },
      }),
    )
  })

  test('an import keeps only the sound of a console Church Hub knows, its name capped, at most 1 MB', async ({
    request,
  }) => {
    const scene = await data<Scene>(
      request.post('/api/mixing/scenes', { data: { name: 'Exported' } }),
      201,
    )
    const text = await (
      await request.get(`/api/mixing/scenes/${scene.id}/file`)
    ).text()
    const [head = '', ...lines] = text.split('\n')
    const header = JSON.parse(head.slice(head.indexOf('{'))) as Record<
      string,
      unknown
    >
    const withHeader = (changes: Record<string, unknown>, body = lines) =>
      [
        `${head.slice(0, head.indexOf('{'))}${JSON.stringify({ ...header, ...changes })}`,
        ...body,
      ].join('\n')

    // The console's state and settings in a file never come in.
    const extra = [
      '/-stat/solosw ON ON ON ON',
      '/-prefs/remote ON',
      '/not/a/node 1 2 3',
    ]
    const imported = await data<Scene>(
      request.post('/api/mixing/scenes/import', {
        data: {
          text: withHeader({ name: 'n'.repeat(300) }, [...lines, ...extra]),
        },
      }),
      201,
    )
    expect(imported.name).toHaveLength(120)
    const kept = await (
      await request.get(`/api/mixing/scenes/${imported.id}/file`)
    ).text()
    for (const prefix of [
      '/-stat',
      '/-prefs',
      '/not/',
      '/config/osc',
      '/outputs/',
    ]) {
      expect(kept.split('\n').some((line) => line.startsWith(prefix))).toBe(
        false,
      )
    }
    expect(kept).toContain('/ch/01/mix ')

    // A family Church Hub doesn't know is refused.
    const unknown = await request.post('/api/mixing/scenes/import', {
      data: { text: withHeader({ family: 'x99' }) },
    })
    expect(unknown.status()).toBe(400)

    // Over 1 MB: refused before it is read (the body) or kept (the file).
    const big = `${text}\n${'#'.repeat(1024 * 1024)}`
    const tooBig = await request.post('/api/mixing/scenes/import', {
      data: { text: big },
    })
    expect(tooBig.status()).toBe(413)
    const huge = await request.post('/api/mixing/scenes/import', {
      data: { text: `${big}${'#'.repeat(1024 * 1024)}` },
    })
    expect(huge.status()).toBe(413)
  })

  test('a restore the mixer stops taking answers in part, with the address it stopped at', async ({
    request,
  }) => {
    const start = await level(request, 7)
    const scene = await data<Scene>(
      request.post('/api/mixing/scenes', { data: { name: 'Unplugged' } }),
      201,
    )
    await setLevels(request, { 7: start > -20 ? -30 : -10 })
    // The practice mixer can't keep what it is sent: like a desk unplugged.
    const mock = join(practiceDir(), 'mock')
    chmodSync(mock, 0o555)
    try {
      const result = await data<RestoreResult>(
        request.post(`/api/mixing/scenes/${scene.id}/restore`),
      )
      expect(result.partial).toBe(true)
      expect(result.failed?.address).toBe('/ch/07/mix/fader')
      // Nothing was written, so nothing is logged to undo.
      expect(result.applied).toBe(0)
      expect(result.groupId).toBeNull()
    } finally {
      chmodSync(mock, 0o755)
    }
    const again = await data<RestoreResult>(
      request.post(`/api/mixing/scenes/${scene.id}/restore`),
    )
    expect(again.partial).toBe(false)
    expect(again.groupId).toBeTruthy()
    expect(await level(request, 7)).toBeCloseTo(start, 0)
  })

  test('two undos of one group, or two restores at once, write it once', async ({
    request,
  }) => {
    const start = await level(request, 9)
    const scene = await data<Scene>(
      request.post('/api/mixing/scenes', { data: { name: 'Twice' } }),
      201,
    )
    await setLevels(request, { 9: start > -20 ? -30 : -10 })

    // A double tap on Restore: the second finds nothing left to write.
    const restores = await Promise.all(
      [1, 2].map(() =>
        data<RestoreResult>(
          request.post(`/api/mixing/scenes/${scene.id}/restore`),
        ),
      ),
    )
    expect(restores.map((r) => r.applied).sort()).toEqual([0, 1])
    const written = restores.find((r) => r.applied === 1)!
    expect(await level(request, 9)).toBeCloseTo(start, 0)

    // Two undos of that group at once: undone once, not twice.
    const undos = await Promise.all(
      [1, 2].map(() =>
        data<{ undone: unknown[] }>(
          request.post(`/api/mixing/changes/groups/${written.groupId}/undo`, {
            data: {},
          }),
        ),
      ),
    )
    expect(undos.map((u) => u.undone.length).sort()).toEqual([0, 1])
    expect(await level(request, 9)).not.toBeCloseTo(start, 0)
  })

  test('the log filters by source, strip and time, and diffs two moments', async ({
    request,
  }) => {
    await setLevels(request, { 6: -30, 7: -30 })
    await new Promise((resolve) => setTimeout(resolve, 20))
    const start = Date.now()
    await setLevels(request, { 6: -8 })
    await setLevels(request, { 6: -4, 7: -9 })
    const mid = Date.now()
    await setLevels(request, { 7: -2 })

    const ch6 = await changes(
      request,
      `&target=channel:6&source=operator&since=${start}`,
    )
    expect(ch6).toHaveLength(2)
    expect(ch6.every((c) => c.change.target.number === 6)).toBe(true)
    expect(await changes(request, `&source=ai&since=${start}`)).toEqual([])

    const sinceStart = await data<DiffEntry[]>(
      request.get(`/api/mixing/changes/diff?since=${start}`),
    )
    expect(sinceStart.find((e) => e.target.number === 6)).toMatchObject({
      after: -4,
      count: 2,
    })
    expect(sinceStart.find((e) => e.target.number === 7)).toMatchObject({
      after: -2,
      count: 2,
    })
    const between = await data<DiffEntry[]>(
      request.get(`/api/mixing/changes/diff?since=${start}&until=${mid}`),
    )
    expect(between.find((e) => e.target.number === 7)?.after).toBe(-9)
  })

  test('a locator marks a moment, and the console goes back to it as one change', async ({
    request,
  }) => {
    await setLevels(request, { 8: -15 })
    await new Promise((resolve) => setTimeout(resolve, 20))
    const sermon = await data<{ id: number; name: string; at: number }>(
      request.post('/api/mixing/locators', { data: { name: 'Sermon' } }),
      201,
    )
    await data(
      request.put(`/api/mixing/locators/${sermon.id}`, {
        data: { name: 'Sermon start' },
      }),
    )
    const listed = await data<{ id: number; name: string }[]>(
      request.get('/api/mixing/locators'),
    )
    expect(listed).toContainEqual(
      expect.objectContaining({ id: sermon.id, name: 'Sermon start' }),
    )

    await setLevels(request, { 8: -1 })
    const back = await data<{ groupId: string; applied: unknown[] }>(
      request.post('/api/mixing/changes/moment', { data: { at: sermon.at } }),
    )
    expect(back.applied).toHaveLength(1)
    expect(await level(request, 8)).toBeCloseTo(-15, 0)
    await data(
      request.post(`/api/mixing/changes/groups/${back.groupId}/undo`, {
        data: {},
      }),
    )
    expect(await level(request, 8)).toBeCloseTo(-1, 0)

    await data(request.delete(`/api/mixing/locators/${sermon.id}`))
    await data(request.delete(`/api/mixing/locators/${sermon.id}`), 404)
  })

  test("the console's own moves are logged only while watched, and caught up after", async ({
    request,
  }) => {
    // A page that just closed keeps watching a few seconds (PAGE_GRACE_MS).
    await expect
      .poll(async () => (await watch(request, 0)).watched, { timeout: 10_000 })
      .toBe(false)
    // Somewhere it isn't (a run before may have left it anywhere).
    const away = (await level(request, 14)) > -20 ? -25 : -12
    const toward = (await level(request, 15)) > -15 ? -18 : -6
    const start = Date.now()
    await moveOnConsole('/ch/14/mix/fader', away)
    // Still locked from automation, but not logged.
    await expect
      .poll(
        async () =>
          (await data<{ key: string }[]>(request.get('/api/mixing/locks')))
            .map((lock) => lock.key)
            .includes('channel:14:level'),
        { timeout: 5000 },
      )
      .toBe(true)
    await new Promise((resolve) => setTimeout(resolve, 1000))
    expect(await changes(request, `&source=console&since=${start}`)).toEqual([])

    // Someone watches: what changed meanwhile is logged at once.
    expect((await watch(request, 60)).watched).toBe(true)
    await expect
      .poll(
        async () =>
          (await changes(request, `&source=console&since=${start}`)).map(
            (c) => [c.change.target.number, c.reason, c.after],
          ),
        { timeout: 5000 },
      )
      .toEqual([[14, 'while_away', away]])

    // While watched, a move is logged as it happens.
    await moveOnConsole('/ch/15/mix/fader', toward)
    await expect
      .poll(
        async () =>
          (await changes(request, `&source=console&target=channel:15`))[0]
            ?.after,
        { timeout: 5000 },
      )
      .toBe(toward)
    expect(
      (
        await data<{ leases: { holder: string }[] }>(
          request.get('/api/mixing/watch'),
        )
      ).leases.map((lease) => lease.holder),
    ).toContain('e2e-timeline')
  })
})
