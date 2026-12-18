import {
  type APIRequestContext,
  expect,
  request as playwrightRequest,
  test,
} from '@playwright/test'

import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * The whole-console setup (CH-291) on the practice mixer, through the tools'
 * REST twins: a few mics and sources on the stage, a plan whose diff names,
 * colours and filters the channels and never touches gain, phantom, faders
 * or mutes; an agent's apply only waits for the user's approval, a viewer
 * may not apply; the user applies it in one change group, and undo puts the
 * console, the stage and the performers back.
 *
 * The default `request` fixture is the super admin (auth.setup.ts).
 */

interface DiffEntry {
  address: string
  field: string
  category: string
  oldValue: string | number | null
  newValue: string | number | null
  oldDisplay: string
  newDisplay: string
}

interface DiffGroup {
  strip: string
  stripLabel: string
  stripName?: string
  categories: { category: string; entries: DiffEntry[] }[]
  count: number
}

interface Strip {
  id: string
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

/** Everyone in the performer book, on the stage or not. */
async function performerNames(request: APIRequestContext): Promise<string[]> {
  const book = await tool<{
    performers: { name: string }[]
    notInRoom: { name: string }[]
  }>(request, 'performer_list', {})
  return [...book.performers, ...book.notInRoom].map((p) => p.name)
}

async function channels(request: APIRequestContext): Promise<Strip[]> {
  const res = await request.get('/api/mixing/state')
  expect(res.status()).toBe(200)
  return (await res.json()).data.channels
}

/** A request context with no cookie: view rights only, or an agent with the agent token. */
function contextWith(headers: Record<string, string> = {}) {
  return playwrightRequest.newContext({
    baseURL: test.info().project.use.baseURL,
    storageState: { cookies: [], origins: [] },
    extraHTTPHeaders: headers,
  })
}

const entriesOf = (groups: DiffGroup[], strip: string) =>
  groups.find((g) => g.strip === strip)?.categories.flatMap((c) => c.entries) ??
  []

/** Fields a console setup never writes on a channel. */
const NEVER =
  /\/(mix\/fader|mix\/on|preamp\/trim|preamp\/gain|preamp\/invert)$|\/headamp\/|phantom/

/** A fresh plan from the stage (it replaces the room's earlier one): its id. */
async function planSetup(request: APIRequestContext): Promise<string> {
  const plan = await tool<{ setupId: string }>(request, 'console_setup_plan', {
    reorder: false,
  })
  return plan.setupId
}

test.describe('Mixing: the console setup', () => {
  const stage: { micIds: string[]; sourceIds: string[] } = {
    micIds: [],
    sourceIds: [],
  }
  let namesBefore: string[] = []

  test.beforeAll(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect((await res.json()).data.state).toBe('connected')
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
    namesBefore = (await channels(request)).map((c) => c.name)

    const singer = await tool<{ id: string }>(request, 'room_set_source', {
      name: 'Ana',
      kind: 'vocalist',
    })
    const piano = await tool<{ id: string }>(request, 'room_set_source', {
      name: 'Piano',
      kind: 'piano',
      inputs: [{ channel: 19 }],
    })
    stage.sourceIds.push(singer.id, piano.id)
    const anaMic = await tool<{ id: string }>(request, 'room_set_mic', {
      name: 'Ana SM58',
      sourceId: singer.id,
      input: { channel: 17 },
    })
    const pulpit = await tool<{ id: string }>(request, 'room_set_mic', {
      name: 'Amvon',
      input: { channel: 18 },
    })
    stage.micIds.push(anaMic.id, pulpit.id)
  })

  test.afterAll(async ({ request }) => {
    for (const micId of stage.micIds)
      await request.post('/api/mixing/tools/room_remove_mic', {
        data: { micId },
      })
    for (const sourceId of stage.sourceIds)
      await request.post('/api/mixing/tools/room_remove_source', {
        data: { sourceId },
      })
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
    await request.post('/api/mixing/disconnect')
  })

  test('plans names, sources and filters per channel, never gain, phantom, faders or mutes', async ({
    request,
  }) => {
    const compact = await tool<{
      setupId: string
      status: string
      diff: { count: number; lines: string[] }
      plan: { channels: { channel: number; name: string; role: string }[] }
    }>(request, 'console_setup_plan', { reorder: false })
    expect(compact.status).toBe('proposed')
    expect(compact.diff.count).toBeGreaterThan(0)
    expect(compact.diff.lines.some((l) => l.includes('ch/17'))).toBe(true)
    expect(compact.plan.channels).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          channel: 17,
          name: 'Ana Vox',
          role: 'lead-vocal',
        }),
        expect.objectContaining({ channel: 18, name: 'Amvon', role: 'speech' }),
        expect.objectContaining({
          channel: 19,
          name: 'Piano DI',
          role: 'piano',
        }),
      ]),
    )

    const full = await tool<{
      setupId: string
      diff: { groups: DiffGroup[]; count: number }
    }>(request, 'console_setup_plan', { reorder: false, verbose: true })
    // The newer plan replaces the first one.
    const first = await tool<{ status: string }>(request, 'console_setup_get', {
      setupId: compact.setupId,
    })
    expect(first.status).toBe('superseded')

    const { groups } = full.diff
    const name = (strip: string) =>
      entriesOf(groups, strip).find((e) => e.address.endsWith('/config/name'))
    expect(name('ch/17')?.newValue).toBe('"Ana Vox"')
    expect(name('ch/18')?.newValue).toBe('"Amvon"')
    expect(name('ch/19')?.newValue).toBe('"Piano DI"')
    for (const strip of ['ch/17', 'ch/18', 'ch/19']) {
      const hpf = entriesOf(groups, strip).filter((e) =>
        /\/preamp\/hp(f|on)$/.test(e.address),
      )
      expect(hpf.length, `${strip} gets its high-pass filter`).toBeGreaterThan(
        0,
      )
      const group = groups.find((g) => g.strip === strip)
      expect(group).toMatchObject({ strip, stripLabel: expect.any(String) })
      expect(group?.categories[0]?.entries[0]).toMatchObject({
        oldDisplay: expect.any(String),
        newDisplay: expect.any(String),
      })
    }
    const touched = groups
      .filter((g) => g.strip.startsWith('ch/'))
      .flatMap((g) => g.categories.flatMap((c) => c.entries))
      .filter((e) => NEVER.test(e.address))
    expect(touched.map((e) => e.address)).toEqual([])
  })

  test('reads the saved setup', async ({ request }) => {
    const setupId = await planSetup(request)
    const setup = await tool<{
      id: string
      status: string
      plan: { channels: unknown[] }
      settings: unknown[]
      summary: { lines: string[]; count: number; highRisk: number }
      risks: Record<string, string[]>
    }>(request, 'console_setup_get', { setupId })
    expect(setup).toMatchObject({ id: setupId, status: 'proposed' })
    expect(setup.settings.length).toBeGreaterThan(0)
    expect(setup.summary.count).toBeGreaterThan(0)
    // The risky strips, by strip: the same ones the summary marks with "!".
    expect(Object.keys(setup.risks)).toHaveLength(setup.summary.highRisk)
    for (const [strip, why] of Object.entries(setup.risks)) {
      expect(why.length).toBeGreaterThan(0)
      expect(setup.summary.lines.some((l) => l.startsWith(`! ${strip}`))).toBe(
        true,
      )
    }
    // Without an id: the room's newest.
    const newest = await tool<{ id: string }>(request, 'console_setup_get', {})
    expect(newest.id).toBe(setupId)
  })

  test("an agent's apply waits for the user, and a viewer may not apply", async ({
    request,
  }) => {
    const setupId = await planSetup(request)
    const viewer = await contextWith()
    try {
      const refused = await viewer.post(
        '/api/mixing/tools/console_setup_apply',
        { data: { setupId } },
      )
      expect(refused.status()).toBe(403)
    } finally {
      await viewer.dispose()
    }

    const res = await request.get('/api/mixing/agents/connection')
    const { token } = (await res.json()).data as { token: string }
    const agent = await contextWith({
      Authorization: `Bearer ${token}`,
      'X-Church-Hub-Agent': 'claude-code',
    })
    try {
      const asked = await tool<{
        status: string
        setupId: string
        summary: { lines: string[] }
        next: string
      }>(agent, 'console_setup_apply', { setupId })
      expect(asked).toMatchObject({ status: 'awaiting-approval', setupId })
      expect(asked.next).toContain('Mixing › Settings › Console setup')
    } finally {
      await agent.dispose()
    }
    expect((await channels(request))[16]?.name).toBe(namesBefore[16])
    const waiting = await tool<{ status: string; requestedBy: string }>(
      request,
      'console_setup_get',
      { setupId },
    )
    expect(waiting.status).toBe('awaiting-approval')
    expect(waiting.requestedBy).toBeTruthy()
  })

  test('the user applies it in one change group, and undo puts it back', async ({
    request,
  }) => {
    const setupId = await planSetup(request)
    const before = await channels(request)
    const applied = await tool<{
      status: string
      count: number
      complete: boolean
      changeGroupId: string
      performers?: { summary: string }
    }>(request, 'console_setup_apply', { setupId })
    expect(applied).toMatchObject({ status: 'applied', complete: true })
    expect(applied.count).toBeGreaterThan(0)
    expect(applied.performers?.summary).toContain('1 created')

    const after = await channels(request)
    expect(after[16]?.name).toBe('Ana Vox')
    expect(after[17]?.name).toBe('Amvon')
    expect(after[18]?.name).toBe('Piano DI')
    // Faders and mutes stay where they were.
    expect(after.map((c) => [c.on, c.level])).toEqual(
      before.map((c) => [c.on, c.level]),
    )

    const log = await request.get('/api/mixing/changes?limit=200')
    const { changes } = (await log.json()).data as {
      changes: { groupId: string; reason: string | null; source: string }[]
    }
    const setupChanges = changes.filter((c) => c.reason === 'Console setup')
    expect(setupChanges.length).toBe(Math.min(applied.count, 200))
    expect(new Set(setupChanges.map((c) => c.groupId))).toEqual(
      new Set([applied.changeGroupId]),
    )
    expect(setupChanges.every((c) => c.source === 'operator')).toBe(true)

    expect(await performerNames(request)).toContain('Ana')

    const undone = await tool<{ status: string; how: string; count: number }>(
      request,
      'console_setup_undo',
      { setupId },
    )
    expect(undone).toMatchObject({ status: 'undone', how: 'undo-group' })
    expect(undone.count).toBe(applied.count)
    expect((await channels(request)).map((c) => c.name)).toEqual(namesBefore)
    expect(await performerNames(request)).not.toContain('Ana')
    const saved = await tool<{ status: string }>(request, 'console_setup_get', {
      setupId,
    })
    expect(saved.status).toBe('undone')
  })
})
