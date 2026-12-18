import {
  startXr18Emulator,
  type Xr18Emulator,
} from '@church-hub/mixer-osc/testing'
import { type APIRequestContext, expect, test } from '@playwright/test'

/**
 * The X Air's own 64 snapshots (Mixing › Routing & FX › Console snapshots,
 * CH-323), against the XR18 emulator: saving the live mix into a slot (only
 * when confirmed), listing the slots, loading one (a backup first, its
 * changes one change group whose Undo puts the mix back), renaming and
 * deleting.
 */

test.describe.configure({ mode: 'serial' })

let emulator: Xr18Emulator

interface Slots {
  slots: { slot: number; name: string; scope: string }[]
  lastLoaded: { slot: number; name: string } | null
  mixer: { kind: string; id: string; name: string }
}

async function data<T>(
  response: ReturnType<APIRequestContext['get']>,
  status = 200,
): Promise<T> {
  const res = await response
  expect(res.status(), await res.text()).toBe(status)
  return ((await res.json()) as { data: T }).data
}

const fader = () => Number(emulator.mixer.scene.get('/ch/01/mix')?.[1])

async function setFader(request: APIRequestContext, value: number) {
  await data(
    request.post('/api/mixing/apply', {
      data: {
        changes: [
          { target: { kind: 'channel', number: 1 }, param: 'level', value },
        ],
      },
    }),
  )
  expect(fader()).toBeCloseTo(value, 0)
}

test.describe('Mixing: the X Air console’s own snapshots', () => {
  test.beforeAll(async ({ request }) => {
    emulator = await startXr18Emulator({ ip: '127.0.0.1', port: 0 })
    emulator.mixer.send('/ch/01/config/name', 'Pastor')
    await data(
      request.post('/api/mixing/connect', {
        data: { kind: 'xair', host: '127.0.0.1', port: emulator.port },
      }),
    )
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
    await request.post('/api/mixing/disconnect')
    await emulator.close()
  })

  test('saves the live mix into a slot only when confirmed, and lists it', async ({
    request,
  }) => {
    await setFader(request, -10)
    await data(
      request.post('/api/mixing/console-snapshots/3/save', {
        data: { name: 'Sunday' },
      }),
      400,
    )
    const saved = await data<{ slot: number; name: string; mixer: object }>(
      request.post('/api/mixing/console-snapshots/3/save', {
        data: { name: 'Sunday', confirmed: true },
      }),
    )
    expect(saved).toMatchObject({
      slot: 3,
      name: 'Sunday',
      mixer: { kind: 'console' },
    })

    const list = await data<Slots>(request.get('/api/mixing/console-snapshots'))
    expect(list.slots).toHaveLength(64)
    expect(list.slots[2]).toMatchObject({ slot: 3, name: 'Sunday' })
    expect(list.slots[2]?.scope).toMatch(/^\+/)
    expect(list.slots[0]?.name).toBe('')
    expect(list.lastLoaded).toBeNull()
    expect(list.mixer.kind).toBe('console')
  })

  test('loads a slot as one change group, with a backup first, and Undo puts the mix back', async ({
    request,
  }) => {
    await setFader(request, -30)
    const loaded = await data<{
      groupId: string | null
      changed: number
      backupId: number
    }>(request.post('/api/mixing/console-snapshots/3/load', { data: {} }))
    expect(fader()).toBeCloseTo(-10, 0)
    expect(loaded.groupId).not.toBeNull()
    expect(loaded.changed).toBeGreaterThan(0)

    const { changes } = await data<{
      changes: { source: string; reason: string }[]
    }>(request.get(`/api/mixing/changes?group=${loaded.groupId}&limit=200`))
    expect(changes.length).toBe(loaded.changed)
    expect(changes[0]).toMatchObject({
      source: 'operator',
      reason: 'console-snapshot:3:Sunday',
    })

    const backups = await data<{ id: number; kind: string; name: string }[]>(
      request.get('/api/mixing/scenes?kind=backup'),
    )
    expect(backups.find((b) => b.id === loaded.backupId)?.name).toContain(
      'Sunday',
    )

    const list = await data<Slots>(request.get('/api/mixing/console-snapshots'))
    expect(list.lastLoaded).toEqual({ slot: 3, name: 'Sunday' })

    await data(
      request.post(`/api/mixing/changes/groups/${loaded.groupId}/undo`),
    )
    expect(fader()).toBeCloseTo(-30, 0)
  })

  test('renames and deletes a slot; an empty slot does not load', async ({
    request,
  }) => {
    await data(
      request.post('/api/mixing/console-snapshots/3/rename', {
        data: { name: 'Evening' },
      }),
    )
    let list = await data<Slots>(request.get('/api/mixing/console-snapshots'))
    expect(list.slots[2]?.name).toBe('Evening')

    await data(
      request.delete('/api/mixing/console-snapshots/3', { data: {} }),
      400,
    )
    await data(
      request.delete('/api/mixing/console-snapshots/3', {
        data: { confirmed: true },
      }),
    )
    list = await data<Slots>(request.get('/api/mixing/console-snapshots'))
    expect(list.slots[2]?.name).toBe('')
    await data(
      request.post('/api/mixing/console-snapshots/3/load', { data: {} }),
      400,
    )
    await data(
      request.post('/api/mixing/console-snapshots/65/load', { data: {} }),
      400,
    )
  })
})
