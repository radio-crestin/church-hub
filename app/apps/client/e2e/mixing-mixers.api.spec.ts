import {
  type APIRequestContext,
  expect,
  request as playwrightRequest,
  test,
} from '@playwright/test'

import { runTool } from './helpers/mixing-tool'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'
import { signedInUser } from './helpers/signed-in-user'

/**
 * The mixer picker's server side (CH-324): the consoles and the virtual
 * mixer, a second console and its own scene, saved configurations switched
 * as one undoable change, the "edited" count, and every change naming the
 * mixer it went to.
 */

interface MixerTag {
  kind: 'console' | 'virtual'
  id: string
  name: string | null
}

interface Mixer extends MixerTag {
  connected: boolean
  active: boolean
  console?: { kind: string; host: string; port: number }
  configurations: { id: number; name: string }[]
  activeConfigId: number
  editedSince: number
}

interface Change {
  id: number
  groupId: string
  reason: string | null
  mixer: MixerTag | null
  change: { target: { kind: string; number?: number }; param: string }
}

async function data<T>(
  response: Promise<{
    ok(): boolean
    json(): Promise<unknown>
    status(): number
  }>,
): Promise<T> {
  const res = await response
  const body = (await res.json()) as { data: T; error?: string }
  expect(res.ok(), body.error).toBe(true)
  return body.data
}

async function changes(
  request: APIRequestContext,
  query: string,
): Promise<Change[]> {
  return (
    await data<{ changes: Change[] }>(
      request.get(`/api/mixing/changes?limit=100&${query}`),
    )
  ).changes
}

const mixers = (request: APIRequestContext) =>
  data<Mixer[]>(request.get('/api/mixing/mixers'))

const setLevel = (request: APIRequestContext, number: number, value: number) =>
  data<{ mixer: MixerTag | null; groupId: string }>(
    request.post('/api/mixing/apply', {
      data: {
        changes: [
          { target: { kind: 'channel', number }, param: 'level', value },
        ],
      },
    }),
  )

async function levelOf(request: APIRequestContext, number: number) {
  const state = await data<{ channels: { level: number }[] }>(
    request.get('/api/mixing/state'),
  )
  return state.channels[number - 1]?.level as number
}

test.describe('Mixing: the console and the virtual mixer, with configurations', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async ({ request }) => {
    const status = await data<{ state: string }>(
      connectFreshPracticeMixer(request),
    )
    expect(status.state).toBe('connected')
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/disconnect')
  })

  test('lists the connected console first and the virtual mixer it feeds', async ({
    request,
  }) => {
    const list = await mixers(request)
    const desk = list.find((m) => m.kind === 'console' && m.active)
    expect(desk).toMatchObject({ connected: true, editedSince: 0 })
    expect(desk?.console?.kind).toBe('practice')
    expect(list.at(-1)).toMatchObject({
      kind: 'virtual',
      id: 'virtual',
      connected: true,
      active: false,
    })
  })

  test('a change names the console it went to, and the log filters by mixer', async ({
    request,
  }) => {
    const desk = (await mixers(request)).find((m) => m.active) as Mixer
    const result = await setLevel(request, 3, (await levelOf(request, 3)) - 7)
    expect(result.mixer).toEqual({
      kind: 'console',
      id: desk.id,
      name: desk.name,
    })
    const logged = await changes(
      request,
      `mixer=${desk.id}&group=${result.groupId}`,
    )
    expect(logged[0]?.mixer?.id).toBe(desk.id)
    const elsewhere = await changes(
      request,
      `mixer=virtual&group=${result.groupId}`,
    )
    expect(elsewhere).toEqual([])
  })

  test('configurations: save, edit, switch back as one undoable change', async ({
    request,
  }) => {
    const desk = (await mixers(request)).find((m) => m.active) as Mixer
    const base = `/api/mixing/mixers/${desk.id}/configurations`
    await setLevel(request, 5, -10)
    const sunday = await data<{
      configuration: { id: number }
      mixer: MixerTag
    }>(request.post(base, { data: { name: 'Sunday service' } }))
    expect(sunday.mixer.id).toBe(desk.id)
    let now = (await mixers(request)).find((m) => m.id === desk.id) as Mixer
    expect(now.activeConfigId).toBe(sunday.configuration.id)
    expect(now.editedSince).toBe(0)

    await setLevel(request, 5, -30)
    const youth = await data<{ configuration: { id: number } }>(
      request.post(base, { data: { name: 'Youth evening' } }),
    )
    now = (await mixers(request)).find((m) => m.id === desk.id) as Mixer
    expect(now.configurations.map((c) => c.name)).toEqual([
      'Default',
      'Sunday service',
      'Youth evening',
    ])
    expect(now.activeConfigId).toBe(youth.configuration.id)

    // An edit since: "edited", counted.
    await setLevel(request, 6, -20)
    now = (await mixers(request)).find((m) => m.id === desk.id) as Mixer
    expect(now.editedSince).toBeGreaterThan(0)

    // The preview says what would change, and writes nothing.
    const apply = `${base}/${sunday.configuration.id}/apply`
    const preview = await data<{
      planned: { param: string }[]
      groupId: string | null
    }>(request.post(apply, { data: { dryRun: true } }))
    expect(preview.groupId).toBeNull()
    expect(preview.planned.length).toBeGreaterThan(0)
    expect(await levelOf(request, 5)).toBeCloseTo(-30, 0)

    const switched = await data<{ groupId: string; applied: number }>(
      request.post(apply, { data: {} }),
    )
    expect(switched.applied).toBeGreaterThan(0)
    expect(await levelOf(request, 5)).toBeCloseTo(-10, 0)
    now = (await mixers(request)).find((m) => m.id === desk.id) as Mixer
    expect(now.activeConfigId).toBe(sunday.configuration.id)
    expect(now.editedSince).toBe(0)
    const group = await changes(request, `group=${switched.groupId}`)
    expect(group[0]?.reason).toBe('configuration:Sunday service')
    expect(group[0]?.mixer?.id).toBe(desk.id)

    // One undo takes the whole switch back.
    await data(
      request.post(`/api/mixing/changes/groups/${switched.groupId}/undo`, {
        data: {},
      }),
    )
    expect(await levelOf(request, 5)).toBeCloseTo(-30, 0)

    // Configurations are not snapshots.
    const scenes = await data<{ name: string }[]>(
      request.get('/api/mixing/scenes'),
    )
    expect(scenes.map((s) => s.name)).not.toContain('Sunday service')

    // Renamed and deleted.
    await data(
      request.put(`${base}/${sunday.configuration.id}`, {
        data: { name: 'Sunday morning' },
      }),
    )
    await data(request.delete(`${base}/${sunday.configuration.id}`))
    now = (await mixers(request)).find((m) => m.id === desk.id) as Mixer
    expect(now.configurations.map((c) => c.name)).toEqual([
      'Default',
      'Youth evening',
    ])
  })

  test('Default is always there and keeps itself: never renamed, deleted or saved over, back as it was', async ({
    request,
  }) => {
    const desk = (await mixers(request)).find((m) => m.active) as Mixer
    const base = `/api/mixing/mixers/${desk.id}/configurations`
    const now = async () =>
      (await mixers(request)).find((m) => m.id === desk.id) as Mixer
    // Switched to at once: nothing is kept of it yet, so nothing changes.
    const nothing = await data<{ planned: unknown[]; applied: number }>(
      request.post(`${base}/0/apply`, { data: {} }),
    )
    expect(nothing).toMatchObject({ planned: [], applied: 0 })
    expect((await now()).activeConfigId).toBe(0)

    // Leaving it keeps it as it is at that moment.
    await setLevel(request, 5, -11)
    const saved = await data<{ configuration: { id: number } }>(
      request.post(base, { data: { name: 'Baptism' } }),
    )
    await setLevel(request, 5, -31)
    await data(request.post(`${base}/0/apply`, { data: {} }))
    expect(await levelOf(request, 5)).toBeCloseTo(-11, 0)
    expect((await now()).activeConfigId).toBe(0)

    for (const refused of [
      await request.put(`${base}/0`, { data: { name: 'Mine' } }),
      await request.delete(`${base}/0`),
      await request.post(`${base}/0/save`, { data: {} }),
      // Nor is another one named as it is, in either language: two would look the same.
      await request.put(`${base}/${saved.configuration.id}`, {
        data: { name: ' implicită ' },
      }),
      await request.post(base, { data: { name: 'Default' } }),
    ]) {
      expect(refused.status(), refused.url()).toBe(400)
    }
    // Its scene is the mixer's own: not a snapshot, not another configuration.
    const scenes = await data<{ name: string }[]>(
      request.get('/api/mixing/scenes'),
    )
    expect(scenes.map((scene) => scene.name)).not.toContain('Default')

    // The configuration in use deleted: on Default, as the console sounds now.
    await data(
      request.post(`${base}/${saved.configuration.id}/apply`, { data: {} }),
    )
    await setLevel(request, 5, -22)
    const [last] = await changes(request, '')
    await data(request.delete(`${base}/${saved.configuration.id}`))
    expect(await now()).toMatchObject({ activeConfigId: 0, editedSince: 0 })
    expect(await levelOf(request, 5)).toBeCloseTo(-22, 0)
    // Changes says so, and nothing else changed.
    const [deleted, before] = await changes(request, '')
    expect(deleted.reason).toBe('configuration-deleted:Baptism')
    expect(before.id).toBe(last.id)
  })

  test('a second practice console is a mixer of its own; another console refuses writes and undo', async ({
    request,
  }) => {
    const first = (await mixers(request)).find((m) => m.active) as Mixer
    const change = await setLevel(request, 2, (await levelOf(request, 2)) - 7)
    const second = await data<{ id: string; host: string }>(
      request.post('/api/mixing/consoles', {
        data: { kind: 'practice', name: 'Youth room' },
      }),
    )
    expect(second.host).toBe('practice-2')

    // Naming a console that isn't connected is refused.
    const refused = await request.post(
      '/api/mixing/mixers/' + second.id + '/configurations',
      {
        data: { name: 'Youth' },
      },
    )
    expect(refused.status()).toBe(400)
    expect((await refused.json()).code).toBe('mixerNotConnected')

    await data(request.post(`/api/mixing/consoles/${second.id}/connect`))
    const list = await mixers(request)
    expect(list.find((m) => m.id === second.id)).toMatchObject({
      active: true,
      connected: true,
    })
    expect(list.find((m) => m.id === first.id)?.active).toBe(false)

    // The first console's change can't be undone on the second.
    const undo = await request.post(
      `/api/mixing/changes/groups/${change.groupId}/undo`,
      { data: {} },
    )
    expect(undo.status()).toBe(409)
    const undone = (await undo.json()).data as {
      refused: { reason: string }[]
    }
    expect(undone.refused[0]?.reason).toBe('other_mixer')

    // Back to the first; the second is forgotten.
    await data(request.post(`/api/mixing/consoles/${first.id}/connect`))
    await data(request.delete(`/api/mixing/consoles/${second.id}`))
  })

  test('the virtual mixer keeps configurations of its own', async ({
    request,
  }) => {
    const base = '/api/mixing/mixers/virtual/configurations'
    const saved = await data<{
      mixer: MixerTag
      configuration: { id: number }
    }>(request.post(base, { data: { name: 'Broadcast warm' } }))
    expect(saved.mixer).toEqual({
      kind: 'virtual',
      id: 'virtual',
      name: 'Virtual mixer',
    })
    const preview = await data<{ sections: string[]; planned: unknown[] }>(
      request.post(`${base}/${saved.configuration.id}/apply`, {
        data: { dryRun: true },
      }),
    )
    expect(preview).toMatchObject({ sections: [], planned: [] })
    const virtual = (await mixers(request)).at(-1) as Mixer
    expect(virtual.activeConfigId).toBe(saved.configuration.id)
    await data(request.post(`${base}/0/apply`, { data: {} }))
    expect(((await mixers(request)).at(-1) as Mixer).activeConfigId).toBe(0)
    await data(request.delete(`${base}/${saved.configuration.id}`))
    expect((await request.delete(`${base}/0`)).status()).toBe(400)
  })

  test('a configuration renamed, saved over or deleted by an agent is in Changes by name, and comes back whole with Undo', async ({
    request,
  }) => {
    const desk = (await mixers(request)).find((m) => m.active) as Mixer
    const named = async (mixer: string) =>
      (
        (await mixers(request)).find((m) => m.id === mixer) as Mixer
      ).configurations
        .map((c) => c.name)
        .sort()
    const tool = <T>(name: string, input: object) =>
      runTool<T>(request, `mixer_configuration_${name}`, input)
    const lastChange = async () => {
      const [last] = await changes(request, '')
      return last as Change & { before: string; after: string }
    }
    const undo = ({ groupId }: Change) =>
      data(
        request.post(`/api/mixing/changes/groups/${groupId}/undo`, {
          data: {},
        }),
      )

    for (const mixer of [
      { kind: desk.kind, id: desk.id },
      { kind: 'virtual', id: 'virtual' },
    ]) {
      const before = await named(mixer.id)
      const { configuration } = await tool<{ configuration: { id: number } }>(
        'save',
        { mixer, name: 'Morning' },
      )
      const configId = configuration.id
      expect(await lastChange()).toMatchObject({
        reason: 'configuration-saved:Morning',
        mixer: { id: mixer.id },
        before: '',
        // Its name alone: the whole of it stays in the log.
        after: '{"name":"Morning"}',
      })

      await tool('update', { mixer, configId, name: 'Evening' })
      expect(await named(mixer.id)).toEqual([...before, 'Evening'].sort())
      const renamed = await lastChange()
      expect(renamed.reason).toBe('configuration-renamed:Evening')
      await undo(renamed)
      expect(await named(mixer.id)).toEqual([...before, 'Morning'].sort())

      await tool('delete', { mixer, configId })
      expect(await named(mixer.id)).toEqual(before)
      const deleted = await lastChange()
      expect(deleted.reason).toBe('configuration-deleted:Morning')
      await undo(deleted)
      expect(await named(mixer.id)).toEqual([...before, 'Morning'].sort())
      // It is the same one, with what it holds.
      const preview = await data<{ planned: unknown[] }>(
        request.post(
          `/api/mixing/mixers/${mixer.id}/configurations/${configId}/apply`,
          { data: { dryRun: true } },
        ),
      )
      expect(preview.planned).toEqual([])
      await tool('delete', { mixer, configId })
    }
  })

  test('who may mix undoes a configuration they saved, renamed or deleted; a mixer renamed stays for who sets the mixers up', async ({
    request,
    baseURL,
  }) => {
    const operator = await playwrightRequest.newContext({
      baseURL,
      extraHTTPHeaders: {
        Cookie: `user_auth=${await signedInUser(request, baseURL as string, [
          'mixing.view',
          'mixing.control',
        ])}`,
      },
    })
    const names = async () =>
      (await mixers(request))
        .find((m) => m.id === 'virtual')
        ?.configurations.map((c) => c.name)
    const undoNewest = async (who: APIRequestContext) => {
      const [newest] = (await changes(who, 'limit=1')) as (Change & {
        needsSetup?: boolean
      })[]
      const undone = await who.post(
        `/api/mixing/changes/groups/${newest?.groupId}/undo`,
        { data: {} },
      )
      return { status: undone.status(), needsSetup: newest?.needsSetup }
    }
    const allowed = { status: 200, needsSetup: undefined }
    const base = '/api/mixing/mixers/virtual/configurations'
    const save = async () =>
      (
        await data<{ configuration: { id: number } }>(
          operator.post(base, { data: { name: 'Choir' } }),
        )
      ).configuration.id

    try {
      const before = await names()
      await save()
      expect(await undoNewest(operator)).toEqual(allowed)
      expect(await names()).toEqual(before)

      const withChoir = [...(before ?? []), 'Choir']
      const saved = `${base}/${await save()}`
      await data(operator.put(saved, { data: { name: 'Band' } }))
      expect(await undoNewest(operator)).toEqual(allowed)
      expect(await names()).toEqual(withChoir)
      await data(operator.delete(saved))
      expect(await undoNewest(operator)).toEqual(allowed)
      expect(await names()).toEqual(withChoir)
      await data(operator.delete(saved))

      await runTool(request, 'device_update', {
        deviceId: 'virtual',
        name: 'Stream mix',
      })
      expect(await undoNewest(operator)).toEqual({
        status: 403,
        needsSetup: true,
      })
      expect(await undoNewest(request)).toEqual({
        status: 200,
        needsSetup: true,
      })
    } finally {
      await operator.dispose()
    }
  })
})
